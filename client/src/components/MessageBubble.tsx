import { cn } from "@/lib/utils";
import { User, Bot, Clock, AlertCircle } from "lucide-react";
import type { Message } from "@/types";

interface MessageBubbleProps {
  message: Message;
  streamingContent?: string;
}

export function MessageBubble({ message, streamingContent }: MessageBubbleProps) {
  const isUser = message.role === "user";
  const isStreaming = message.status === "streaming";
  const isPending = message.status === "pending";
  const isError = message.status === "error";
  const displayContent = streamingContent || message.content;

  // Parse tool uses for display
  let toolUses: Array<{ name: string; input: unknown }> = [];
  if (message.tool_use) {
    try {
      toolUses = JSON.parse(message.tool_use);
    } catch {
      // ignore
    }
  }

  return (
    <div
      className={cn(
        "flex gap-3 py-4 px-4",
        isUser ? "flex-row-reverse" : "flex-row",
        isPending && "pending-pulse"
      )}
    >
      <div
        className={cn(
          "flex h-8 w-8 shrink-0 items-center justify-center rounded-full",
          isUser ? "bg-primary text-primary-foreground" : "bg-muted"
        )}
      >
        {isUser ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
      </div>

      <div
        className={cn(
          "flex flex-col max-w-[75%] min-w-0",
          isUser ? "items-end" : "items-start"
        )}
      >
        <div
          className={cn(
            "rounded-2xl px-4 py-2.5 text-sm leading-relaxed",
            isUser
              ? "bg-primary text-primary-foreground rounded-tr-sm"
              : "bg-muted rounded-tl-sm",
            isError && "border-2 border-destructive/30"
          )}
        >
          {isPending && (
            <div className="flex items-center gap-1.5 text-xs opacity-70 mb-1">
              <Clock className="h-3 w-3" />
              Pending...
            </div>
          )}
          {isError && (
            <div className="flex items-center gap-1.5 text-xs text-destructive mb-1">
              <AlertCircle className="h-3 w-3" />
              Error
            </div>
          )}
          <div className="whitespace-pre-wrap break-words">
            {displayContent || (isStreaming ? "" : "(empty)")}
            {isStreaming && <span className="cursor-blink" />}
          </div>
        </div>

        {toolUses.length > 0 && (
          <div className="mt-1.5 space-y-1">
            {toolUses.map((tool, i) => (
              <div
                key={i}
                className="text-xs bg-secondary/50 rounded px-2 py-1 font-mono text-muted-foreground"
              >
                Used: {tool.name}
              </div>
            ))}
          </div>
        )}

        <div className="text-[10px] text-muted-foreground mt-1 px-1">
          {new Date(message.created_at).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          })}
        </div>
      </div>
    </div>
  );
}
