import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatTime(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return "just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString();
}

export function statusColor(status: string): string {
  switch (status) {
    case "running":
    case "starting":
      return "text-blue-500";
    case "waiting_for_user":
      return "text-success";
    case "error":
      return "text-destructive";
    case "stopped":
      return "text-muted-foreground";
    default:
      return "text-muted-foreground";
  }
}

export function statusLabel(status: string): string {
  switch (status) {
    case "starting":
      return "Starting";
    case "running":
      return "Running";
    case "waiting_for_user":
      return "Ready";
    case "error":
      return "Error";
    case "stopped":
      return "Stopped";
    default:
      return status;
  }
}
