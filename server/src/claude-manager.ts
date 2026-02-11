import { query } from "@anthropic-ai/claude-code";
import { spawn } from "child_process";
import { v4 as uuid } from "uuid";
import type { DB } from "./db.js";
import type { Conversation, Message, ConversationStatus } from "./types.js";
import type { WSBroadcaster } from "./ws.js";

interface RunningSession {
  conversationId: string;
  abortController: AbortController;
}

export class ClaudeManager {
  private db: DB;
  private broadcaster: WSBroadcaster;
  private runningSessions: Map<string, RunningSession> = new Map();

  constructor(db: DB, broadcaster: WSBroadcaster) {
    this.db = db;
    this.broadcaster = broadcaster;
  }

  async runSetupScript(setupFile: string, workDir: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const proc = spawn("python3", [setupFile], {
        cwd: workDir,
        timeout: 60000,
      });
      let stdout = "";
      let stderr = "";
      proc.stdout.on("data", (data) => {
        stdout += data.toString();
      });
      proc.stderr.on("data", (data) => {
        stderr += data.toString();
      });
      proc.on("close", (code) => {
        if (code === 0) {
          resolve(stdout);
        } else {
          reject(new Error(`Setup script failed (exit ${code}): ${stderr}`));
        }
      });
      proc.on("error", (err) => {
        reject(err);
      });
    });
  }

  async launchConversation(conversation: Conversation, initialPrompt?: string): Promise<void> {
    const conv = this.db.getConversation(conversation.id);
    if (!conv) throw new Error("Conversation not found");

    this.updateConversationStatus(conv.id, "running");

    const prompt = initialPrompt || "You are ready to help. What would you like to work on?";

    // Create user message record
    const userMsg: Message = {
      id: uuid(),
      conversation_id: conv.id,
      role: "user",
      content: prompt,
      status: "complete",
      created_at: new Date().toISOString(),
    };
    this.db.createMessage(userMsg);
    this.broadcaster.broadcastToConversation(conv.id, {
      type: "message:complete",
      payload: { conversation_id: conv.id, message: userMsg },
    });

    await this.runClaudeQuery(conv.id, prompt);
  }

  async sendMessage(conversationId: string, content: string): Promise<Message> {
    const conv = this.db.getConversation(conversationId);
    if (!conv) throw new Error("Conversation not found");

    // If already running, queue message
    if (this.runningSessions.has(conversationId)) {
      const msg: Message = {
        id: uuid(),
        conversation_id: conversationId,
        role: "user",
        content,
        status: "pending",
        created_at: new Date().toISOString(),
      };
      this.db.createMessage(msg);
      this.broadcaster.broadcastToConversation(conversationId, {
        type: "message:complete",
        payload: { conversation_id: conversationId, message: msg },
      });
      return msg;
    }

    // Create user message
    const userMsg: Message = {
      id: uuid(),
      conversation_id: conversationId,
      role: "user",
      content,
      status: "complete",
      created_at: new Date().toISOString(),
    };
    this.db.createMessage(userMsg);
    this.broadcaster.broadcastToConversation(conversationId, {
      type: "message:complete",
      payload: { conversation_id: conversationId, message: userMsg },
    });

    // Run Claude
    this.runClaudeQuery(conversationId, content).catch((err) => {
      console.error(`Error running Claude for ${conversationId}:`, err);
    });

    return userMsg;
  }

  private async runClaudeQuery(conversationId: string, prompt: string): Promise<void> {
    const conv = this.db.getConversation(conversationId);
    if (!conv) return;

    const abortController = new AbortController();
    this.runningSessions.set(conversationId, {
      conversationId,
      abortController,
    });

    this.updateConversationStatus(conversationId, "running");

    // Create placeholder assistant message for streaming
    const assistantMsg: Message = {
      id: uuid(),
      conversation_id: conversationId,
      role: "assistant",
      content: "",
      status: "streaming",
      created_at: new Date().toISOString(),
    };
    this.db.createMessage(assistantMsg);

    try {
      const queryOptions: Record<string, unknown> = {
        cwd: conv.work_dir,
        allowedTools: [
          "Read", "Edit", "Write", "Bash", "Glob", "Grep",
          "WebFetch", "WebSearch", "NotebookEdit", "TodoWrite",
        ],
        permissionMode: "bypassPermissions" as const,
      };

      if (conv.session_id) {
        queryOptions.resume = conv.session_id;
      }

      const response = query({
        prompt,
        options: queryOptions as Parameters<typeof query>[0]["options"],
        abortController,
      });

      let fullContent = "";
      let sessionId: string | null = conv.session_id;
      const toolUses: Array<{ name: string; input: unknown }> = [];

      for await (const event of response) {
        if (abortController.signal.aborted) break;

        if (event.type === "system" && "session_id" in event) {
          sessionId = (event as Record<string, unknown>).session_id as string;
          this.db.updateConversation(conversationId, { session_id: sessionId });
        } else if (event.type === "assistant") {
          const msg = event as Record<string, unknown>;
          const message = msg.message as { content?: Array<Record<string, unknown>> } | undefined;
          if (message?.content) {
            for (const block of message.content) {
              if ("text" in block && typeof block.text === "string") {
                fullContent += block.text;
                this.broadcaster.broadcastToConversation(conversationId, {
                  type: "message:stream",
                  payload: {
                    conversation_id: conversationId,
                    message_id: assistantMsg.id,
                    content: fullContent,
                    done: false,
                  },
                });
              } else if ("name" in block) {
                toolUses.push({
                  name: block.name as string,
                  input: block.input,
                });
              }
            }
          }
        } else if (event.type === "result") {
          const result = event as Record<string, unknown>;
          if (typeof result.result === "string" && result.result.length > 0) {
            fullContent = result.result;
          }
        }
      }

      // Finalize message
      this.db.updateMessage(assistantMsg.id, {
        content: fullContent || "(No response)",
        status: "complete",
        tool_use: toolUses.length > 0 ? JSON.stringify(toolUses) : undefined,
      });

      const finalMsg = this.db.getMessage(assistantMsg.id)!;

      this.broadcaster.broadcastToConversation(conversationId, {
        type: "message:stream",
        payload: {
          conversation_id: conversationId,
          message_id: assistantMsg.id,
          content: finalMsg.content,
          done: true,
        },
      });

      this.broadcaster.broadcastToConversation(conversationId, {
        type: "message:complete",
        payload: { conversation_id: conversationId, message: finalMsg },
      });

      this.updateConversationStatus(conversationId, "waiting_for_user");

      // Notify that turn is ready
      const updatedConv = this.db.getConversation(conversationId);
      if (updatedConv) {
        this.broadcaster.broadcastGlobal({
          type: "notification:turn_ready",
          payload: {
            conversation_id: conversationId,
            conversation_name: updatedConv.name,
          },
        });
      }

      // Check for pending messages
      await this.processPendingMessages(conversationId);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "Unknown error";
      this.db.updateMessage(assistantMsg.id, {
        content: `Error: ${errorMessage}`,
        status: "error",
      });
      this.updateConversationStatus(conversationId, "error");

      this.broadcaster.broadcastToConversation(conversationId, {
        type: "message:complete",
        payload: {
          conversation_id: conversationId,
          message: this.db.getMessage(assistantMsg.id)!,
        },
      });
    } finally {
      this.runningSessions.delete(conversationId);
    }
  }

  private async processPendingMessages(conversationId: string): Promise<void> {
    const messages = this.db.getMessages(conversationId, 1000);
    const pendingMsg = messages.find(
      (m) => m.role === "user" && m.status === "pending"
    );
    if (pendingMsg) {
      this.db.updateMessage(pendingMsg.id, { status: "complete" });
      this.broadcaster.broadcastToConversation(conversationId, {
        type: "message:complete",
        payload: { conversation_id: conversationId, message: { ...pendingMsg, status: "complete" } },
      });
      await this.runClaudeQuery(conversationId, pendingMsg.content);
    }
  }

  private updateConversationStatus(id: string, status: ConversationStatus) {
    this.db.updateConversation(id, { status });
    const conv = this.db.getConversation(id);
    if (conv) {
      this.broadcaster.broadcastGlobal({
        type: "conversation:update",
        payload: { conversation: conv },
      });
    }
  }

  stopConversation(conversationId: string): void {
    const session = this.runningSessions.get(conversationId);
    if (session) {
      session.abortController.abort();
      this.runningSessions.delete(conversationId);
    }
    this.updateConversationStatus(conversationId, "stopped");
  }

  isRunning(conversationId: string): boolean {
    return this.runningSessions.has(conversationId);
  }

  getRunningCount(): number {
    return this.runningSessions.size;
  }
}
