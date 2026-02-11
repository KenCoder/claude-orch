import { useState, useRef, useEffect } from "react";
import { Bell } from "lucide-react";
import { useStore } from "@/store";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatTime } from "@/lib/utils";

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const notifications = useStore((s) => s.notifications);
  const markNotificationRead = useStore((s) => s.markNotificationRead);
  const setActiveConversationId = useStore((s) => s.setActiveConversationId);
  const setActiveView = useStore((s) => s.setActiveView);

  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div className="relative" ref={ref}>
      <Button
        variant="ghost"
        size="icon"
        onClick={() => setOpen(!open)}
        className="relative"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 h-4 w-4 rounded-full bg-blue-500 text-[10px] font-bold text-white flex items-center justify-center">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </Button>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-80 rounded-lg border bg-background shadow-lg z-50">
          <div className="p-3 border-b">
            <h3 className="font-semibold text-sm">Notifications</h3>
          </div>
          <div className="max-h-80 overflow-y-auto">
            {notifications.length === 0 ? (
              <div className="p-4 text-center text-sm text-muted-foreground">
                No notifications
              </div>
            ) : (
              notifications.slice(0, 20).map((notif) => (
                <button
                  key={notif.id}
                  className={cn(
                    "w-full text-left px-3 py-2 hover:bg-accent transition-colors border-b last:border-b-0",
                    !notif.read && "bg-blue-50"
                  )}
                  onClick={() => {
                    markNotificationRead(notif.id);
                    setActiveConversationId(notif.conversation_id);
                    setActiveView("conversations");
                    setOpen(false);
                  }}
                >
                  <div className="text-sm font-medium truncate">
                    {notif.conversation_name}
                  </div>
                  <div className="text-xs text-muted-foreground flex items-center gap-1">
                    Ready for input
                    <span className="ml-auto">
                      {formatTime(new Date(notif.timestamp).toISOString())}
                    </span>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
