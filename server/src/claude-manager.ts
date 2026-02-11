import { spawn, type ChildProcess } from "child_process";
import { v4 as uuid } from "uuid";
import type { DB } from "./db.js";
import type { Conversation, Message, ConversationStatus } from "./types.js";
import type { WSBroadcaster } from "./ws.js";

interface RunningSession {
  conversationId: string;
  process: ChildProcess;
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

    this.runClaudeQuery(conversationId, content).catch((err) => {
      console.error(`Error running Claude for ${conversationId}:`, err);
    });

    return userMsg;
  }

  private async runClaudeQuery(conversationId: string, prompt: string): Promise<void> {
    const conv = this.db.getConversation(conversationId);
    if (!conv) return;

    this.updateConversationStatus(conversationId, "running");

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
      // Build CLI arguments
      const args: string[] = [
        "-p", prompt,
        "--output-format", "stream-json",
        "--verbose",
        "--dangerously-skip-permissions",
      ];

      // Resume existing session if we have one
      if (conv.session_id) {
        args.push("--resume", conv.session_id);
      }

      const proc = spawn("claude", args, {
        cwd: conv.work_dir,
        env: { ...process.env },
        stdio: ["pipe", "pipe", "pipe"],
      });

      this.runningSessions.set(conversationId, {
        conversationId,
        process: proc,
      });

      let fullContent = "";
      let sessionId: string | null = conv.session_id;
      const toolUses: Array<{ name: string; input: unknown }> = [];
      let lineBuffer = "";

      // Parse newline-delimited JSON from stdout
      proc.stdout.on("data", (chunk: Buffer) => {
        lineBuffer += chunk.toString();
        const lines = lineBuffer.split("\n");
        // Keep the last incomplete line in the buffer
        lineBuffer = lines.pop() || "";

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          try {
            const event = JSON.parse(trimmed);
            this.handleStreamEvent(
              conversationId,
              assistantMsg.id,
              event,
              { fullContent, sessionId, toolUses }
            );
            // Update accumulated state from handler
            if (event.type === "system" && event.session_id) {
              sessionId = event.session_id;
            }
            if (event.type === "assistant" && event.message?.content) {
              for (const block of event.message.content) {
                if (block.type === "text" || ("text" in block && typeof block.text === "string")) {
                  fullContent += block.text;
                } else if (block.type === "tool_use" || "name" in block) {
                  toolUses.push({ name: block.name, input: block.input });
                }
              }
            }
            if (event.type === "result" && typeof event.result === "string" && event.result.length > 0) {
              fullContent = event.result;
            }
          } catch {
            // Skip non-JSON lines (e.g. stderr leaking into stdout)
          }
        }
      });

      let stderrOutput = "";
      proc.stderr.on("data", (chunk: Buffer) => {
        stderrOutput += chunk.toString();
      });

      // Wait for process to complete
      const exitCode = await new Promise<number | null>((resolve) => {
        proc.on("close", (code) => resolve(code));
        proc.on("error", (err) => {
          console.error(`Claude process error for ${conversationId}:`, err);
          resolve(1);
        });
      });

      // Process any remaining buffered data
      if (lineBuffer.trim()) {
        try {
          const event = JSON.parse(lineBuffer.trim());
          if (event.type === "result" && typeof event.result === "string" && event.result.length > 0) {
            fullContent = event.result;
          }
          if (event.type === "system" && event.session_id) {
            sessionId = event.session_id;
          }
        } catch {
          // Not valid JSON
        }
      }

      // Update session ID for future resumption
      if (sessionId && sessionId !== conv.session_id) {
        this.db.updateConversation(conversationId, { session_id: sessionId });
      }

      if (exitCode !== 0 && !fullContent) {
        throw new Error(
          stderrOutput.trim() || `Claude process exited with code ${exitCode}`
        );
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

  private handleStreamEvent(
    conversationId: string,
    messageId: string,
    event: Record<string, unknown>,
    state: { fullContent: string; sessionId: string | null; toolUses: Array<{ name: string; input: unknown }> }
  ) {
    // Stream text content to the client as it arrives
    if (event.type === "assistant" && event.message) {
      const message = event.message as { content?: Array<Record<string, unknown>> };
      if (message.content) {
        let textSoFar = state.fullContent;
        for (const block of message.content) {
          if (block.type === "text" || ("text" in block && typeof block.text === "string")) {
            textSoFar += block.text as string;
          }
        }
        if (textSoFar !== state.fullContent) {
          this.broadcaster.broadcastToConversation(conversationId, {
            type: "message:stream",
            payload: {
              conversation_id: conversationId,
              message_id: messageId,
              content: textSoFar,
              done: false,
            },
          });
        }
      }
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
      session.process.kill("SIGTERM");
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
