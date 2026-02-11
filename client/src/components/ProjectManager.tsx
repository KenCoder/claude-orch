import { useEffect, useState } from "react";
import { useStore } from "@/store";
import * as api from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  FolderOpen,
  Plus,
  Trash2,
  Edit3,
  FileCode,
  Loader2,
} from "lucide-react";
import type { Project } from "@/types";

export function ProjectManager() {
  const projects = useStore((s) => s.projects);
  const setProjects = useStore((s) => s.setProjects);
  const addProject = useStore((s) => s.addProject);
  const removeProject = useStore((s) => s.removeProject);
  const updateProjectInStore = useStore((s) => s.updateProjectInStore);

  const [showDialog, setShowDialog] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [form, setForm] = useState({
    name: "",
    description: "",
    setup_file: "",
    work_dir: "",
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.listProjects().then(setProjects).catch(console.error);
  }, [setProjects]);

  const openNew = () => {
    setEditingProject(null);
    setForm({ name: "", description: "", setup_file: "", work_dir: "" });
    setShowDialog(true);
  };

  const openEdit = (project: Project) => {
    setEditingProject(project);
    setForm({
      name: project.name,
      description: project.description,
      setup_file: project.setup_file,
      work_dir: project.work_dir,
    });
    setShowDialog(true);
  };

  const handleSave = async () => {
    if (!form.name || !form.setup_file || !form.work_dir) return;
    setSaving(true);
    try {
      if (editingProject) {
        const updated = await api.updateProject(editingProject.id, form);
        updateProjectInStore(updated);
      } else {
        const project = await api.createProject(form);
        addProject(project);
      }
      setShowDialog(false);
    } catch (err) {
      console.error("Failed to save project:", err);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.deleteProject(id);
      removeProject(id);
    } catch (err) {
      console.error("Failed to delete project:", err);
    }
  };

  return (
    <div className="flex flex-col h-full">
      <div className="p-3 border-b flex items-center justify-between">
        <h2 className="font-semibold text-sm">Projects</h2>
        <Button size="sm" variant="outline" onClick={openNew}>
          <Plus className="h-3 w-3" />
          New
        </Button>
      </div>

      <ScrollArea className="flex-1">
        <div className="p-2 space-y-1">
          {projects.length === 0 && (
            <div className="text-center text-sm text-muted-foreground py-8 px-4">
              No projects yet. Create one to get started.
            </div>
          )}
          {projects.map((project) => (
            <div
              key={project.id}
              className="rounded-lg border p-3 hover:bg-accent/50 transition-colors group"
            >
              <div className="flex items-start justify-between">
                <div className="flex items-start gap-2 min-w-0">
                  <FolderOpen className="h-4 w-4 mt-0.5 text-muted-foreground shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate">
                      {project.name}
                    </div>
                    {project.description && (
                      <p className="text-xs text-muted-foreground mt-0.5 truncate">
                        {project.description}
                      </p>
                    )}
                    <div className="flex items-center gap-1 mt-1.5 text-xs text-muted-foreground">
                      <FileCode className="h-3 w-3" />
                      <span className="truncate font-mono">
                        {project.setup_file}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7"
                    onClick={() => openEdit(project)}
                  >
                    <Edit3 className="h-3 w-3" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 text-destructive"
                    onClick={() => handleDelete(project.id)}
                  >
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </ScrollArea>

      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingProject ? "Edit Project" : "New Project"}
            </DialogTitle>
            <DialogDescription>
              {editingProject
                ? "Update your project configuration."
                : "Define a project with a Python setup file and working directory."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label className="text-sm font-medium mb-1 block">Name</label>
              <Input
                placeholder="My Project"
                value={form.name}
                onChange={(e) =>
                  setForm((f) => ({ ...f, name: e.target.value }))
                }
              />
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">
                Description
              </label>
              <Textarea
                placeholder="What this project does..."
                value={form.description}
                onChange={(e) =>
                  setForm((f) => ({ ...f, description: e.target.value }))
                }
                rows={2}
              />
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">
                Setup File (Python)
              </label>
              <Input
                placeholder="/path/to/setup.py"
                value={form.setup_file}
                onChange={(e) =>
                  setForm((f) => ({ ...f, setup_file: e.target.value }))
                }
                className="font-mono text-xs"
              />
              <p className="text-xs text-muted-foreground mt-1">
                This script runs before each conversation to prepare the
                environment.
              </p>
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">
                Working Directory
              </label>
              <Input
                placeholder="/path/to/project"
                value={form.work_dir}
                onChange={(e) =>
                  setForm((f) => ({ ...f, work_dir: e.target.value }))
                }
                className="font-mono text-xs"
              />
              <p className="text-xs text-muted-foreground mt-1">
                Claude will run in subdirectories of this path.
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDialog(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleSave}
              disabled={!form.name || !form.setup_file || !form.work_dir || saving}
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {editingProject ? "Save" : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
