import React, { useEffect, useState } from 'react';
import { Building2, Mail, Phone, Plus, Search, Pencil, Trash2, ExternalLink } from 'lucide-react';
import { apiFetch, formatCurrency, formatDate } from '../lib/api.ts';
import type { Client, User } from '../types.ts';
import { EmptyState, Modal, SkeletonTable, StatusTag } from './ui/Primitives.tsx';

interface ClientsViewProps {
  user: User;
  currency: string;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

const emptyForm = {
  company_name: '',
  industry: '',
  contact_name: '',
  contact_email: '',
  contact_phone: '',
  billing_address: '',
  tax_id: '',
  payment_terms: 30,
  status: 'active' as 'active' | 'onboarding' | 'archived',
  notes: '',
};

export function ClientsView({ user, currency, onNotify }: ClientsViewProps) {
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Client | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [detailData, setDetailData] = useState<{
    client: Client;
    projects: any[];
    invoices: any[];
  } | null>(null);

  const canManage = user.role === 'admin' || user.role === 'manager';

  async function loadClients() {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (statusFilter) qs.set('status', statusFilter);
      const data = await apiFetch<Client[]>(`/api/clients?${qs.toString()}`);
      setClients(data);
    } catch (err: any) {
      onNotify(err.message || 'Failed to load clients.', 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadClients();
  }, [search, statusFilter]);

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setModalOpen(true);
  }

  function openEdit(client: Client) {
    setEditing(client);
    setForm({
      company_name: client.company_name,
      industry: client.industry,
      contact_name: client.contact_name,
      contact_email: client.contact_email,
      contact_phone: client.contact_phone,
      billing_address: client.billing_address,
      tax_id: client.tax_id,
      payment_terms: client.payment_terms,
      status: client.status,
      notes: client.notes,
    });
    setModalOpen(true);
  }

