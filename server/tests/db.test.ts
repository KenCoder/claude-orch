import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { DB } from "../src/db.js";
import { v4 as uuid } from "uuid";
import fs from "fs";
import path from "path";
import type { Project, Conversation, Message } from "../src/types.js";

const TEST_DB_PATH = path.join(import.meta.dirname, "test.db");

let db: DB;

function makeProject(overrides?: Partial<Project>): Project {
  const now = new Date().toISOString();
  return {
    id: uuid(),
    name: "Test Project",
    description: "A test project",
    setup_file: "/tmp/setup.py",
    work_dir: "/tmp/test",
    created_at: now,
    updated_at: now,
    ...overrides,
  };
}

function makeConversation(
  projectId: string,
  overrides?: Partial<Conversation>
): Conversation {
  const now = new Date().toISOString();
  return {
    id: uuid(),
    project_id: projectId,
    name: "Test Conversation",
    status: "starting",
    session_id: null,
    work_dir: "/tmp/test/conv1",
    created_at: now,
    updated_at: now,
    ...overrides,
  };
}

function makeMessage(
  conversationId: string,
  overrides?: Partial<Message>
): Message {
  return {
    id: uuid(),
    conversation_id: conversationId,
    role: "user",
    content: "Hello, Claude!",
    status: "complete",
    created_at: new Date().toISOString(),
    ...overrides,
  };
}

beforeEach(() => {
  db = new DB(TEST_DB_PATH);
});

afterEach(() => {
  db.close();
  try {
    fs.unlinkSync(TEST_DB_PATH);
    fs.unlinkSync(TEST_DB_PATH + "-wal");
    fs.unlinkSync(TEST_DB_PATH + "-shm");
  } catch {
    // Ignore if files don't exist
  }
});

describe("DB - Projects", () => {
  it("should create and retrieve a project", () => {
    const project = makeProject();
    db.createProject(project);

    const retrieved = db.getProject(project.id);
    expect(retrieved).toBeDefined();
    expect(retrieved!.name).toBe("Test Project");
    expect(retrieved!.setup_file).toBe("/tmp/setup.py");
  });

  it("should list all projects", () => {
    db.createProject(makeProject({ name: "Project 1" }));
    db.createProject(makeProject({ name: "Project 2" }));

    const projects = db.listProjects();
    expect(projects).toHaveLength(2);
  });

  it("should update a project", () => {
    const project = makeProject();
    db.createProject(project);

    db.updateProject(project.id, { name: "Updated Name" });
    const updated = db.getProject(project.id);
    expect(updated!.name).toBe("Updated Name");
  });

  it("should delete a project", () => {
    const project = makeProject();
    db.createProject(project);

    const deleted = db.deleteProject(project.id);
    expect(deleted).toBe(true);
    expect(db.getProject(project.id)).toBeUndefined();
  });

  it("should return false when deleting non-existent project", () => {
    const deleted = db.deleteProject("non-existent");
    expect(deleted).toBe(false);
  });
});

describe("DB - Conversations", () => {
  let projectId: string;

  beforeEach(() => {
    const project = makeProject();
    db.createProject(project);
    projectId = project.id;
  });

  it("should create and retrieve a conversation", () => {
    const conv = makeConversation(projectId);
    db.createConversation(conv);

    const retrieved = db.getConversation(conv.id);
    expect(retrieved).toBeDefined();
    expect(retrieved!.name).toBe("Test Conversation");
    expect(retrieved!.status).toBe("starting");
    expect(retrieved!.project_id).toBe(projectId);
  });

  it("should list conversations by project", () => {
    db.createConversation(makeConversation(projectId, { name: "Conv 1" }));
    db.createConversation(makeConversation(projectId, { name: "Conv 2" }));

    const convs = db.listConversations(projectId);
    expect(convs).toHaveLength(2);
  });

  it("should list all conversations", () => {
    db.createConversation(makeConversation(projectId));
    const all = db.listConversations();
    expect(all).toHaveLength(1);
  });

  it("should update conversation status", () => {
    const conv = makeConversation(projectId);
    db.createConversation(conv);

    db.updateConversation(conv.id, { status: "running" });
    const updated = db.getConversation(conv.id);
    expect(updated!.status).toBe("running");
  });

  it("should update conversation session_id", () => {
    const conv = makeConversation(projectId);
    db.createConversation(conv);

    db.updateConversation(conv.id, { session_id: "session-123" });
    const updated = db.getConversation(conv.id);
    expect(updated!.session_id).toBe("session-123");
  });

  it("should cascade delete conversations when project is deleted", () => {
    const conv = makeConversation(projectId);
    db.createConversation(conv);

    db.deleteProject(projectId);
    expect(db.getConversation(conv.id)).toBeUndefined();
  });

  it("should get conversations by status", () => {
    db.createConversation(
      makeConversation(projectId, { status: "running" })
    );
    db.createConversation(
      makeConversation(projectId, { status: "waiting_for_user" })
    );
    db.createConversation(
      makeConversation(projectId, { status: "running" })
    );

    const running = db.getConversationsByStatus("running");
    expect(running).toHaveLength(2);

    const waiting = db.getConversationsByStatus("waiting_for_user");
    expect(waiting).toHaveLength(1);
  });
});

