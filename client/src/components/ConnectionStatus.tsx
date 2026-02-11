import { useStore } from "@/store";
import { Wifi, WifiOff } from "lucide-react";
import { cn } from "@/lib/utils";

export function ConnectionStatus() {
  const connected = useStore((s) => s.connected);

  return (
    <div
      className={cn(
        "flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium transition-colors",
        connected
          ? "bg-emerald-50 text-emerald-700"
          : "bg-red-50 text-red-700 pending-pulse"
      )}
    >
      {connected ? (
        <>
          <Wifi className="h-3 w-3" />
          Connected
        </>
      ) : (
        <>
          <WifiOff className="h-3 w-3" />
          Reconnecting...
        </>
      )}
    </div>
  );
}
