import { Router } from "express";
import { v4 as uuid } from "uuid";
import type { DB } from "../db.js";
import type { Project, CreateProjectRequest } from "../types.js";

export function createProjectRoutes(db: DB): Router {
  const router = Router();

  // List all projects
  router.get("/", (_req, res) => {
    const projects = db.listProjects();
    res.json({ projects });
  });

  // Create a project
  router.post("/", (req, res) => {
    const body = req.body as CreateProjectRequest;

    if (!body.name || !body.setup_file || !body.work_dir) {
      res.status(400).json({ error: "name, setup_file, and work_dir are required" });
      return;
    }

    const now = new Date().toISOString();
    const project: Project = {
      id: uuid(),
      name: body.name,
      description: body.description || "",
      setup_file: body.setup_file,
      work_dir: body.work_dir,
      created_at: now,
      updated_at: now,
    };

    db.createProject(project);
    res.status(201).json({ project });
  });

  // Get a project
  router.get("/:id", (req, res) => {
    const project = db.getProject(req.params.id);
    if (!project) {
      res.status(404).json({ error: "Project not found" });
      return;
    }
    res.json({ project });
  });

  // Update a project
  router.put("/:id", (req, res) => {
    const project = db.getProject(req.params.id);
    if (!project) {
      res.status(404).json({ error: "Project not found" });
      return;
    }

    const updates = req.body as Partial<Pick<Project, "name" | "description" | "setup_file" | "work_dir">>;
    const updated = db.updateProject(req.params.id, updates);
    res.json({ project: updated });
  });

  // Delete a project
  router.delete("/:id", (req, res) => {
    const deleted = db.deleteProject(req.params.id);
    if (!deleted) {
      res.status(404).json({ error: "Project not found" });
      return;
    }
    res.json({ success: true });
  });

  return router;
}
