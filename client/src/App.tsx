import { useStore } from "@/store";
import { ConversationList } from "@/components/ConversationList";
import { ConversationView } from "@/components/ConversationView";
import { ProjectManager } from "@/components/ProjectManager";
import { ConnectionStatus } from "@/components/ConnectionStatus";
import { NotificationBell } from "@/components/NotificationBell";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { TooltipProvider } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import {
  MessageSquare,
  FolderOpen,
  PanelLeftClose,
  PanelLeft,
  Zap,
} from "lucide-react";

function App() {
  const sidebarOpen = useStore((s) => s.sidebarOpen);
  const setSidebarOpen = useStore((s) => s.setSidebarOpen);
  const activeView = useStore((s) => s.activeView);
  const setActiveView = useStore((s) => s.setActiveView);

  return (
    <TooltipProvider>
      <div className="h-screen flex flex-col overflow-hidden">
        {/* Top bar */}
        <header className="h-12 border-b flex items-center justify-between px-4 bg-background shrink-0">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={() => setSidebarOpen(!sidebarOpen)}
            >
              {sidebarOpen ? (
                <PanelLeftClose className="h-4 w-4" />
              ) : (
                <PanelLeft className="h-4 w-4" />
              )}
            </Button>
            <div className="flex items-center gap-2">
              <Zap className="h-4 w-4 text-primary" />
              <span className="font-semibold text-sm">Claude Orchestrator</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <ConnectionStatus />
            <NotificationBell />
          </div>
        </header>

        {/* Main content */}
        <div className="flex-1 flex min-h-0">
          {/* Sidebar */}
          <aside
            className={cn(
              "border-r bg-sidebar-background flex flex-col transition-all duration-200 shrink-0",
              sidebarOpen ? "w-72" : "w-0 overflow-hidden"
            )}
          >
            {/* Sidebar tabs */}
            <div className="flex border-b shrink-0">
              <button
                className={cn(
                  "flex-1 flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium transition-colors",
                  activeView === "conversations"
                    ? "text-foreground border-b-2 border-primary"
                    : "text-muted-foreground hover:text-foreground"
                )}
                onClick={() => setActiveView("conversations")}
              >
                <MessageSquare className="h-3.5 w-3.5" />
                Conversations
              </button>
              <button
                className={cn(
                  "flex-1 flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium transition-colors",
                  activeView === "projects"
                    ? "text-foreground border-b-2 border-primary"
                    : "text-muted-foreground hover:text-foreground"
                )}
                onClick={() => setActiveView("projects")}
              >
                <FolderOpen className="h-3.5 w-3.5" />
                Projects
              </button>
            </div>

            {/* Sidebar content */}
            <div className="flex-1 min-h-0">
              {activeView === "conversations" ? (
                <ConversationList />
              ) : (
                <ProjectManager />
              )}
            </div>
          </aside>

          {/* Main area */}
          <main className="flex-1 flex min-w-0">
            <ConversationView />
          </main>
        </div>
      </div>
    </TooltipProvider>
  );
}

export default App;
