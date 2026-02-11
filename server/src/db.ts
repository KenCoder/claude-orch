import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";
import type { Project, Conversation, Message } from "./types.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export class DB {
  private db: Database.Database;

  constructor(dbPath?: string) {
    const resolvedPath = dbPath || path.join(__dirname, "..", "claude-orch.db");
    this.db = new Database(resolvedPath);
    this.db.pragma("journal_mode = WAL");
    this.db.pragma("foreign_keys = ON");
    this.init();
  }

  private init() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS projects (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        setup_file TEXT NOT NULL,
        work_dir TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS conversations (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        name TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'starting',
        session_id TEXT,
        work_dir TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS messages (
        id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
        content TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'complete',
        tool_use TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_conversations_project ON conversations(project_id);
      CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages(conversation_id);
      CREATE INDEX IF NOT EXISTS idx_conversations_status ON conversations(status);
    `);
  }

  // Projects
  createProject(project: Project): Project {
    const stmt = this.db.prepare(`
      INSERT INTO projects (id, name, description, setup_file, work_dir, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      project.id,
      project.name,
      project.description,
      project.setup_file,
      project.work_dir,
      project.created_at,
      project.updated_at
    );
    return project;
  }

  getProject(id: string): Project | undefined {
    return this.db
      .prepare("SELECT * FROM projects WHERE id = ?")
      .get(id) as Project | undefined;
  }

  listProjects(): Project[] {
    return this.db
      .prepare("SELECT * FROM projects ORDER BY created_at DESC")
      .all() as Project[];
  }

  updateProject(
    id: string,
    updates: Partial<Pick<Project, "name" | "description" | "setup_file" | "work_dir">>
  ): Project | undefined {
    const fields: string[] = [];
    const values: unknown[] = [];
    for (const [key, value] of Object.entries(updates)) {
      if (value !== undefined) {
        fields.push(`${key} = ?`);
        values.push(value);
      }
    }
    if (fields.length === 0) return this.getProject(id);
    fields.push("updated_at = datetime('now')");
    values.push(id);
    this.db
      .prepare(`UPDATE projects SET ${fields.join(", ")} WHERE id = ?`)
      .run(...values);
    return this.getProject(id);
  }

  deleteProject(id: string): boolean {
    const result = this.db
      .prepare("DELETE FROM projects WHERE id = ?")
      .run(id);
    return result.changes > 0;
  }

  // Conversations
  createConversation(conv: Conversation): Conversation {
    const stmt = this.db.prepare(`
      INSERT INTO conversations (id, project_id, name, status, session_id, work_dir, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      conv.id,
      conv.project_id,
      conv.name,
      conv.status,
      conv.session_id,
      conv.work_dir,
      conv.created_at,
      conv.updated_at
    );
    return conv;
  }

  getConversation(id: string): Conversation | undefined {
    return this.db
      .prepare("SELECT * FROM conversations WHERE id = ?")
      .get(id) as Conversation | undefined;
  }

  listConversations(projectId?: string): Conversation[] {
    if (projectId) {
      return this.db
        .prepare(
          "SELECT * FROM conversations WHERE project_id = ? ORDER BY updated_at DESC"
        )
        .all(projectId) as Conversation[];
    }
    return this.db
      .prepare("SELECT * FROM conversations ORDER BY updated_at DESC")
      .all() as Conversation[];
  }

  updateConversation(
    id: string,
    updates: Partial<Pick<Conversation, "name" | "status" | "session_id">>
  ): Conversation | undefined {
    const fields: string[] = [];
    const values: unknown[] = [];
    for (const [key, value] of Object.entries(updates)) {
      if (value !== undefined) {
        fields.push(`${key} = ?`);
        values.push(value);
      }
    }
    if (fields.length === 0) return this.getConversation(id);
    fields.push("updated_at = datetime('now')");
    values.push(id);
    this.db
      .prepare(`UPDATE conversations SET ${fields.join(", ")} WHERE id = ?`)
      .run(...values);
    return this.getConversation(id);
  }

  deleteConversation(id: string): boolean {
    const result = this.db
      .prepare("DELETE FROM conversations WHERE id = ?")
      .run(id);
    return result.changes > 0;
  }

  getConversationsByStatus(status: string): Conversation[] {
    return this.db
      .prepare("SELECT * FROM conversations WHERE status = ?")
      .all(status) as Conversation[];
  }

  // Messages
  createMessage(message: Message): Message {
    const stmt = this.db.prepare(`
      INSERT INTO messages (id, conversation_id, role, content, status, tool_use, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      message.id,
      message.conversation_id,
      message.role,
      message.content,
      message.status,
      message.tool_use || null,
      message.created_at
    );
    return message;
  }

  updateMessage(
    id: string,
    updates: Partial<Pick<Message, "content" | "status" | "tool_use">>
  ): Message | undefined {
    const fields: string[] = [];
    const values: unknown[] = [];
    for (const [key, value] of Object.entries(updates)) {
      if (value !== undefined) {
        fields.push(`${key} = ?`);
        values.push(value);
      }
    }
    if (fields.length === 0) return this.getMessage(id);
    values.push(id);
    this.db
      .prepare(`UPDATE messages SET ${fields.join(", ")} WHERE id = ?`)
      .run(...values);
    return this.getMessage(id);
  }

  getMessage(id: string): Message | undefined {
    return this.db
      .prepare("SELECT * FROM messages WHERE id = ?")
      .get(id) as Message | undefined;
  }

  getMessages(conversationId: string, limit = 100, offset = 0): Message[] {
    return this.db
      .prepare(
        "SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC LIMIT ? OFFSET ?"
      )
      .all(conversationId, limit, offset) as Message[];
  }

  deleteMessage(id: string): boolean {
    const result = this.db
      .prepare("DELETE FROM messages WHERE id = ?")
      .run(id);
    return result.changes > 0;
  }

  close() {
    this.db.close();
  }
}
