import type { Project, Conversation, Message } from "../types";

const BASE_URL = "/api";

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(body.error || `Request failed: ${res.status}`);
  }
  return res.json();
}

// Projects
export async function listProjects(): Promise<Project[]> {
  const data = await request<{ projects: Project[] }>("/projects");
  return data.projects;
}

export async function createProject(
  project: Omit<Project, "id" | "created_at" | "updated_at">
): Promise<Project> {
  const data = await request<{ project: Project }>("/projects", {
    method: "POST",
    body: JSON.stringify(project),
  });
  return data.project;
}

export async function getProject(id: string): Promise<Project> {
  const data = await request<{ project: Project }>(`/projects/${id}`);
  return data.project;
}

export async function updateProject(
  id: string,
  updates: Partial<Project>
): Promise<Project> {
  const data = await request<{ project: Project }>(`/projects/${id}`, {
    method: "PUT",
    body: JSON.stringify(updates),
  });
  return data.project;
}

export async function deleteProject(id: string): Promise<void> {
  await request(`/projects/${id}`, { method: "DELETE" });
}

// Conversations
export async function listConversations(
  projectId?: string
): Promise<Conversation[]> {
  const query = projectId ? `?project_id=${projectId}` : "";
  const data = await request<{ conversations: Conversation[] }>(
    `/conversations${query}`
  );
  return data.conversations;
}

export async function createConversation(
  projectId: string,
  name?: string
): Promise<Conversation> {
  const data = await request<{ conversation: Conversation }>("/conversations", {
    method: "POST",
    body: JSON.stringify({ project_id: projectId, name }),
  });
  return data.conversation;
}

export async function getConversation(
  id: string
): Promise<{ conversation: Conversation; messages: Message[]; is_running: boolean }> {
  return request(`/conversations/${id}`);
}

export async function sendMessage(
  conversationId: string,
  content: string
): Promise<Message> {
  const data = await request<{ message: Message }>(
    `/conversations/${conversationId}/messages`,
    {
      method: "POST",
      body: JSON.stringify({ content }),
    }
  );
  return data.message;
}

export async function getMessages(
  conversationId: string,
  limit = 100,
  offset = 0
): Promise<Message[]> {
  const data = await request<{ messages: Message[] }>(
    `/conversations/${conversationId}/messages?limit=${limit}&offset=${offset}`
  );
  return data.messages;
}

export async function stopConversation(id: string): Promise<Conversation> {
  const data = await request<{ conversation: Conversation }>(
    `/conversations/${id}/stop`,
    { method: "POST" }
  );
  return data.conversation;
}

export async function deleteConversation(id: string): Promise<void> {
  await request(`/conversations/${id}`, { method: "DELETE" });
}

export async function getHealth(): Promise<{
  status: string;
  running_sessions: number;
  connected_clients: number;
}> {
  return request("/health");
}
