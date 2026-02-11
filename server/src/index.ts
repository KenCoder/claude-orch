import express from "express";
import cors from "cors";
import { createServer } from "http";
import { DB } from "./db.js";
import { WebSocketManager } from "./ws.js";
import { ClaudeManager } from "./claude-manager.js";
import { createProjectRoutes } from "./routes/projects.js";
import { createConversationRoutes } from "./routes/conversations.js";

const PORT = parseInt(process.env.PORT || "3001", 10);

const app = express();
app.use(cors());
app.use(express.json());

// Initialize database
const db = new DB();

// Create HTTP server
const server = createServer(app);

// Initialize WebSocket
const wsManager = new WebSocketManager(server);

// Initialize Claude Manager
const claudeManager = new ClaudeManager(db, wsManager);

// Mount routes
app.use("/api/projects", createProjectRoutes(db));
app.use("/api/conversations", createConversationRoutes(db, claudeManager));

// Health check
app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    running_sessions: claudeManager.getRunningCount(),
    connected_clients: wsManager.getClientCount(),
  });
});

// Start server
server.listen(PORT, () => {
  console.log(`Claude Orchestrator server running on port ${PORT}`);
  console.log(`WebSocket available at ws://localhost:${PORT}/ws`);
});

// Graceful shutdown
process.on("SIGINT", () => {
  console.log("\nShutting down...");
  wsManager.close();
  db.close();
  server.close();
  process.exit(0);
});

process.on("SIGTERM", () => {
  wsManager.close();
  db.close();
  server.close();
  process.exit(0);
});

export { app, server, db, wsManager, claudeManager };
