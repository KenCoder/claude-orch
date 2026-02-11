import { useState, useRef, useEffect, useCallback } from "react";
import { useStore } from "@/store";
import { useConversation } from "@/hooks/useConversation";
import { useWebSocket } from "@/hooks/useWebSocket";
import { MessageBubble } from "./MessageBubble";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { cn, statusColor, statusLabel } from "@/lib/utils";
import {
  Send,
  Loader2,
  MessageSquarePlus,
  RefreshCw,
  WifiOff,
} from "lucide-react";

export function ConversationView() {
  const activeConversationId = useStore((s) => s.activeConversationId);
  const connected = useStore((s) => s.connected);
  const { subscribe, unsubscribe } = useWebSocket();

  const {
    conversation,
    messages,
    streamingContent,
    loading,
    error,
    sendMessage,
    reload,
  } = useConversation(activeConversationId);

  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Subscribe to conversation WebSocket events
  useEffect(() => {
    if (activeConversationId) {
      subscribe(activeConversationId);
      return () => unsubscribe(activeConversationId);
    }
  }, [activeConversationId, subscribe, unsubscribe]);

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamingContent]);

  // Auto-resize textarea
  const handleTextareaChange = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      setInput(e.target.value);
      const el = e.target;
      el.style.height = "auto";
      el.style.height = Math.min(el.scrollHeight, 200) + "px";
    },
    []
  );

  const handleSend = async () => {
    const trimmed = input.trim();
    if (!trimmed || !activeConversationId) return;

    setSending(true);
    setInput("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }

    try {
      await sendMessage(trimmed);
    } finally {
      setSending(false);
      textareaRef.current?.focus();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  // Empty state
  if (!activeConversationId) {
    return (
      <div className="flex-1 flex items-center justify-center bg-muted/30">
        <div className="text-center">
          <MessageSquarePlus className="h-12 w-12 text-muted-foreground/50 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-muted-foreground">
            Select a conversation
          </h3>
          <p className="text-sm text-muted-foreground/70 mt-1">
            Choose a conversation from the sidebar or create a new one
          </p>
        </div>
      </div>
    );
  }

  if (loading && messages.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="text-center">
          <p className="text-destructive mb-2">{error}</p>
          <Button variant="outline" onClick={reload}>
            <RefreshCw className="h-4 w-4" />
            Retry
          </Button>
        </div>
      </div>
    );
  }

  const isRunning =
    conversation?.status === "running" ||
    conversation?.status === "starting";
  const canSend =
    conversation?.status === "waiting_for_user" ||
    conversation?.status === "running";

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b bg-background">
        <div className="flex items-center gap-3 min-w-0">
          <h2 className="font-semibold text-sm truncate">
            {conversation?.name}
          </h2>
          {conversation && (
            <Badge
              variant="secondary"
              className={cn("text-xs shrink-0", statusColor(conversation.status))}
            >
              {statusLabel(conversation.status)}
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-2">
          {!connected && (
            <Badge variant="outline" className="text-xs text-orange-600 border-orange-300">
              <WifiOff className="h-3 w-3 mr-1" />
              Offline
            </Badge>
          )}
          <Button variant="ghost" size="icon" onClick={reload}>
            <RefreshCw className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-3xl mx-auto">
          {messages.map((msg) => (
            <MessageBubble
              key={msg.id}
              message={msg}
              streamingContent={
                msg.status === "streaming"
                  ? streamingContent.get(msg.id)
                  : undefined
              }
            />
          ))}
          {isRunning && messages[messages.length - 1]?.role === "user" && (
            <div className="flex gap-3 py-4 px-4">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted">
                <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
              </div>
              <div className="flex items-center text-sm text-muted-foreground">
                Claude is thinking...
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Input area */}
      <Separator />
      <div className="p-4 bg-background">
        <div className="max-w-3xl mx-auto">
          <div className="flex gap-2 items-end">
            <div className="flex-1 relative">
              <textarea
                ref={textareaRef}
                className="w-full min-h-[44px] max-h-[200px] rounded-lg border border-input bg-background px-4 py-3 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring resize-none"
                placeholder={
                  !connected
                    ? "Type a message (will be sent when connected)..."
                    : canSend
                      ? "Type a message... (Shift+Enter for newline)"
                      : isRunning
                        ? "Claude is working... Your message will be queued"
                        : "Conversation stopped"
                }
                value={input}
                onChange={handleTextareaChange}
                onKeyDown={handleKeyDown}
                rows={1}
                disabled={
                  conversation?.status === "stopped" ||
                  conversation?.status === "error"
                }
              />
              {!connected && input.length > 0 && (
                <div className="absolute bottom-1 right-2 text-[10px] text-orange-500">
                  Will send when connected
                </div>
              )}
            </div>
            <Button
              size="icon"
              className="h-[44px] w-[44px] shrink-0"
              onClick={handleSend}
              disabled={
                !input.trim() ||
                sending ||
                conversation?.status === "stopped"
              }
            >
              {sending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
