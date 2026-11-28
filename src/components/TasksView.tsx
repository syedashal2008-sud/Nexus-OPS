import React, { useEffect, useState } from 'react';
import {
  CheckSquare,
  Clock,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { apiFetch, formatDate } from '../lib/api.ts';
import type { Milestone, Project, Task, User } from '../types.ts';
import { Avatar, EmptyState, Modal, SkeletonTable, StatusTag } from './ui/Primitives.tsx';

interface TasksViewProps {
  user: User;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

export function TasksView({ user, onNotify }: TasksViewProps) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [staff, setStaff] = useState<User[]>([]);
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'table' | 'board'>('table');

  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [assigneeFilter, setAssigneeFilter] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Task | null>(null);
  const [form, setForm] = useState({
    project_id: 0,
    milestone_id: 0,
    assignee_id: user.id,
    title: '',
    description: '',
    status: 'todo' as Task['status'],
    priority: 'medium' as Task['priority'],
    estimated_hours: 8,
    logged_hours: 0,
    due_date: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
  });

  const canManage = user.role === 'admin' || user.role === 'manager';

  async function loadAll() {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (projectFilter) qs.set('projectId', projectFilter);
      if (statusFilter) qs.set('status', statusFilter);
      if (assigneeFilter) qs.set('assigneeId', assigneeFilter);

      const [taskList, projList, dirList] = await Promise.all([
        apiFetch<Task[]>(`/api/tasks?${qs.toString()}`),
        apiFetch<Project[]>('/api/projects'),
        apiFetch<User[]>('/api/users/directory'),
      ]);
      setTasks(taskList);
      setProjects(projList);
      setStaff(dirList.filter((u) => u.role !== 'client'));
    } catch (err: any) {
      onNotify(err.message || 'Failed to load tasks.', 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, [search, projectFilter, statusFilter, assigneeFilter]);

  async function loadProjectMilestones(projectId: number) {
    if (!projectId) {
      setMilestones([]);
      return;
    }
    try {
      const data = await apiFetch<{ milestones: Milestone[] }>(`/api/projects/${projectId}`);
      setMilestones(data.milestones || []);
    } catch {
      setMilestones([]);
    }
  }

  function openCreate() {
    const defaultProjId = projects[0]?.id || 0;
    setEditing(null);
    setForm({
      project_id: defaultProjId,
      milestone_id: 0,
      assignee_id: user.id,
      title: '',
      description: '',
      status: 'todo',
      priority: 'medium',
      estimated_hours: 8,
      logged_hours: 0,
      due_date: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
    });
    if (defaultProjId) loadProjectMilestones(defaultProjId);
    setModalOpen(true);
  }

  function openEdit(t: Task) {
    setEditing(t);
    setForm({
      project_id: t.project_id,
      milestone_id: t.milestone_id || 0,
      assignee_id: t.assignee_id || user.id,
      title: t.title,
      description: t.description,
      status: t.status,
      priority: t.priority,
      estimated_hours: t.estimated_hours,
      logged_hours: t.logged_hours,
      due_date: t.due_date,
    });
    loadProjectMilestones(t.project_id);
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    try {
      const payload = {
        project_id: Number(form.project_id),
        milestone_id: form.milestone_id ? Number(form.milestone_id) : null,
        assignee_id: form.assignee_id ? Number(form.assignee_id) : null,
        title: form.title,
        description: form.description,
        status: form.status,
        priority: form.priority,
        estimated_hours: Number(form.estimated_hours),
        logged_hours: Number(form.logged_hours),
        due_date: form.due_date,
      };
      if (editing) {
        await apiFetch(`/api/tasks/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        onNotify('Task updated.');
      } else {
        await apiFetch('/api/tasks', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        onNotify('Task created.');
      }
      setModalOpen(false);
      loadAll();
    } catch (err: any) {
      onNotify(err.message || 'Failed to save task.', 'error');
    }
  }

  async function quickStatusChange(task: Task, nextStatus: Task['status']) {
    try {
      await apiFetch(`/api/tasks/${task.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          project_id: task.project_id,
          milestone_id: task.milestone_id,
          assignee_id: task.assignee_id,
          title: task.title,
          description: task.description || '',
          status: nextStatus,
          priority: task.priority,
          estimated_hours: Number(task.estimated_hours),
          logged_hours: Number(task.logged_hours),
          due_date: task.due_date,
        }),
      });
      onNotify(`Task moved to ${nextStatus.replace('_', ' ')}.`);
      loadAll();
    } catch (err: any) {
      onNotify(err.message || 'Failed to update task.', 'error');
    }
  }

  async function handleDelete(t: Task) {
    try {
      await apiFetch(`/api/tasks/${t.id}`, { method: 'DELETE' });
      onNotify('Task deleted.');
      loadAll();
    } catch (err: any) {
      onNotify(err.message || 'Failed to delete task.', 'error');
    }
  }

  const columns: Array<{ key: Task['status']; label: string }> = [
    { key: 'todo', label: 'To Do' },
    { key: 'in_progress', label: 'In Progress' },
    { key: 'review', label: 'In Review' },
    { key: 'done', label: 'Done' },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
            Tasks &amp; Time Tracking
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Assign deliverables, update execution status, and log billable engineering hours
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`px-2.5 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                viewMode === 'table'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>List</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('board')}
              className={`px-2.5 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                viewMode === 'board'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Board</span>
            </button>
          </div>

          <button
            type="button"
            onClick={openCreate}
            disabled={projects.length === 0}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Task</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tasks..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
        </div>
        <select
          value={projectFilter}
          onChange={(e) => setProjectFilter(e.target.value)}
          className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
        >
          <option value="">All Projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.code} · {p.name}
            </option>
          ))}
        </select>
        <select
          value={assigneeFilter}
          onChange={(e) => setAssigneeFilter(e.target.value)}
          className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
        >
          <option value="">All Assignees</option>
          {staff.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
        >
          <option value="">All Statuses</option>
          <option value="todo">To Do</option>
          <option value="in_progress">In Progress</option>
          <option value="review">In Review</option>
          <option value="done">Done</option>
        </select>
      </div>

      {loading ? (
        <SkeletonTable rows={6} />
      ) : tasks.length === 0 ? (
        <EmptyState
          icon={<CheckSquare className="w-5 h-5" />}
          title="No tasks match your filters"
          description="Create a task or adjust your project and assignee filters."
        />
      ) : viewMode === 'table' ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-5 py-3 font-medium">Task</th>
                  <th className="px-4 py-3 font-medium">Project &amp; Milestone</th>
                  <th className="px-4 py-3 font-medium">Assignee</th>
                  <th className="px-4 py-3 font-medium">Priority</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right">Hours</th>
                  <th className="px-4 py-3 font-medium text-right">Due Date</th>
                  <th className="px-5 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {tasks.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-5 py-3.5">
                      <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        {t.title}
                      </div>
                      {t.description && (
                        <div className="text-slate-500 dark:text-slate-400 truncate max-w-xs">
                          {t.description}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-mono text-slate-700 dark:text-slate-300">
                        {t.project_code}
                      </div>
                      <div className="text-slate-500 truncate max-w-[180px]">
                        {t.milestone_title || 'General'}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2">
                        <Avatar
                          src={t.assignee_avatar}
                          name={t.assignee_name || 'Unassigned'}
                          size="sm"
                        />
                        <span className="text-slate-800 dark:text-slate-200">
                          {t.assignee_name || 'Unassigned'}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusTag value={t.priority} />
                    </td>
                    <td className="px-4 py-3.5">
                      <select
                        aria-label={`Change status for ${t.title}`}
                        value={t.status}
                        onChange={(e) => quickStatusChange(t, e.target.value as Task['status'])}
                        className="px-2 py-1 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      >
                        <option value="todo">To Do</option>
                        <option value="in_progress">In Progress</option>
                        <option value="review">In Review</option>
                        <option value="done">Done</option>
                      </select>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {t.logged_hours}h / {t.estimated_hours}h
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {formatDate(t.due_date)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(t)}
                          aria-label={`Edit ${t.title}`}
                          className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => handleDelete(t)}
                            aria-label={`Delete ${t.title}`}
                            className="p-1.5 rounded-md text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {columns.map((col) => {
            const colTasks = tasks.filter((t) => t.status === col.key);
            return (
              <div
                key={col.key}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 p-3 flex flex-col gap-3"
              >
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {col.label}
                  </span>
                  <span className="text-xs font-mono tabular-nums text-slate-500">
                    {colTasks.length}
                  </span>
                </div>
                <div className="space-y-2.5">
                  {colTasks.map((t) => (
                    <div
                      key={t.id}
                      onClick={() => openEdit(t)}
                      className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-400 cursor-pointer transition-colors space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-medium text-slate-900 dark:text-slate-100 leading-snug">
                          {t.title}
                        </span>
                        <StatusTag value={t.priority} />
                      </div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {t.project_code} · Due {formatDate(t.due_date)}
                      </div>
                      <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-slate-800">
                        <div className="flex items-center gap-1.5">
                          <Avatar
                            src={t.assignee_avatar}
                            name={t.assignee_name || 'Unassigned'}
                            size="sm"
                          />
                          <span className="text-[11px] text-slate-600 dark:text-slate-300 truncate max-w-[110px]">
                            {t.assignee_name || 'Unassigned'}
                          </span>
                        </div>
                        <span className="text-[11px] font-mono tabular-nums text-slate-500 inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {t.logged_hours}/{t.estimated_hours}h
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Task Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Task' : 'Create Task'}
        subtitle="Update task assignment, status, and logged hours."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Task Title
            </label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Description
            </label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Project
              </label>
              <select
                required
                value={form.project_id}
                onChange={(e) => {
                  const pid = Number(e.target.value);
                  setForm({ ...form, project_id: pid, milestone_id: 0 });
                  loadProjectMilestones(pid);
                }}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} · {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Milestone
              </label>
              <select
                value={form.milestone_id}
                onChange={(e) => setForm({ ...form, milestone_id: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value={0}>General Project Task</option>
                {milestones.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Assignee
              </label>
              <select
                disabled={!canManage}
                value={form.assignee_id}
                onChange={(e) => setForm({ ...form, assignee_id: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
              >
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Status
              </label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as any })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="todo">To Do</option>
                <option value="in_progress">In Progress</option>
                <option value="review">In Review</option>
                <option value="done">Done</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Priority
              </label>
              <select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value as any })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Estimated Hours
              </label>
              <input
                type="number"
                min={0}
                step="0.5"
                value={form.estimated_hours}
                onChange={(e) => setForm({ ...form, estimated_hours: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Logged Hours
              </label>
              <input
                type="number"
                min={0}
                step="0.5"
                value={form.logged_hours}
                onChange={(e) => setForm({ ...form, logged_hours: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Due Date
              </label>
              <input
                type="date"
                required
                value={form.due_date}
                onChange={(e) => setForm({ ...form, due_date: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium"
            >
              {editing ? 'Save Task' : 'Create Task'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
