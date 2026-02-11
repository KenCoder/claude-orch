export interface Project {
  id: string;
  name: string;
  description: string;
  setup_file: string;
  work_dir: string;
  created_at: string;
  updated_at: string;
}

export interface Conversation {
  id: string;
  project_id: string;
  name: string;
  status: ConversationStatus;
  session_id: string | null;
  work_dir: string;
  created_at: string;
  updated_at: string;
}

export type ConversationStatus =
  | "starting"
  | "running"
  | "waiting_for_user"
  | "error"
  | "stopped";

export interface Message {
  id: string;
  conversation_id: string;
  role: "user" | "assistant" | "system";
  content: string;
  status: MessageStatus;
  tool_use?: string;
  created_at: string;
}

export type MessageStatus = "pending" | "streaming" | "complete" | "error";

export interface WSEvent {
  type: string;
  payload: Record<string, unknown>;
}

export interface Notification {
  id: string;
  conversation_id: string;
  conversation_name: string;
  timestamp: number;
  read: boolean;
}
