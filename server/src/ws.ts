import { WebSocketServer, WebSocket } from "ws";
import type { Server } from "http";
import type { WSEvent } from "./types.js";

interface ClientConnection {
  ws: WebSocket;
  subscriptions: Set<string>; // conversation IDs
  lastPing: number;
}

export interface WSBroadcaster {
  broadcastToConversation(conversationId: string, event: WSEvent): void;
  broadcastGlobal(event: WSEvent): void;
}

export class WebSocketManager implements WSBroadcaster {
  private wss: WebSocketServer;
  private clients: Map<WebSocket, ClientConnection> = new Map();
  private pingInterval: ReturnType<typeof setInterval> | null = null;

  constructor(server: Server) {
    this.wss = new WebSocketServer({ server, path: "/ws" });
    this.setupHandlers();
    this.startPingInterval();
  }

  private setupHandlers() {
    this.wss.on("connection", (ws) => {
      const client: ClientConnection = {
        ws,
        subscriptions: new Set(),
        lastPing: Date.now(),
      };
      this.clients.set(ws, client);

      ws.on("message", (raw) => {
        try {
          const data = JSON.parse(raw.toString());
          this.handleClientMessage(ws, data);
        } catch {
          // Ignore malformed messages
        }
      });

      ws.on("pong", () => {
        const c = this.clients.get(ws);
        if (c) c.lastPing = Date.now();
      });

      ws.on("close", () => {
        this.clients.delete(ws);
      });

      ws.on("error", () => {
        this.clients.delete(ws);
      });

      // Send initial connection confirmation
      this.send(ws, { type: "connected", payload: { timestamp: Date.now() } });
    });
  }

  private handleClientMessage(ws: WebSocket, data: WSEvent) {
    const client = this.clients.get(ws);
    if (!client) return;

    switch (data.type) {
      case "subscribe": {
        const payload = data.payload as { conversation_id: string };
        if (payload.conversation_id) {
          client.subscriptions.add(payload.conversation_id);
        }
        break;
      }
      case "unsubscribe": {
        const payload = data.payload as { conversation_id: string };
        if (payload.conversation_id) {
          client.subscriptions.delete(payload.conversation_id);
        }
        break;
      }
      case "ping": {
        this.send(ws, { type: "pong", payload: { timestamp: Date.now() } });
        break;
      }
    }
  }

  private startPingInterval() {
    this.pingInterval = setInterval(() => {
      const now = Date.now();
      for (const [ws, client] of this.clients) {
        if (now - client.lastPing > 30000) {
          ws.terminate();
          this.clients.delete(ws);
          continue;
        }
        if (ws.readyState === WebSocket.OPEN) {
          ws.ping();
        }
      }
    }, 10000);
  }

  broadcastToConversation(conversationId: string, event: WSEvent): void {
    for (const [ws, client] of this.clients) {
      if (
        client.subscriptions.has(conversationId) &&
        ws.readyState === WebSocket.OPEN
      ) {
        this.send(ws, event);
      }
    }
  }

  broadcastGlobal(event: WSEvent): void {
    for (const [ws] of this.clients) {
      if (ws.readyState === WebSocket.OPEN) {
        this.send(ws, event);
      }
    }
  }

  private send(ws: WebSocket, event: WSEvent) {
    try {
      ws.send(JSON.stringify(event));
    } catch {
      // Connection may have closed
    }
  }

  getClientCount(): number {
    return this.clients.size;
  }

  close() {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
    }
    this.wss.close();
  }
}
