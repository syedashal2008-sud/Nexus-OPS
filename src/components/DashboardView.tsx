import React, { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  Clock,
  DollarSign,
  FolderKanban,
  Receipt,
  AlertCircle,
} from 'lucide-react';
import { apiFetch, formatCurrency, formatDate } from '../lib/api.ts';
import type { NavTab, User } from '../types.ts';
import { ProgressBar, SkeletonTable, StatusTag } from './ui/Primitives.tsx';
import { InvoiceStatusBreakdown, MonthlyRevenueChart } from './charts/Charts.tsx';

interface DashboardViewProps {
  user: User;
  currency: string;
  onNavigate: (tab: NavTab, contextId?: number) => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

export function DashboardView({
  user,
  currency,
  onNavigate,
  onNotify,
}: DashboardViewProps) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadDashboard() {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<any>('/api/dashboard');
      setData(res);
    } catch (err: any) {
      setError(err.message || 'Failed to load dashboard.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, [user.id, user.role]);

  async function quickUpdateTaskStatus(task: any, nextStatus: string) {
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
          estimated_hours: Number(task.estimated_hours || 0),
          logged_hours: Number(task.logged_hours || 0),
          due_date: task.due_date,
        }),
      });
      onNotify(`Task moved to ${nextStatus.replace('_', ' ')}`);
      loadDashboard();
    } catch (err: any) {
      onNotify(err.message || 'Failed to update task.', 'error');
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-28 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse"
            />
          ))}
        </div>
        <SkeletonTable rows={5} />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-6 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-sm text-red-700 dark:text-red-300">
        {error || 'Unable to load dashboard metrics.'}
      </div>
    );
  }

  // CLIENT PORTAL DASHBOARD
  if (data.role === 'client') {
    const pStats = data.kpis?.projectStats || {};
    const iStats = data.kpis?.invoiceStats || {};

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
              {data.clientInfo?.company_name || 'Client Portal'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Project delivery tracking · Milestone approvals · Billing statements
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('invoices')}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <Receipt className="w-3.5 h-3.5" />
            <span>View Invoices</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <KpiCard
            label="Active Projects"
            value={String(pStats.active_projects || 0)}
            subtext={`${pStats.total_projects || 0} total engagements`}
            icon={<FolderKanban className="w-4 h-4 text-blue-600" />}
          />
          <KpiCard
            label="Total Billed"
            value={formatCurrency(iStats.total_billed, currency)}
            subtext="Approved statements"
            icon={<Receipt className="w-4 h-4 text-slate-600 dark:text-slate-300" />}
          />
          <KpiCard
            label="Total Paid"
            value={formatCurrency(iStats.total_paid, currency)}
            subtext="Cleared remittances"
            icon={<CheckCircle2 className="w-4 h-4 text-emerald-600" />}
          />
          <KpiCard
            label="Outstanding Balance"
            value={formatCurrency(iStats.outstanding_balance, currency)}
            subtext={
              Number(iStats.overdue_count || 0) > 0
                ? `${iStats.overdue_count} overdue statement(s)`
                : 'Accounts in good standing'
            }
            icon={
              <AlertCircle
                className={`w-4 h-4 ${
                  Number(iStats.overdue_count || 0) > 0 ? 'text-red-600' : 'text-amber-600'
                }`}
              />
            }
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Active Engagements
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('projects')}
                className="text-xs font-medium text-blue-600 hover:underline inline-flex items-center gap-1"
              >
                All projects <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {data.projects.map((p: any) => {
                const pct =
                  p.total_milestones > 0
                    ? Math.round((p.completed_milestones / p.total_milestones) * 100)
                    : 0;
                return (
                  <div
                    key={p.id}
                    onClick={() => onNavigate('projects', p.id)}
                    className="px-5 py-4 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {p.name}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                          {p.code} · Due {formatDate(p.due_date)}
                        </div>
                      </div>
                      <StatusTag value={p.status} />
                    </div>
                    <div className="mt-3 flex items-center gap-3">
                      <ProgressBar value={pct} tone={pct === 100 ? 'emerald' : 'blue'} />
                      <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
                        {p.completed_milestones}/{p.total_milestones} milestones
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Recent Invoices
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('invoices')}
                className="text-xs font-medium text-blue-600 hover:underline"
              >
                Billing portal
              </button>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {data.recentInvoices.map((inv: any) => (
                <div
                  key={inv.id}
                  onClick={() => onNavigate('invoices', inv.id)}
                  className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-mono font-medium text-slate-900 dark:text-slate-100">
                      {inv.invoice_number}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      Due {formatDate(inv.due_date)} · {inv.project_name || 'General'}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                      {formatCurrency(inv.total_amount, currency)}
                    </div>
                    <div className="mt-1">
                      <StatusTag value={inv.status} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // TEAM MEMBER PORTAL DASHBOARD
  if (data.role === 'member') {
    const tStats = data.kpis?.taskStats || {};
    const openCount =
      Number(tStats.todo_count || 0) +
      Number(tStats.in_progress_count || 0) +
      Number(tStats.review_count || 0);

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
              My Execution Queue
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {user.title || 'Team Member'} · Assigned tasks, hours, and active project milestones
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('tasks')}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
          >
            Open Task Board
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <KpiCard
            label="Open Tasks"
            value={String(openCount)}
            subtext={`${tStats.in_progress_count || 0} in progress · ${tStats.review_count || 0} in review`}
            icon={<Clock className="w-4 h-4 text-blue-600" />}
          />
          <KpiCard
            label="Completed Tasks"
            value={String(tStats.done_count || 0)}
            subtext={`of ${tStats.total_tasks || 0} assigned`}
            icon={<CheckCircle2 className="w-4 h-4 text-emerald-600" />}
          />
          <KpiCard
            label="Hours Logged"
            value={`${Number(tStats.total_logged_hours || 0).toFixed(1)}h`}
            subtext={`of ${Number(tStats.total_estimated_hours || 0).toFixed(1)}h estimated`}
            icon={<Calendar className="w-4 h-4 text-slate-600 dark:text-slate-300" />}
          />
          <KpiCard
            label="Assigned Projects"
            value={String(data.assignedProjects?.length || 0)}
            subtext="Active team allocations"
            icon={<FolderKanban className="w-4 h-4 text-indigo-600" />}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Assigned Tasks
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('tasks')}
                className="text-xs font-medium text-blue-600 hover:underline"
              >
                Manage all tasks
              </button>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {data.myTasks.map((t: any) => (
                <div
                  key={t.id}
                  className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {t.title}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                      {t.project_code} · Due {formatDate(t.due_date)} · {t.logged_hours}h /{' '}
                      {t.estimated_hours}h
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <StatusTag value={t.priority} />
                    <select
                      aria-label={`Status for ${t.title}`}
                      value={t.status}
                      onChange={(e) => quickUpdateTaskStatus(t, e.target.value)}
                      className="px-2.5 py-1 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    >
                      <option value="todo">To Do</option>
                      <option value="in_progress">In Progress</option>
                      <option value="review">In Review</option>
                      <option value="done">Done</option>
                    </select>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Upcoming Milestones
              </h3>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {data.upcomingMilestones.map((m: any) => (
                <div key={m.id} className="px-5 py-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {m.title}
                    </span>
                    <StatusTag value={m.status} />
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
                    {m.project_code} · Due {formatDate(m.due_date)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ADMIN & MANAGER EXECUTIVE / DELIVERY DASHBOARD
  const fin = data.kpis?.financialKpis || {};
  const proj = data.kpis?.projectKpis || {};
  const tsk = data.kpis?.taskKpis || {};
  const cl = data.kpis?.clientCount || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
            {user.role === 'admin' ? 'Executive Operations Overview' : 'Delivery & Billing Overview'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {cl.active_clients || 0} active clients · {proj.active_projects || 0} active projects ·{' '}
            {Number(tsk.logged_hours || 0).toFixed(1)} hours logged
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
          >
            Financial Reports
          </button>
          <button
            type="button"
            onClick={() => onNavigate('invoices')}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
          >
            Manage Billing
          </button>
        </div>
      </div>

      {/* 4-column KPI strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label="Total Billed"
          value={formatCurrency(fin.total_billed, currency)}
          subtext={`Portfolio budget ${formatCurrency(proj.total_budget, currency)}`}
          icon={<DollarSign className="w-4 h-4 text-blue-600" />}
        />
        <KpiCard
          label="Revenue Collected"
          value={formatCurrency(fin.total_collected, currency)}
          subtext={
            fin.total_billed > 0
              ? `${Math.round((fin.total_collected / fin.total_billed) * 100)}% collection rate`
              : '0% collection rate'
          }
          icon={<CheckCircle2 className="w-4 h-4 text-emerald-600" />}
        />
        <KpiCard
          label="Accounts Receivable"
          value={formatCurrency(fin.outstanding_ar, currency)}
          subtext={
            Number(fin.overdue_invoices || 0) > 0
              ? `${fin.overdue_invoices} overdue (${formatCurrency(fin.overdue_ar, currency)})`
              : 'No overdue balances'
          }
          icon={
            <AlertCircle
              className={`w-4 h-4 ${
                Number(fin.overdue_invoices || 0) > 0 ? 'text-red-600' : 'text-amber-600'
              }`}
            />
          }
        />
        <KpiCard
          label="Task Completion"
          value={`${tsk.done_tasks || 0} / ${tsk.total_tasks || 0}`}
          subtext={`${tsk.active_tasks || 0} tasks actively in progress`}
          icon={<FolderKanban className="w-4 h-4 text-indigo-600" />}
        />
      </div>

      {/* Analytics Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Monthly Revenue &amp; Collections
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Issued invoices compared against settled payments
              </p>
            </div>
          </div>
          <MonthlyRevenueChart data={data.monthlyRevenue || []} currency={currency} />
        </div>

        <div className="lg:col-span-4 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Invoice Status Breakdown
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Distribution across billing lifecycle
          </p>
          <InvoiceStatusBreakdown items={data.invoiceBreakdown || []} currency={currency} />
        </div>
      </div>

      {/* Projects & Recent Invoices Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Active Portfolio Health
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('projects')}
              className="text-xs font-medium text-blue-600 hover:underline inline-flex items-center gap-1"
            >
              All projects <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-5 py-2.5 font-medium">Project</th>
                  <th className="px-3 py-2.5 font-medium">Status</th>
                  <th className="px-3 py-2.5 font-medium">Progress</th>
                  <th className="px-5 py-2.5 font-medium text-right">Budget</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {data.activeProjects.map((p: any) => {
                  const pct =
                    p.total_tasks > 0
                      ? Math.round((p.completed_tasks / p.total_tasks) * 100)
                      : 0;
                  return (
                    <tr
                      key={p.id}
                      onClick={() => onNavigate('projects', p.id)}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                    >
                      <td className="px-5 py-3">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {p.name}
                        </div>
                        <div className="text-slate-500 dark:text-slate-400">
                          {p.client_name} · <span className="font-mono">{p.code}</span>
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <StatusTag value={p.status} />
                      </td>
                      <td className="px-3 py-3 w-36">
                        <div className="flex items-center gap-2">
                          <ProgressBar value={pct} tone={pct === 100 ? 'emerald' : 'blue'} />
                          <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                            {pct}%
                          </span>
                        </div>
                      </td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                        {formatCurrency(p.budget, currency)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Upcoming Billing Milestones
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('invoices')}
              className="text-xs font-medium text-blue-600 hover:underline inline-flex items-center gap-1"
            >
              Invoices <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {data.upcomingMilestones.map((m: any) => (
              <div
                key={m.id}
                onClick={() => onNavigate('projects', m.project_id)}
                className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                    {m.title}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {m.client_name} · Due {formatDate(m.due_date)}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-xs font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                    {formatCurrency(m.billing_amount, currency)}
                  </div>
                  <div className="mt-1">
                    <StatusTag value={m.status} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function KpiCard({
  label,
  value,
  subtext,
  icon,
}: {
  label: string;
  value: string;
  subtext: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</span>
        <div className="w-7 h-7 rounded-md bg-slate-50 dark:bg-slate-800 flex items-center justify-center">
          {icon}
        </div>
      </div>
      <div className="mt-3 text-2xl font-semibold font-mono tabular-nums tracking-tight text-slate-900 dark:text-slate-100">
        {value}
      </div>
      <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">{subtext}</div>
    </div>
  );
}
