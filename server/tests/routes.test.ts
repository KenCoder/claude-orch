import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import express from "express";
import request from "supertest";
import { DB } from "../src/db.js";
import { createProjectRoutes } from "../src/routes/projects.js";
import { createConversationRoutes } from "../src/routes/conversations.js";
import { v4 as uuid } from "uuid";
import fs from "fs";
import path from "path";
import type { Project } from "../src/types.js";

const TEST_DB_PATH = path.join(import.meta.dirname, "test-routes.db");

// Mock ClaudeManager
const mockClaudeManager = {
  launchConversation: vi.fn().mockResolvedValue(undefined),
  sendMessage: vi.fn().mockResolvedValue({
    id: "msg-1",
    conversation_id: "conv-1",
    role: "user",
    content: "test",
    status: "complete",
    created_at: new Date().toISOString(),
  }),
  stopConversation: vi.fn(),
  isRunning: vi.fn().mockReturnValue(false),
  runSetupScript: vi.fn().mockResolvedValue("Setup complete"),
  getRunningCount: vi.fn().mockReturnValue(0),
};

let db: DB;
let app: express.Express;

beforeEach(() => {
  db = new DB(TEST_DB_PATH);
  app = express();
  app.use(express.json());
  app.use("/api/projects", createProjectRoutes(db));
  app.use(
    "/api/conversations",
    createConversationRoutes(db, mockClaudeManager as any)
  );
  vi.clearAllMocks();
});

afterEach(() => {
  db.close();
  try {
    fs.unlinkSync(TEST_DB_PATH);
    fs.unlinkSync(TEST_DB_PATH + "-wal");
    fs.unlinkSync(TEST_DB_PATH + "-shm");
  } catch {
    // Ignore
  }
});

describe("Project Routes", () => {
  it("GET /api/projects should return empty list initially", async () => {
    const res = await request(app).get("/api/projects");
    expect(res.status).toBe(200);
    expect(res.body.projects).toEqual([]);
  });

  it("POST /api/projects should create a project", async () => {
    const res = await request(app).post("/api/projects").send({
      name: "Test Project",
      description: "A test project",
      setup_file: "/tmp/setup.py",
      work_dir: "/tmp/test",
    });
    expect(res.status).toBe(201);
    expect(res.body.project.name).toBe("Test Project");
    expect(res.body.project.id).toBeDefined();
  });

  it("POST /api/projects should require name", async () => {
    const res = await request(app).post("/api/projects").send({
      setup_file: "/tmp/setup.py",
      work_dir: "/tmp/test",
    });
    expect(res.status).toBe(400);
  });

  it("GET /api/projects/:id should return a project", async () => {
    const createRes = await request(app).post("/api/projects").send({
      name: "Test",
      setup_file: "/tmp/setup.py",
      work_dir: "/tmp/test",
    });
    const id = createRes.body.project.id;

    const res = await request(app).get(`/api/projects/${id}`);
    expect(res.status).toBe(200);
    expect(res.body.project.name).toBe("Test");
  });

  it("GET /api/projects/:id should return 404 for missing project", async () => {
    const res = await request(app).get("/api/projects/non-existent");
    expect(res.status).toBe(404);
  });

  it("PUT /api/projects/:id should update a project", async () => {
    const createRes = await request(app).post("/api/projects").send({
      name: "Original",
      setup_file: "/tmp/setup.py",
      work_dir: "/tmp/test",
    });
    const id = createRes.body.project.id;

    const res = await request(app)
      .put(`/api/projects/${id}`)
      .send({ name: "Updated" });
    expect(res.status).toBe(200);
    expect(res.body.project.name).toBe("Updated");
  });

  it("DELETE /api/projects/:id should delete a project", async () => {
    const createRes = await request(app).post("/api/projects").send({
      name: "To Delete",
      setup_file: "/tmp/setup.py",
      work_dir: "/tmp/test",
    });
    const id = createRes.body.project.id;

    const res = await request(app).delete(`/api/projects/${id}`);
    expect(res.status).toBe(200);

    const getRes = await request(app).get(`/api/projects/${id}`);
    expect(getRes.status).toBe(404);
  });
});

