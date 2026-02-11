import { create } from "zustand";
import type { Project, Conversation, Message, Notification } from "../types";

interface AppState {
  // Connection state
  connected: boolean;
  setConnected: (connected: boolean) => void;

  // Projects
  projects: Project[];
  setProjects: (projects: Project[]) => void;
  addProject: (project: Project) => void;
  removeProject: (id: string) => void;
  updateProjectInStore: (project: Project) => void;

  // Conversations
  conversations: Conversation[];
  setConversations: (conversations: Conversation[]) => void;
  addConversation: (conversation: Conversation) => void;
  updateConversationInStore: (conversation: Conversation) => void;
  removeConversation: (id: string) => void;

  // Active conversation
  activeConversationId: string | null;
  setActiveConversationId: (id: string | null) => void;

  // Messages for active conversation
  messages: Record<string, Message[]>;
  setMessages: (conversationId: string, messages: Message[]) => void;
  addMessage: (conversationId: string, message: Message) => void;
  updateMessage: (conversationId: string, messageId: string, updates: Partial<Message>) => void;

  // Streaming content
  streamingContent: Record<string, string>;
  setStreamingContent: (messageId: string, content: string) => void;
  clearStreamingContent: (messageId: string) => void;

  // Pending messages (offline queue)
  pendingMessages: Array<{ conversationId: string; content: string; tempId: string }>;
  addPendingMessage: (conversationId: string, content: string, tempId: string) => void;
  removePendingMessage: (tempId: string) => void;

  // Notifications
  notifications: Notification[];
  addNotification: (notification: Notification) => void;
  markNotificationRead: (id: string) => void;
  clearNotifications: () => void;

  // UI state
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
  activeView: "conversations" | "projects";
  setActiveView: (view: "conversations" | "projects") => void;
}

export const useStore = create<AppState>((set) => ({
  // Connection
  connected: false,
  setConnected: (connected) => set({ connected }),

  // Projects
  projects: [],
  setProjects: (projects) => set({ projects }),
  addProject: (project) =>
    set((state) => ({ projects: [project, ...state.projects] })),
  removeProject: (id) =>
    set((state) => ({
      projects: state.projects.filter((p) => p.id !== id),
    })),
  updateProjectInStore: (project) =>
    set((state) => ({
      projects: state.projects.map((p) => (p.id === project.id ? project : p)),
    })),

  // Conversations
  conversations: [],
  setConversations: (conversations) => set({ conversations }),
  addConversation: (conversation) =>
    set((state) => ({
      conversations: [conversation, ...state.conversations],
    })),
  updateConversationInStore: (conversation) =>
    set((state) => ({
      conversations: state.conversations.map((c) =>
        c.id === conversation.id ? conversation : c
      ),
    })),
  removeConversation: (id) =>
    set((state) => ({
      conversations: state.conversations.filter((c) => c.id !== id),
    })),

  // Active conversation
  activeConversationId: null,
  setActiveConversationId: (id) => set({ activeConversationId: id }),

  // Messages
  messages: {},
  setMessages: (conversationId, messages) =>
    set((state) => ({
      messages: { ...state.messages, [conversationId]: messages },
    })),
  addMessage: (conversationId, message) =>
    set((state) => {
      const existing = state.messages[conversationId] || [];
      // Avoid duplicates
      const updated = existing.some((m) => m.id === message.id)
        ? existing.map((m) => (m.id === message.id ? message : m))
        : [...existing, message];
      return { messages: { ...state.messages, [conversationId]: updated } };
    }),
  updateMessage: (conversationId, messageId, updates) =>
    set((state) => {
      const existing = state.messages[conversationId] || [];
      return {
        messages: {
          ...state.messages,
          [conversationId]: existing.map((m) =>
            m.id === messageId ? { ...m, ...updates } : m
          ),
        },
      };
    }),

  // Streaming
  streamingContent: {},
  setStreamingContent: (messageId, content) =>
    set((state) => ({
      streamingContent: { ...state.streamingContent, [messageId]: content },
    })),
  clearStreamingContent: (messageId) =>
    set((state) => {
      const { [messageId]: _, ...rest } = state.streamingContent;
      return { streamingContent: rest };
    }),

  // Pending messages
  pendingMessages: [],
  addPendingMessage: (conversationId, content, tempId) =>
    set((state) => ({
      pendingMessages: [
        ...state.pendingMessages,
        { conversationId, content, tempId },
      ],
    })),
  removePendingMessage: (tempId) =>
    set((state) => ({
      pendingMessages: state.pendingMessages.filter((m) => m.tempId !== tempId),
    })),

  // Notifications
  notifications: [],
  addNotification: (notification) =>
    set((state) => ({
      notifications: [notification, ...state.notifications].slice(0, 50),
    })),
  markNotificationRead: (id) =>
    set((state) => ({
      notifications: state.notifications.map((n) =>
        n.id === id ? { ...n, read: true } : n
      ),
    })),
  clearNotifications: () => set({ notifications: [] }),

  // UI
  sidebarOpen: true,
  setSidebarOpen: (open) => set({ sidebarOpen: open }),
  activeView: "conversations",
  setActiveView: (view) => set({ activeView: view }),
}));