describe("DB - Messages", () => {
  let conversationId: string;

  beforeEach(() => {
    const project = makeProject();
    db.createProject(project);
    const conv = makeConversation(project.id);
    db.createConversation(conv);
    conversationId = conv.id;
  });

  it("should create and retrieve a message", () => {
    const msg = makeMessage(conversationId);
    db.createMessage(msg);

    const retrieved = db.getMessage(msg.id);
    expect(retrieved).toBeDefined();
    expect(retrieved!.content).toBe("Hello, Claude!");
    expect(retrieved!.role).toBe("user");
  });

  it("should list messages in order", () => {
    const msg1 = makeMessage(conversationId, {
      content: "First",
      created_at: "2024-01-01T00:00:00Z",
    });
    const msg2 = makeMessage(conversationId, {
      role: "assistant",
      content: "Second",
      created_at: "2024-01-01T00:00:01Z",
    });
    const msg3 = makeMessage(conversationId, {
      content: "Third",
      created_at: "2024-01-01T00:00:02Z",
    });

    db.createMessage(msg1);
    db.createMessage(msg2);
    db.createMessage(msg3);

    const messages = db.getMessages(conversationId);
    expect(messages).toHaveLength(3);
    expect(messages[0].content).toBe("First");
    expect(messages[1].content).toBe("Second");
    expect(messages[2].content).toBe("Third");
  });

  it("should support pagination", () => {
    for (let i = 0; i < 10; i++) {
      db.createMessage(
        makeMessage(conversationId, {
          content: `Message ${i}`,
          created_at: new Date(2024, 0, 1, 0, 0, i).toISOString(),
        })
      );
    }

    const first5 = db.getMessages(conversationId, 5, 0);
    expect(first5).toHaveLength(5);
    expect(first5[0].content).toBe("Message 0");

    const next5 = db.getMessages(conversationId, 5, 5);
    expect(next5).toHaveLength(5);
    expect(next5[0].content).toBe("Message 5");
  });

  it("should update message content and status", () => {
    const msg = makeMessage(conversationId, { status: "streaming" });
    db.createMessage(msg);

    db.updateMessage(msg.id, {
      content: "Updated content",
      status: "complete",
    });

    const updated = db.getMessage(msg.id);
    expect(updated!.content).toBe("Updated content");
    expect(updated!.status).toBe("complete");
  });

  it("should cascade delete messages when conversation is deleted", () => {
    const msg = makeMessage(conversationId);
    db.createMessage(msg);

    db.deleteConversation(conversationId);
    expect(db.getMessage(msg.id)).toBeUndefined();
  });

  it("should store and retrieve tool_use data", () => {
    const toolData = JSON.stringify([{ name: "Read", input: { file_path: "/tmp/test.txt" } }]);
    const msg = makeMessage(conversationId, {
      role: "assistant",
      tool_use: toolData,
    });
    db.createMessage(msg);

    const retrieved = db.getMessage(msg.id);
    expect(retrieved!.tool_use).toBe(toolData);

    const parsed = JSON.parse(retrieved!.tool_use!);
    expect(parsed[0].name).toBe("Read");
  });
});
