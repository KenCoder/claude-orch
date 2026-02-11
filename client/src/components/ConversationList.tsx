import { useEffect, useState } from "react";
import { useStore } from "@/store";
import * as api from "@/lib/api";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn, formatTime, statusColor, statusLabel } from "@/lib/utils";
import {
  MessageSquare,
  Plus,
  Trash2,
  Square,
  Circle,
  Loader2,
} from "lucide-react";
import type { ConversationStatus } from "@/types";

function StatusDot({ status }: { status: ConversationStatus }) {
  if (status === "running" || status === "starting") {
    return <Loader2 className={cn("h-3 w-3 animate-spin", statusColor(status))} />;
  }
  return (
    <Circle
      className={cn("h-2.5 w-2.5 fill-current", statusColor(status))}
    />
  );
}

export function ConversationList() {
  const conversations = useStore((s) => s.conversations);
  const projects = useStore((s) => s.projects);
  const activeConversationId = useStore((s) => s.activeConversationId);
  const setActiveConversationId = useStore((s) => s.setActiveConversationId);
  const setConversations = useStore((s) => s.setConversations);
  const addConversation = useStore((s) => s.addConversation);
  const removeConversation = useStore((s) => s.removeConversation);

  const [showNewDialog, setShowNewDialog] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [convName, setConvName] = useState("");
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    api.listConversations().then(setConversations).catch(console.error);
    const interval = setInterval(() => {
      api.listConversations().then(setConversations).catch(() => {});
    }, 10000);
    return () => clearInterval(interval);
  }, [setConversations]);

  const handleCreate = async () => {
    if (!selectedProjectId) return;
    setCreating(true);
    try {
      const conv = await api.createConversation(
        selectedProjectId,
        convName || undefined
      );
      addConversation(conv);
      setActiveConversationId(conv.id);
      setShowNewDialog(false);
      setConvName("");
      setSelectedProjectId("");
    } catch (err) {
      console.error("Failed to create conversation:", err);
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await api.deleteConversation(id);
      removeConversation(id);
      if (activeConversationId === id) {
        setActiveConversationId(null);
      }
    } catch (err) {
      console.error("Failed to delete conversation:", err);
    }
  };

  const handleStop = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await api.stopConversation(id);
    } catch (err) {
      console.error("Failed to stop conversation:", err);
    }
  };

  return (
    <div className="flex flex-col h-full">
      <div className="p-3 border-b flex items-center justify-between">
        <h2 className="font-semibold text-sm">Conversations</h2>
        <Button
          size="sm"
          variant="outline"
          onClick={() => setShowNewDialog(true)}
          disabled={projects.length === 0}
        >
          <Plus className="h-3 w-3" />
          New
        </Button>
      </div>

      <ScrollArea className="flex-1">
        <div className="p-2 space-y-1">
          {conversations.length === 0 && (
            <div className="text-center text-sm text-muted-foreground py-8 px-4">
              {projects.length === 0
                ? "Create a project first to start conversations"
                : "No conversations yet. Click 'New' to start one."}
            </div>
          )}
          {conversations.map((conv) => (
            <button
              key={conv.id}
              className={cn(
                "w-full text-left rounded-lg p-3 transition-colors hover:bg-accent group",
                activeConversationId === conv.id && "bg-accent"
              )}
              onClick={() => setActiveConversationId(conv.id)}
            >
              <div className="flex items-start gap-2">
                <MessageSquare className="h-4 w-4 mt-0.5 text-muted-foreground shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium truncate block">
                      {conv.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    <StatusDot status={conv.status} />
                    <span
                      className={cn(
                        "text-xs",
                        statusColor(conv.status)
                      )}
                    >
                      {statusLabel(conv.status)}
                    </span>
                    <span className="text-xs text-muted-foreground ml-auto">
                      {formatTime(conv.updated_at)}
                    </span>
                  </div>
                </div>
                <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  {(conv.status === "running" || conv.status === "starting") && (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-6 w-6"
                      onClick={(e) => handleStop(conv.id, e)}
                    >
                      <Square className="h-3 w-3" />
                    </Button>
                  )}
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-6 w-6 text-destructive"
                    onClick={(e) => handleDelete(conv.id, e)}
                  >
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
              </div>
            </button>
          ))}
        </div>
      </ScrollArea>

      <Dialog open={showNewDialog} onOpenChange={setShowNewDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New Conversation</DialogTitle>
            <DialogDescription>
              Select a project and start a new Claude conversation.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label className="text-sm font-medium mb-1 block">Project</label>
              <select
                className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm"
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
              >
                <option value="">Select a project...</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">
                Name (optional)
              </label>
              <Input
                placeholder="Conversation name..."
                value={convName}
                onChange={(e) => setConvName(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowNewDialog(false)}
            >
              Cancel
            </Button>
            <Button
              onClick={handleCreate}
              disabled={!selectedProjectId || creating}
            >
              {creating && <Loader2 className="h-4 w-4 animate-spin" />}
              Launch
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