  async function openDetail(id: number) {
    if (!canManage) return;
    try {
      const data = await apiFetch<{ client: Client; projects: any[]; invoices: any[] }>(
        `/api/clients/${id}`
      );
      setDetailData(data);
    } catch (err: any) {
      onNotify(err.message || 'Failed to load client details.', 'error');
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await apiFetch(`/api/clients/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify({ ...form, payment_terms: Number(form.payment_terms) }),
        });
        onNotify('Client record updated.');
      } else {
        await apiFetch('/api/clients', {
          method: 'POST',
          body: JSON.stringify({ ...form, payment_terms: Number(form.payment_terms) }),
        });
        onNotify('Client created.');
      }
      setModalOpen(false);
      loadClients();
    } catch (err: any) {
      onNotify(err.message || 'Failed to save client.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(client: Client) {
    try {
      await apiFetch(`/api/clients/${client.id}`, { method: 'DELETE' });
      onNotify(`Removed ${client.company_name}.`);
      setDetailData(null);
      loadClients();
    } catch (err: any) {
      onNotify(err.message || 'Cannot delete client.', 'error');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
            Client Directory
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Organizations, billing terms, primary contacts, and cumulative account revenue
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={openCreate}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Client</span>
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search company, contact, or industry..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
          {[
            { id: '', label: 'All' },
            { id: 'active', label: 'Active' },
            { id: 'onboarding', label: 'Onboarding' },
            { id: 'archived', label: 'Archived' },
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
      ) : clients.length === 0 ? (
        <EmptyState
          icon={<Building2 className="w-5 h-5" />}
          title="No clients match your filters"
          description="Create a client organization to track projects, billing milestones, and invoices."
          action={
            canManage ? (
              <button
                type="button"
                onClick={openCreate}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium"
              >
                Add First Client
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
                  <th className="px-5 py-3 font-medium">Organization</th>
                  <th className="px-4 py-3 font-medium">Primary Contact</th>
                  <th className="px-4 py-3 font-medium">Terms</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right">Projects</th>
                  <th className="px-4 py-3 font-medium text-right">Billed</th>
                  <th className="px-4 py-3 font-medium text-right">Collected</th>
                  {canManage && <th className="px-5 py-3 font-medium text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {clients.map((c) => (
                  <tr
                    key={c.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="px-5 py-3.5">
                      <button
                        type="button"
                        onClick={() => openDetail(c.id)}
                        className="text-left group"
                      >
                        <div className="text-sm font-medium text-slate-900 dark:text-slate-100 group-hover:text-blue-600 inline-flex items-center gap-1">
                          <span>{c.company_name}</span>
                          {canManage && <ExternalLink className="w-3 h-3 opacity-0 group-hover:opacity-100" />}
                        </div>
                        <div className="text-slate-500 dark:text-slate-400">
                          {c.industry || 'General'} · {c.tax_id || 'No Tax ID'}
                        </div>
                      </button>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-medium text-slate-800 dark:text-slate-200">
                        {c.contact_name}
                      </div>
                      <div className="text-slate-500 dark:text-slate-400">{c.contact_email}</div>
                    </td>
                    <td className="px-4 py-3.5 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      Net {c.payment_terms}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusTag value={c.status} />
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {c.project_count ?? 0}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                      {formatCurrency(c.total_billed, currency)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                      {formatCurrency(c.total_paid, currency)}
                    </td>
                    {canManage && (
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(c)}
                            aria-label={`Edit ${c.company_name}`}
                            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          {user.role === 'admin' && (
                            <button
                              type="button"
                              onClick={() => handleDelete(c)}
                              aria-label={`Delete ${c.company_name}`}
                              className="p-1.5 rounded-md text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Client Create/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.company_name}` : 'Create Client Record'}
        subtitle="Billing details and payment terms propagate automatically to generated invoices."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Company Name
              </label>
              <input
                type="text"
                required
                value={form.company_name}
                onChange={(e) => setForm({ ...form, company_name: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Industry
              </label>
              <input
                type="text"
                value={form.industry}
                onChange={(e) => setForm({ ...form, industry: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Contact Name
              </label>
              <input
                type="text"
                required
                value={form.contact_name}
                onChange={(e) => setForm({ ...form, contact_name: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Contact Email
              </label>
              <input
                type="email"
                required
                value={form.contact_email}
                onChange={(e) => setForm({ ...form, contact_email: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Phone
              </label>
              <input
                type="text"
                value={form.contact_phone}
                onChange={(e) => setForm({ ...form, contact_phone: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Tax ID / EIN
              </label>
              <input
                type="text"
                value={form.tax_id}
                onChange={(e) => setForm({ ...form, tax_id: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Payment Terms (Days)
              </label>
              <input
                type="number"
                min={0}
                max={180}
                value={form.payment_terms}
                onChange={(e) => setForm({ ...form, payment_terms: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Billing Address
              </label>
              <input
                type="text"
                value={form.billing_address}
                onChange={(e) => setForm({ ...form, billing_address: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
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
                <option value="active">Active</option>
                <option value="onboarding">Onboarding</option>
                <option value="archived">Archived</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Account Notes
            </label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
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
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-medium"
            >
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Client'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Client Detail Modal */}
      <Modal
        open={Boolean(detailData)}
        onClose={() => setDetailData(null)}
        title={detailData?.client.company_name || ''}
        subtitle={
          detailData
            ? `${detailData.client.industry || 'Enterprise'} · Net ${detailData.client.payment_terms} days`
            : ''
        }
        maxWidth="max-w-2xl"
      >
        {detailData && (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
              <div className="space-y-1.5">
                <div className="font-medium text-slate-500">Primary Contact</div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {detailData.client.contact_name}
                </div>
                <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                  <Mail className="w-3.5 h-3.5" />
                  <span>{detailData.client.contact_email}</span>
                </div>
                {detailData.client.contact_phone && (
                  <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                    <Phone className="w-3.5 h-3.5" />
                    <span>{detailData.client.contact_phone}</span>
                  </div>
                )}
              </div>
              <div className="space-y-1.5">
                <div className="font-medium text-slate-500">Billing Profile</div>
                <div className="text-slate-700 dark:text-slate-300">
                  {detailData.client.billing_address || 'No billing address on file'}
                </div>
                <div className="font-mono text-slate-500">
                  Tax ID: {detailData.client.tax_id || '—'}
                </div>
              </div>
            </div>

            <div>
              <h4 className="font-semibold text-slate-900 dark:text-slate-100 mb-2">
                Projects ({detailData.projects.length})
              </h4>
              {detailData.projects.length === 0 ? (
                <p className="text-slate-500">No projects linked yet.</p>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                  {detailData.projects.map((p) => (
                    <div key={p.id} className="px-4 py-2.5 flex items-center justify-between">
                      <div>
                        <span className="font-medium text-slate-900 dark:text-slate-100">
                          {p.name}
                        </span>
                        <span className="ml-2 font-mono text-slate-500">{p.code}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {formatCurrency(p.budget, currency)}
                        </span>
                        <StatusTag value={p.status} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h4 className="font-semibold text-slate-900 dark:text-slate-100 mb-2">
                Invoices ({detailData.invoices.length})
              </h4>
              {detailData.invoices.length === 0 ? (
                <p className="text-slate-500">No invoices issued yet.</p>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                  {detailData.invoices.map((inv) => (
                    <div key={inv.id} className="px-4 py-2.5 flex items-center justify-between">
                      <div>
                        <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
                          {inv.invoice_number}
                        </span>
                        <span className="ml-2 text-slate-500">
                          Issued {formatDate(inv.issue_date)}
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                          {formatCurrency(inv.total_amount, currency)}
                        </span>
                        <StatusTag value={inv.status} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
