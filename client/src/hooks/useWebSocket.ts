import { useEffect, useRef, useCallback } from "react";
import { useStore } from "../store";
import type { Conversation, Message } from "../types";

export function useWebSocket() {
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout>>();
  const reconnectAttemptRef = useRef(0);
  const subscribedRef = useRef<Set<string>>(new Set());

  const {
    setConnected,
    updateConversationInStore,
    addMessage,
    updateMessage,
    setStreamingContent,
    clearStreamingContent,
    addNotification,
  } = useStore.getState();

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return;

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    const ws = new WebSocket(wsUrl);

    ws.onopen = () => {
      wsRef.current = ws;
      reconnectAttemptRef.current = 0;
      useStore.getState().setConnected(true);

      // Re-subscribe to all previously subscribed conversations
      for (const convId of subscribedRef.current) {
        ws.send(JSON.stringify({ type: "subscribe", payload: { conversation_id: convId } }));
      }
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        handleWSEvent(data);
      } catch {
        // Ignore malformed messages
      }
    };

    ws.onclose = () => {
      wsRef.current = null;
      useStore.getState().setConnected(false);
      scheduleReconnect();
    };

    ws.onerror = () => {
      ws.close();
    };
  }, []);

  const scheduleReconnect = useCallback(() => {
    const attempt = reconnectAttemptRef.current;
    const delay = Math.min(1000 * Math.pow(2, attempt), 30000);
    reconnectAttemptRef.current = attempt + 1;

    reconnectTimeoutRef.current = setTimeout(() => {
      connect();
    }, delay);
  }, [connect]);

  const handleWSEvent = useCallback((data: { type: string; payload: Record<string, unknown> }) => {
    const store = useStore.getState();
    switch (data.type) {
      case "conversation:update": {
        const conv = data.payload.conversation as Conversation;
        store.updateConversationInStore(conv);
        break;
      }
      case "message:stream": {
        const payload = data.payload as {
          conversation_id: string;
          message_id: string;
          content: string;
          done: boolean;
        };
        if (payload.done) {
          store.clearStreamingContent(payload.message_id);
        } else {
          store.setStreamingContent(payload.message_id, payload.content);
        }
        break;
      }
      case "message:complete": {
        const payload = data.payload as {
          conversation_id: string;
          message: Message;
        };
        store.addMessage(payload.conversation_id, payload.message);
        break;
      }
      case "notification:turn_ready": {
        const payload = data.payload as {
          conversation_id: string;
          conversation_name: string;
        };
        store.addNotification({
          id: `${payload.conversation_id}-${Date.now()}`,
          conversation_id: payload.conversation_id,
          conversation_name: payload.conversation_name,
          timestamp: Date.now(),
          read: false,
        });

        // Browser notification if permitted
        if (Notification.permission === "granted") {
          new Notification("Claude Ready", {
            body: `${payload.conversation_name} is ready for your input`,
            tag: payload.conversation_id,
          });
        }
        break;
      }
    }
  }, []);

  const subscribe = useCallback((conversationId: string) => {
    subscribedRef.current.add(conversationId);
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({ type: "subscribe", payload: { conversation_id: conversationId } })
      );
    }
  }, []);

  const unsubscribe = useCallback((conversationId: string) => {
    subscribedRef.current.delete(conversationId);
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({ type: "unsubscribe", payload: { conversation_id: conversationId } })
      );
    }
  }, []);

  useEffect(() => {
    connect();

    // Request notification permission
    if ("Notification" in window && Notification.permission === "default") {
      Notification.requestPermission();
    }

    return () => {
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, [connect]);

  return { subscribe, unsubscribe };
}
