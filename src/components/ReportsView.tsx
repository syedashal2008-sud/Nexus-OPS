import React, { useEffect, useState } from 'react';
import { BarChart3, Download, RotateCcw } from 'lucide-react';
import { apiFetch, downloadCsv, formatCurrency } from '../lib/api.ts';
import type { Client, Project } from '../types.ts';
import { MonthlyRevenueChart } from './charts/Charts.tsx';
import { ProgressBar, SkeletonTable, StatusTag } from './ui/Primitives.tsx';

interface ReportsViewProps {
  currency: string;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

export function ReportsView({ currency, onNotify }: ReportsViewProps) {
  const [clients, setClients] = useState<Client[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [report, setReport] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [clientId, setClientId] = useState('');
  const [projectId, setProjectId] = useState('');
  const [status, setStatus] = useState('');

  async function loadFilters() {
    try {
      const [cl, pr] = await Promise.all([
        apiFetch<Client[]>('/api/clients'),
        apiFetch<Project[]>('/api/projects'),
      ]);
      setClients(cl);
      setProjects(pr);
    } catch {
      // Handled by report loader
    }
  }

  async function runReport() {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (startDate) qs.set('startDate', startDate);
      if (endDate) qs.set('endDate', endDate);
      if (clientId) qs.set('clientId', clientId);
      if (projectId) qs.set('projectId', projectId);
      if (status) qs.set('status', status);

      const data = await apiFetch<any>(`/api/reports/summary?${qs.toString()}`);
      setReport(data);
    } catch (err: any) {
      onNotify(err.message || 'Failed to generate SQL report.', 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadFilters();
  }, []);

  useEffect(() => {
    runReport();
  }, [startDate, endDate, clientId, projectId, status]);

  function resetFilters() {
    setStartDate('');
    setEndDate('');
    setClientId('');
    setProjectId('');
    setStatus('');
  }

  function exportClientReportCsv() {
    if (!report?.byClient) return;
    downloadCsv(
      `nexus-financial-report-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Client', 'Industry', 'Invoices', 'Invoiced', 'Collected', 'Outstanding'],
      report.byClient.map((r: any) => [
        r.company_name,
        r.industry,
        r.invoice_count,
        r.invoiced,
        r.collected,
        r.outstanding,
      ])
    );
    onNotify('Exported financial summary CSV.');
  }

  const totals = report?.totals || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
            Financial &amp; Operational Reports
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Dynamic parameterized SQL aggregations across billing, project budgets, and team hours
          </p>
        </div>

        <button
          type="button"
          onClick={exportClientReportCsv}
          disabled={!report}
          className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export CSV</span>
        </button>
      </div>

      {/* Dynamic SQL Parameter Controls */}
      <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
        <div>
          <label className="block text-[11px] font-medium text-slate-500 mb-1">From Date</label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-500 mb-1">To Date</label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-500 mb-1">Client</label>
          <select
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="">All Clients</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.company_name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-500 mb-1">Project</label>
          <select
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="">All Projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} · {p.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-500 mb-1">Invoice Status</label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="">All Non-Void</option>
            <option value="paid">Paid</option>
            <option value="sent">Sent</option>
            <option value="partial">Partial</option>
            <option value="overdue">Overdue</option>
            <option value="draft">Draft</option>
          </select>
        </div>
        <button
          type="button"
          onClick={resetFilters}
          className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center justify-center gap-1.5"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset</span>
        </button>
      </div>

      {loading ? (
        <SkeletonTable rows={6} />
      ) : (
        <>
          {/* Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <MetricBox label="Total Invoiced" value={formatCurrency(totals.total_invoiced, currency)} />
            <MetricBox
              label="Total Collected"
              value={formatCurrency(totals.total_collected, currency)}
              accent="emerald"
            />
            <MetricBox
              label="Outstanding AR"
              value={formatCurrency(totals.total_outstanding, currency)}
              accent="amber"
            />
            <MetricBox
              label="Overdue AR"
              value={formatCurrency(totals.total_overdue, currency)}
              accent="red"
            />
            <MetricBox label="Tax Assessed" value={formatCurrency(totals.total_tax, currency)} />
          </div>

          {/* Monthly Trend */}
          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="flex items-center gap-2 mb-4">
              <BarChart3 className="w-4 h-4 text-blue-600" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Revenue vs Collections by Period
              </h3>
            </div>
            <MonthlyRevenueChart data={report?.byMonth || []} currency={currency} />
          </div>

          {/* Client Revenue Table */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Revenue by Client Organization
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-5 py-3 font-medium">Client</th>
                    <th className="px-4 py-3 font-medium text-right">Invoices</th>
                    <th className="px-4 py-3 font-medium text-right">Invoiced</th>
                    <th className="px-4 py-3 font-medium text-right">Collected</th>
                    <th className="px-5 py-3 font-medium text-right">Outstanding</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {(report?.byClient || []).map((row: any) => (
                    <tr key={row.client_id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-5 py-3">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {row.company_name}
                        </div>
                        <div className="text-slate-500">{row.industry}</div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {row.invoice_count}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-medium">
                        {formatCurrency(row.invoiced, currency)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(row.collected, currency)}
                      </td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums font-medium">
                        {formatCurrency(row.outstanding, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Project Budget & Team Utilization */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Project Budget &amp; Hours Health
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Project</th>
                      <th className="px-3 py-2.5 font-medium">Status</th>
                      <th className="px-3 py-2.5 font-medium text-right">Hours</th>
                      <th className="px-4 py-2.5 font-medium text-right">Billed / Budget</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {(report?.projectHealth || []).map((p: any) => (
                      <tr key={p.id}>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900 dark:text-slate-100">
                            {p.name}
                          </div>
                          <div className="text-slate-500 font-mono">{p.code}</div>
                        </td>
                        <td className="px-3 py-3">
                          <StatusTag value={p.status} />
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums">
                          {p.logged_hours}h / {p.estimated_hours}h
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">
                          {formatCurrency(p.billed_amount, currency)} /{' '}
                          <span className="text-slate-500">{formatCurrency(p.budget, currency)}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Team Utilization &amp; Billable Value
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Member</th>
                      <th className="px-3 py-2.5 font-medium">Tasks</th>
                      <th className="px-3 py-2.5 font-medium text-right">Logged</th>
                      <th className="px-4 py-2.5 font-medium text-right">Billable Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {(report?.teamUtilization || []).map((u: any) => {
                      const pct =
                        u.estimated_hours > 0
                          ? Math.min(100, Math.round((u.logged_hours / u.estimated_hours) * 100))
                          : 0;
                      return (
                        <tr key={u.id}>
                          <td className="px-4 py-3">
                            <div className="font-medium text-slate-900 dark:text-slate-100">
                              {u.name}
                            </div>
                            <div className="text-slate-500 capitalize">
                              {u.role} · {formatCurrency(u.hourly_rate, currency)}/hr
                            </div>
                          </td>
                          <td className="px-3 py-3 w-28">
                            <div className="font-mono tabular-nums mb-1">
                              {u.completed_tasks}/{u.assigned_tasks}
                            </div>
                            <ProgressBar value={pct} />
                          </td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums">
                            {u.logged_hours}h
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums font-medium">
                            {formatCurrency(u.billable_value, currency)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function MetricBox({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: 'emerald' | 'amber' | 'red';
}) {
  const valueCls =
    accent === 'emerald'
      ? 'text-emerald-700 dark:text-emerald-400'
      : accent === 'amber'
        ? 'text-amber-700 dark:text-amber-400'
        : accent === 'red'
          ? 'text-red-600 dark:text-red-400'
          : 'text-slate-900 dark:text-slate-100';

  return (
    <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
      <div className="text-xs text-slate-500 dark:text-slate-400">{label}</div>
      <div className={`mt-1.5 text-xl font-semibold font-mono tabular-nums ${valueCls}`}>
        {value}
      </div>
    </div>
  );
}
