import { Router } from "express";
import { v4 as uuid } from "uuid";
import path from "path";
import fs from "fs";
import type { DB } from "../db.js";
import type { ClaudeManager } from "../claude-manager.js";
import type {
  Conversation,
  CreateConversationRequest,
  SendMessageRequest,
} from "../types.js";

export function createConversationRoutes(
  db: DB,
  claudeManager: ClaudeManager
): Router {
  const router = Router();

  // List all conversations
  router.get("/", (req, res) => {
    const projectId = req.query.project_id as string | undefined;
    const conversations = db.listConversations(projectId);
    res.json({ conversations });
  });

  // Create and launch a conversation
  router.post("/", async (req, res) => {
    const body = req.body as CreateConversationRequest;

    if (!body.project_id) {
      res.status(400).json({ error: "project_id is required" });
      return;
    }

    const project = db.getProject(body.project_id);
    if (!project) {
      res.status(404).json({ error: "Project not found" });
      return;
    }

    // Create a unique working directory for this conversation
    const convId = uuid();
    const workDir = path.join(project.work_dir, ".conversations", convId);
    fs.mkdirSync(workDir, { recursive: true });

    const now = new Date().toISOString();
    const conversation: Conversation = {
      id: convId,
      project_id: project.id,
      name: body.name || `${project.name} - ${new Date().toLocaleString()}`,
      status: "starting",
      session_id: null,
      work_dir: workDir,
      created_at: now,
      updated_at: now,
    };

    db.createConversation(conversation);

    // Run setup script if it exists, then launch Claude
    try {
      let setupOutput = "";
      if (project.setup_file && fs.existsSync(project.setup_file)) {
        setupOutput = await claudeManager.runSetupScript(
          project.setup_file,
          workDir
        );
      }

      // Launch the conversation with setup context
      const initialPrompt = setupOutput
        ? `The project setup script produced the following output:\n\n${setupOutput}\n\nI'm ready to help. What would you like to work on?`
        : undefined;

      // Launch asynchronously - don't await
      claudeManager.launchConversation(conversation, initialPrompt).catch((err) => {
        console.error(`Failed to launch conversation ${convId}:`, err);
      });

      res.status(201).json({ conversation });
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : "Setup failed";
      db.updateConversation(convId, { status: "error" });
      res.status(500).json({ error: errorMsg });
    }
  });

  // Get a conversation with messages
  router.get("/:id", (req, res) => {
    const conversation = db.getConversation(req.params.id);
    if (!conversation) {
      res.status(404).json({ error: "Conversation not found" });
      return;
    }

    const limit = parseInt(req.query.limit as string) || 100;
    const offset = parseInt(req.query.offset as string) || 0;
    const messages = db.getMessages(conversation.id, limit, offset);

    res.json({
      conversation,
      messages,
      is_running: claudeManager.isRunning(conversation.id),
    });
  });

  // Send a message to a conversation
  router.post("/:id/messages", async (req, res) => {
    const conversation = db.getConversation(req.params.id);
    if (!conversation) {
      res.status(404).json({ error: "Conversation not found" });
      return;
    }

    const body = req.body as SendMessageRequest;
    if (!body.content) {
      res.status(400).json({ error: "content is required" });
      return;
    }

    try {
      const message = await claudeManager.sendMessage(
        conversation.id,
        body.content
      );
      res.status(201).json({ message });
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : "Failed to send message";
      res.status(500).json({ error: errorMsg });
    }
  });

  // Get messages for a conversation
  router.get("/:id/messages", (req, res) => {
    const conversation = db.getConversation(req.params.id);
    if (!conversation) {
      res.status(404).json({ error: "Conversation not found" });
      return;
    }

    const limit = parseInt(req.query.limit as string) || 100;
    const offset = parseInt(req.query.offset as string) || 0;
    const messages = db.getMessages(conversation.id, limit, offset);

    res.json({ messages });
  });

  // Stop a conversation
  router.post("/:id/stop", (req, res) => {
    const conversation = db.getConversation(req.params.id);
    if (!conversation) {
      res.status(404).json({ error: "Conversation not found" });
      return;
    }

    claudeManager.stopConversation(conversation.id);
    const updated = db.getConversation(conversation.id);
    res.json({ conversation: updated });
  });

  // Delete a conversation
  router.delete("/:id", (req, res) => {
    const conversation = db.getConversation(req.params.id);
    if (!conversation) {
      res.status(404).json({ error: "Conversation not found" });
      return;
    }

    claudeManager.stopConversation(conversation.id);
    db.deleteConversation(req.params.id);
    res.json({ success: true });
  });

  return router;
}
