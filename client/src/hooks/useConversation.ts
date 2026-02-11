import { useEffect, useCallback, useState, useMemo } from "react";
import { useStore } from "../store";
import * as api from "../lib/api";

const EMPTY_MESSAGES: never[] = [];

export function useConversation(conversationId: string | null) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const messages = useStore(
    (s) => (conversationId ? s.messages[conversationId] : undefined) ?? EMPTY_MESSAGES
  );
  const conversation = useStore((s) =>
    s.conversations.find((c) => c.id === conversationId)
  );
  const streamingContent = useStore((s) => s.streamingContent);

  const loadConversation = useCallback(async () => {
    if (!conversationId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await api.getConversation(conversationId);
      useStore.getState().setMessages(conversationId, data.messages);
      useStore.getState().updateConversationInStore(data.conversation);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load conversation");
    } finally {
      setLoading(false);
    }
  }, [conversationId]);

  useEffect(() => {
    loadConversation();
  }, [loadConversation]);

  const sendMessage = useCallback(
    async (content: string) => {
      if (!conversationId) return;
      const store = useStore.getState();

      // If disconnected, queue the message locally
      if (!store.connected) {
        const tempId = `pending-${Date.now()}`;
        store.addPendingMessage(conversationId, content, tempId);
        store.addMessage(conversationId, {
          id: tempId,
          conversation_id: conversationId,
          role: "user",
          content,
          status: "pending",
          created_at: new Date().toISOString(),
        });
        return;
      }

      try {
        await api.sendMessage(conversationId, content);
      } catch (err) {
        // If send fails (network error), queue it
        const tempId = `pending-${Date.now()}`;
        store.addPendingMessage(conversationId, content, tempId);
        store.addMessage(conversationId, {
          id: tempId,
          conversation_id: conversationId,
          role: "user",
          content,
          status: "pending",
          created_at: new Date().toISOString(),
        });
      }
    },
    [conversationId]
  );

  // Retry pending messages when connection restores
  const connected = useStore((s) => s.connected);
  useEffect(() => {
    if (!connected || !conversationId) return;
    const store = useStore.getState();
    const pending = store.pendingMessages.filter(
      (m) => m.conversationId === conversationId
    );
    for (const msg of pending) {
      api
        .sendMessage(conversationId, msg.content)
        .then(() => {
          store.removePendingMessage(msg.tempId);
          // Remove the pending message and let the server response replace it
          store.updateMessage(conversationId, msg.tempId, { status: "complete" });
        })
        .catch(() => {
          // Keep in pending queue
        });
    }
  }, [connected, conversationId]);

  return {
    conversation,
    messages,
    streamingContent,
    loading,
    error,
    sendMessage,
    reload: loadConversation,
  };
}