describe("Conversation Routes", () => {
  let projectId: string;

  beforeEach(async () => {
    const res = await request(app).post("/api/projects").send({
      name: "Test Project",
      setup_file: "/tmp/nonexistent-setup.py",
      work_dir: "/tmp/claude-orch-test-" + Date.now(),
    });
    projectId = res.body.project.id;
  });

  it("GET /api/conversations should return empty list initially", async () => {
    const res = await request(app).get("/api/conversations");
    expect(res.status).toBe(200);
    expect(res.body.conversations).toEqual([]);
  });

  it("POST /api/conversations should create a conversation", async () => {
    const res = await request(app).post("/api/conversations").send({
      project_id: projectId,
      name: "Test Conversation",
    });
    expect(res.status).toBe(201);
    expect(res.body.conversation.name).toBe("Test Conversation");
    expect(res.body.conversation.project_id).toBe(projectId);
    expect(res.body.conversation.status).toBe("starting");
  });

  it("POST /api/conversations should require project_id", async () => {
    const res = await request(app).post("/api/conversations").send({});
    expect(res.status).toBe(400);
  });

  it("POST /api/conversations should fail for non-existent project", async () => {
    const res = await request(app).post("/api/conversations").send({
      project_id: "non-existent",
    });
    expect(res.status).toBe(404);
  });

  it("GET /api/conversations/:id should return conversation with messages", async () => {
    const createRes = await request(app).post("/api/conversations").send({
      project_id: projectId,
    });
    const id = createRes.body.conversation.id;

    const res = await request(app).get(`/api/conversations/${id}`);
    expect(res.status).toBe(200);
    expect(res.body.conversation).toBeDefined();
    expect(res.body.messages).toBeDefined();
    expect(Array.isArray(res.body.messages)).toBe(true);
  });

  it("GET /api/conversations?project_id should filter by project", async () => {
    await request(app).post("/api/conversations").send({
      project_id: projectId,
    });

    const res = await request(app).get(
      `/api/conversations?project_id=${projectId}`
    );
    expect(res.status).toBe(200);
    expect(res.body.conversations).toHaveLength(1);
  });

  it("POST /api/conversations/:id/messages should send a message", async () => {
    const createRes = await request(app).post("/api/conversations").send({
      project_id: projectId,
    });
    const id = createRes.body.conversation.id;

    const res = await request(app)
      .post(`/api/conversations/${id}/messages`)
      .send({ content: "Hello!" });
    expect(res.status).toBe(201);
    expect(mockClaudeManager.sendMessage).toHaveBeenCalledWith(id, "Hello!");
  });

  it("POST /api/conversations/:id/messages should require content", async () => {
    const createRes = await request(app).post("/api/conversations").send({
      project_id: projectId,
    });
    const id = createRes.body.conversation.id;

    const res = await request(app)
      .post(`/api/conversations/${id}/messages`)
      .send({});
    expect(res.status).toBe(400);
  });

  it("POST /api/conversations/:id/stop should stop a conversation", async () => {
    const createRes = await request(app).post("/api/conversations").send({
      project_id: projectId,
    });
    const id = createRes.body.conversation.id;

    const res = await request(app).post(`/api/conversations/${id}/stop`);
    expect(res.status).toBe(200);
    expect(mockClaudeManager.stopConversation).toHaveBeenCalledWith(id);
  });

  it("DELETE /api/conversations/:id should delete a conversation", async () => {
    const createRes = await request(app).post("/api/conversations").send({
      project_id: projectId,
    });
    const id = createRes.body.conversation.id;

    const res = await request(app).delete(`/api/conversations/${id}`);
    expect(res.status).toBe(200);
    expect(mockClaudeManager.stopConversation).toHaveBeenCalledWith(id);

    const getRes = await request(app).get(`/api/conversations/${id}`);
    expect(getRes.status).toBe(404);
  });
});
