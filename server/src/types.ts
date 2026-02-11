export interface Project {
  id: string;
  name: string;
  description: string;
  setup_file: string; // path to Python setup file
  work_dir: string; // working directory for conversations
  created_at: string;
  updated_at: string;
}

export interface Conversation {
  id: string;
  project_id: string;
  name: string;
  status: ConversationStatus;
  session_id: string | null; // Claude session ID for resumption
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
  tool_use?: string; // JSON serialized tool use info
  created_at: string;
}

export type MessageStatus = "pending" | "streaming" | "complete" | "error";

// WebSocket event types
export interface WSEvent {
  type: string;
  payload: unknown;
}

export interface WSConversationUpdate {
  type: "conversation:update";
  payload: {
    conversation: Conversation;
  };
}

export interface WSMessageStream {
  type: "message:stream";
  payload: {
    conversation_id: string;
    message_id: string;
    content: string;
    done: boolean;
  };
}

export interface WSMessageComplete {
  type: "message:complete";
  payload: {
    conversation_id: string;
    message: Message;
  };
}

export interface WSTurnReady {
  type: "notification:turn_ready";
  payload: {
    conversation_id: string;
    conversation_name: string;
  };
}

export interface WSSubscribe {
  type: "subscribe";
  payload: {
    conversation_id: string;
  };
}

export interface WSUnsubscribe {
  type: "unsubscribe";
  payload: {
    conversation_id: string;
  };
}

// API request/response types
export interface CreateProjectRequest {
  name: string;
  description?: string;
  setup_file: string;
  work_dir: string;
}

export interface CreateConversationRequest {
  project_id: string;
  name?: string;
}

export interface SendMessageRequest {
  content: string;
}
