import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  FolderKanban,
  Milestone as MilestoneIcon,
  Pencil,
  Plus,
  Receipt,
  Search,
  Trash2,
} from 'lucide-react';
import { apiFetch, formatCurrency, formatDate } from '../lib/api.ts';
import type { Client, Milestone, NavTab, Project, Task, Team, User } from '../types.ts';
import { EmptyState, Modal, ProgressBar, SkeletonTable, StatusTag } from './ui/Primitives.tsx';

interface ProjectsViewProps {
  user: User;
  currency: string;
  selectedId?: number | null;
  onClearSelected?: () => void;
  onNavigate: (tab: NavTab, contextId?: number) => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

export function ProjectsView({
  user,
  currency,
  selectedId,
  onClearSelected,
  onNavigate,
  onNotify,
}: ProjectsViewProps) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [staff, setStaff] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [detail, setDetail] = useState<{
    project: Project;
    milestones: Milestone[];
    tasks: Task[];
    invoices: any[];
  } | null>(null);

  // Project Modal
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [projForm, setProjForm] = useState({
    code: '',
    name: '',
    description: '',
    client_id: 0,
    manager_id: 0,
    team_id: 0,
    status: 'planning' as Project['status'],
    priority: 'medium' as Project['priority'],
    budget: 25000,
    billing_type: 'fixed' as Project['billing_type'],
    start_date: new Date().toISOString().slice(0, 10),
    due_date: new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10),
  });

  // Milestone Modal
  const [msModalOpen, setMsModalOpen] = useState(false);
  const [editingMs, setEditingMs] = useState<Milestone | null>(null);
  const [msForm, setMsForm] = useState({
    title: '',
    description: '',
    due_date: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    status: 'pending' as Milestone['status'],
    billing_amount: 10000,
    sort_order: 1,
  });

  const canManage = user.role === 'admin' || user.role === 'manager';

  async function loadProjects() {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (statusFilter) qs.set('status', statusFilter);
      const data = await apiFetch<Project[]>(`/api/projects?${qs.toString()}`);
      setProjects(data);

      if (canManage) {
        const [cl, tm, dir] = await Promise.all([
          apiFetch<Client[]>('/api/clients'),
          apiFetch<Team[]>('/api/teams'),
          apiFetch<User[]>('/api/users/directory'),
        ]);
        setClients(cl);
        setTeams(tm);
        setStaff(dir.filter((u) => u.role !== 'client'));
      }
    } catch (err: any) {
      onNotify(err.message || 'Failed to load projects.', 'error');
    } finally {
      setLoading(false);
    }
  }

  async function loadProjectDetail(id: number) {
    try {
      const data = await apiFetch<{
        project: Project;
        milestones: Milestone[];
        tasks: Task[];
        invoices: any[];
      }>(`/api/projects/${id}`);
      setDetail(data);
    } catch (err: any) {
      onNotify(err.message || 'Failed to load project workspace.', 'error');
    }
  }

  useEffect(() => {
    loadProjects();
  }, [search, statusFilter]);

  useEffect(() => {
    if (selectedId) {
      loadProjectDetail(selectedId);
    }
  }, [selectedId]);

  function openCreateProject() {
    setEditingProject(null);
    setProjForm({
      code: '',
      name: '',
      description: '',
      client_id: clients[0]?.id || 0,
      manager_id: user.id,
      team_id: teams[0]?.id || 0,
      status: 'active',
      priority: 'medium',
      budget: 35000,
      billing_type: 'fixed',
      start_date: new Date().toISOString().slice(0, 10),
      due_date: new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10),
    });
    setProjectModalOpen(true);
  }

  function openEditProject(p: Project) {
    setEditingProject(p);
    setProjForm({
      code: p.code,
      name: p.name,
      description: p.description,
      client_id: p.client_id,
      manager_id: p.manager_id || 0,
      team_id: p.team_id || 0,
      status: p.status,
      priority: p.priority,
      budget: p.budget,
      billing_type: p.billing_type,
      start_date: p.start_date,
      due_date: p.due_date,
    });
    setProjectModalOpen(true);
  }

  async function saveProject(e: React.FormEvent) {
    e.preventDefault();
    try {
      const payload = {
        ...projForm,
        code: projForm.code.trim() || undefined,
        client_id: Number(projForm.client_id),
        manager_id: projForm.manager_id ? Number(projForm.manager_id) : null,
        team_id: projForm.team_id ? Number(projForm.team_id) : null,
        budget: Number(projForm.budget),
      };
      if (editingProject) {
        await apiFetch(`/api/projects/${editingProject.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        onNotify('Project updated.');
        if (detail?.project.id === editingProject.id) {
          loadProjectDetail(editingProject.id);
        }
      } else {
        await apiFetch('/api/projects', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        onNotify('Project created.');
      }
      setProjectModalOpen(false);
      loadProjects();
    } catch (err: any) {
      onNotify(err.message || 'Failed to save project.', 'error');
    }
  }

  function openCreateMilestone() {
    if (!detail) return;
    setEditingMs(null);
    setMsForm({
      title: '',
      description: '',
      due_date: new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10),
      status: 'pending',
      billing_amount: 10000,
      sort_order: detail.milestones.length + 1,
    });
    setMsModalOpen(true);
  }

  function openEditMilestone(m: Milestone) {
    setEditingMs(m);
    setMsForm({
      title: m.title,
      description: m.description,
      due_date: m.due_date,
      status: m.status,
      billing_amount: m.billing_amount,
      sort_order: m.sort_order,
    });
    setMsModalOpen(true);
  }

  async function saveMilestone(e: React.FormEvent) {
    e.preventDefault();
    if (!detail) return;
    try {
      const payload = {
        project_id: detail.project.id,
        title: msForm.title,
        description: msForm.description,
        due_date: msForm.due_date,
        status: msForm.status,
        billing_amount: Number(msForm.billing_amount),
        sort_order: Number(msForm.sort_order),
      };
      if (editingMs) {
        await apiFetch(`/api/milestones/${editingMs.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        onNotify('Milestone updated.');
      } else {
        await apiFetch('/api/milestones', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        onNotify('Milestone added.');
      }
      setMsModalOpen(false);
      loadProjectDetail(detail.project.id);
      loadProjects();
    } catch (err: any) {
      onNotify(err.message || 'Failed to save milestone.', 'error');
    }
  }

  async function toggleMilestoneStatus(m: Milestone) {
    const nextStatus = m.status === 'completed' ? 'in_progress' : 'completed';
    try {
      await apiFetch(`/api/milestones/${m.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          project_id: m.project_id,
          title: m.title,
          description: m.description || '',
          due_date: m.due_date,
          status: nextStatus,
          billing_amount: Number(m.billing_amount),
          sort_order: m.sort_order,
        }),
      });
      onNotify(`Milestone marked ${nextStatus.replace('_', ' ')}.`);
      loadProjectDetail(m.project_id);
      loadProjects();
    } catch (err: any) {
      onNotify(err.message || 'Failed to update milestone.', 'error');
    }
  }

  async function billMilestone(m: Milestone) {
    try {
      const inv = await apiFetch<any>(`/api/milestones/${m.id}/invoice`, {
        method: 'POST',
      });
      onNotify(`Generated invoice ${inv.invoice_number} for ${m.title}.`);
      loadProjectDetail(m.project_id);
    } catch (err: any) {
      onNotify(err.message || 'Failed to generate invoice.', 'error');
    }
  }

  async function deleteMilestone(m: Milestone) {
    try {
      await apiFetch(`/api/milestones/${m.id}`, { method: 'DELETE' });
      onNotify('Milestone removed.');
      loadProjectDetail(m.project_id);
      loadProjects();
    } catch (err: any) {
      onNotify(err.message || 'Failed to delete milestone.', 'error');
    }
  }

  // PROJECT DETAIL WORKSPACE VIEW
  if (detail) {
    const { project, milestones, tasks, invoices } = detail;
    const completedMs = milestones.filter((m) => m.status === 'completed').length;
    const completedTasks = tasks.filter((t) => t.status === 'done').length;
    const taskPct = tasks.length > 0 ? Math.round((completedTasks / tasks.length) * 100) : 0;

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setDetail(null);
                onClearSelected?.();
              }}
              className="p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
              aria-label="Back to projects"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
                  {project.name}
                </h2>
                <StatusTag value={project.status} />
                <StatusTag value={project.priority} />
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                {project.code} · {project.client_name} · Due {formatDate(project.due_date)}
              </p>
            </div>
          </div>

          {canManage && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => openEditProject(project)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium inline-flex items-center gap-1.5"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit Project</span>
              </button>
              <button
                type="button"
                onClick={openCreateMilestone}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Milestone</span>
              </button>
            </div>
          )}
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="text-xs text-slate-500 dark:text-slate-400">Contract Budget</div>
            <div className="mt-1.5 text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {formatCurrency(project.budget, currency)}
            </div>
            <div className="text-xs text-slate-500 capitalize mt-0.5">{project.billing_type} billing</div>
          </div>
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="text-xs text-slate-500 dark:text-slate-400">Milestones Completed</div>
            <div className="mt-1.5 text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {completedMs} / {milestones.length}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              {formatCurrency(
                milestones.reduce((s, m) => s + Number(m.billing_amount || 0), 0),
                currency
              )}{' '}
              scheduled
            </div>
          </div>
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="text-xs text-slate-500 dark:text-slate-400">Task Progress</div>
            <div className="mt-1.5 text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {taskPct}% ({completedTasks}/{tasks.length})
            </div>
            <div className="mt-2">
              <ProgressBar value={taskPct} tone={taskPct === 100 ? 'emerald' : 'blue'} />
            </div>
          </div>
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="text-xs text-slate-500 dark:text-slate-400">Delivery Team</div>
            <div className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              {project.team_name || 'Unassigned'}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              Lead: {project.manager_name || 'Unassigned'}
            </div>
          </div>
        </div>

        {project.description && (
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {project.description}
          </div>
        )}

        {/* Milestones Section */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Project Milestones &amp; Billing Triggers
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Mark milestones complete and generate client invoices directly
              </p>
            </div>
          </div>

          {milestones.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No milestones defined for this project yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {milestones.map((m) => (
                <div
                  key={m.id}
                  className="px-5 py-4 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    {canManage ? (
                      <button
                        type="button"
                        onClick={() => toggleMilestoneStatus(m)}
                        aria-label={`Toggle milestone ${m.title}`}
                        className={`mt-0.5 p-1 rounded-md transition-colors ${
                          m.status === 'completed'
                            ? 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/50'
                            : 'text-slate-400 hover:text-slate-700 bg-slate-100 dark:bg-slate-800'
                        }`}
                      >
                        <CheckCircle2 className="w-4 h-4" />
                      </button>
                    ) : (
                      <MilestoneIcon className="w-4 h-4 mt-1 text-slate-400 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                          {m.title}
                        </span>
                        <StatusTag value={m.status} />
                      </div>
                      {m.description && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {m.description}
                        </p>
                      )}
                      <div className="text-xs font-mono tabular-nums text-slate-500 mt-1">
                        Due {formatDate(m.due_date)} · Value {formatCurrency(m.billing_amount, currency)}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {m.invoice_id ? (
                      <button
                        type="button"
                        onClick={() => onNavigate('invoices', m.invoice_id!)}
                        className="px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1.5"
                      >
                        <Receipt className="w-3.5 h-3.5" />
                        <span>{m.invoice_number}</span>
                      </button>
                    ) : (
                      canManage &&
                      m.billing_amount > 0 && (
                        <button
                          type="button"
                          onClick={() => billMilestone(m)}
                          className="px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                        >
                          <Receipt className="w-3.5 h-3.5" />
                          <span>Generate Invoice</span>
                        </button>
                      )
                    )}

                    {canManage && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditMilestone(m)}
                          aria-label={`Edit ${m.title}`}
                          className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteMilestone(m)}
                          aria-label={`Delete ${m.title}`}
                          className="p-1.5 rounded-md text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Linked Tasks & Invoices */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Tasks ({tasks.length})
              </h3>
              {user.role !== 'client' && (
                <button
                  type="button"
                  onClick={() => onNavigate('tasks')}
                  className="text-xs font-medium text-blue-600 hover:underline"
                >
                  Open Task Board
                </button>
              )}
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {tasks.length === 0 ? (
                <div className="p-6 text-xs text-slate-500">No tasks assigned yet.</div>
              ) : (
                tasks.map((t) => (
                  <div key={t.id} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                        {t.title}
                      </div>
                      <div className="text-slate-500 mt-0.5">
                        {t.assignee_name || 'Unassigned'} · Due {formatDate(t.due_date)}
                      </div>
                    </div>
                    <StatusTag value={t.status} />
                  </div>
                ))
              )}
            </div>
          </div>

          {user.role !== 'member' && (
            <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Project Invoices ({invoices.length})
                </h3>
              </div>
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {invoices.length === 0 ? (
                  <div className="p-6 text-xs text-slate-500">No invoices issued yet.</div>
                ) : (
                  invoices.map((inv) => (
                    <div
                      key={inv.id}
                      onClick={() => onNavigate('invoices', inv.id)}
                      className="px-5 py-3 flex items-center justify-between gap-3 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                    >
                      <div>
                        <div className="font-mono font-medium text-slate-900 dark:text-slate-100">
                          {inv.invoice_number}
                        </div>
                        <div className="text-slate-500">Issued {formatDate(inv.issue_date)}</div>
                      </div>
                      <div className="text-right">
                        <div className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                          {formatCurrency(inv.total_amount, currency)}
                        </div>
                        <div className="mt-1">
                          <StatusTag value={inv.status} />
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Milestone Modal */}
        <Modal
          open={msModalOpen}
          onClose={() => setMsModalOpen(false)}
          title={editingMs ? 'Edit Milestone' : 'Add Project Milestone'}
          subtitle="Milestones track delivery checkpoints and can generate invoices directly."
        >
          <form onSubmit={saveMilestone} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Milestone Title
              </label>
              <input
                type="text"
                required
                value={msForm.title}
                onChange={(e) => setMsForm({ ...msForm, title: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Deliverable Scope
              </label>
              <textarea
                rows={2}
                value={msForm.description}
                onChange={(e) => setMsForm({ ...msForm, description: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Due Date
                </label>
                <input
                  type="date"
                  required
                  value={msForm.due_date}
                  onChange={(e) => setMsForm({ ...msForm, due_date: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Billing Amount
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={msForm.billing_amount}
                  onChange={(e) => setMsForm({ ...msForm, billing_amount: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Status
                </label>
                <select
                  value={msForm.status}
                  onChange={(e) => setMsForm({ ...msForm, status: e.target.value as any })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="pending">Pending</option>
                  <option value="in_progress">In Progress</option>
                  <option value="completed">Completed</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setMsModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium"
              >
                {editingMs ? 'Save Milestone' : 'Add Milestone'}
              </button>
            </div>
          </form>
        </Modal>
      </div>
    );
  }

  // PORTFOLIO LIST VIEW
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
            Projects &amp; Milestones
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Track contract budgets, milestone completion, hours logged, and client deliverables
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={openCreateProject}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Project</span>
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search project name, code, or client..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 overflow-x-auto">
          {[
            { id: '', label: 'All' },
            { id: 'active', label: 'Active' },
            { id: 'planning', label: 'Planning' },
            { id: 'on_hold', label: 'On Hold' },
            { id: 'completed', label: 'Completed' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === tab.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <SkeletonTable rows={5} />
      ) : projects.length === 0 ? (
        <EmptyState
          icon={<FolderKanban className="w-5 h-5" />}
          title="No projects found"
          description="Create a project and assign a client, delivery team, and milestones."
          action={
            canManage ? (
              <button
                type="button"
                onClick={openCreateProject}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium"
              >
                Create Project
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-5 py-3 font-medium">Project</th>
                  <th className="px-4 py-3 font-medium">Client &amp; Team</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Milestones</th>
                  <th className="px-4 py-3 font-medium">Completion</th>
                  <th className="px-4 py-3 font-medium text-right">Due Date</th>
                  <th className="px-5 py-3 font-medium text-right">Budget</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {projects.map((p) => {
                  const pct =
                    (p.total_tasks || 0) > 0
                      ? Math.round(((p.completed_tasks || 0) / (p.total_tasks || 1)) * 100)
                      : 0;
                  return (
                    <tr
                      key={p.id}
                      onClick={() => loadProjectDetail(p.id)}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                    >
                      <td className="px-5 py-3.5">
                        <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                          {p.name}
                        </div>
                        <div className="text-slate-500 font-mono">
                          {p.code} · {p.billing_type}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-medium text-slate-800 dark:text-slate-200">
                          {p.client_name}
                        </div>
                        <div className="text-slate-500">{p.team_name || 'No team'}</div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-1.5">
                          <StatusTag value={p.status} />
                          <StatusTag value={p.priority} />
                        </div>
                      </td>
                      <td className="px-4 py-3.5 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {p.completed_milestones ?? 0}/{p.total_milestones ?? 0}
                      </td>
                      <td className="px-4 py-3.5 w-36">
                        <div className="flex items-center gap-2">
                          <ProgressBar value={pct} tone={pct === 100 ? 'emerald' : 'blue'} />
                          <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                            {pct}%
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {formatDate(p.due_date)}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                        {formatCurrency(p.budget, currency)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create/Edit Project Modal */}
      <Modal
        open={projectModalOpen}
        onClose={() => setProjectModalOpen(false)}
        title={editingProject ? `Edit ${editingProject.code}` : 'Create New Project'}
        subtitle="Connect client, delivery team, budget, and schedule."
      >
        <form onSubmit={saveProject} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Project Code (Optional)
              </label>
              <input
                type="text"
                placeholder="Auto-generated"
                value={projForm.code}
                onChange={(e) => setProjForm({ ...projForm, code: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Project Name
              </label>
              <input
                type="text"
                required
                value={projForm.name}
                onChange={(e) => setProjForm({ ...projForm, name: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Scope &amp; Objectives
            </label>
            <textarea
              rows={2}
              value={projForm.description}
              onChange={(e) => setProjForm({ ...projForm, description: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Client
              </label>
              <select
                required
                value={projForm.client_id}
                onChange={(e) => setProjForm({ ...projForm, client_id: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.company_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Project Manager
              </label>
              <select
                value={projForm.manager_id}
                onChange={(e) => setProjForm({ ...projForm, manager_id: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value={0}>Unassigned</option>
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Delivery Team
              </label>
              <select
                value={projForm.team_id}
                onChange={(e) => setProjForm({ ...projForm, team_id: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value={0}>Unassigned</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Status
              </label>
              <select
                value={projForm.status}
                onChange={(e) => setProjForm({ ...projForm, status: e.target.value as any })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="planning">Planning</option>
                <option value="active">Active</option>
                <option value="on_hold">On Hold</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Priority
              </label>
              <select
                value={projForm.priority}
                onChange={(e) => setProjForm({ ...projForm, priority: e.target.value as any })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Billing Type
              </label>
              <select
                value={projForm.billing_type}
                onChange={(e) => setProjForm({ ...projForm, billing_type: e.target.value as any })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="fixed">Fixed Fee</option>
                <option value="hourly">Hourly</option>
                <option value="retainer">Retainer</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Budget
              </label>
              <input
                type="number"
                min={0}
                step="100"
                value={projForm.budget}
                onChange={(e) => setProjForm({ ...projForm, budget: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Start Date
              </label>
              <input
                type="date"
                required
                value={projForm.start_date}
                onChange={(e) => setProjForm({ ...projForm, start_date: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Target Due Date
              </label>
              <input
                type="date"
                required
                value={projForm.due_date}
                onChange={(e) => setProjForm({ ...projForm, due_date: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setProjectModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium"
            >
              {editingProject ? 'Save Project' : 'Create Project'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
