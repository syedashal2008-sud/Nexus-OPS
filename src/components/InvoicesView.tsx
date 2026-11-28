import React, { useEffect, useState } from 'react';
import {
  CreditCard,
  Download,
  Eye,
  Plus,
  Receipt,
  Search,
  Send,
  Trash2,
  Ban,
} from 'lucide-react';
import { apiFetch, formatCurrency, formatDate } from '../lib/api.ts';
import { generateInvoicePdf } from '../lib/pdf.ts';
import type {
  Client,
  Invoice,
  InvoiceItem,
  Milestone,
  Payment,
  Project,
  SystemSettings,
  User,
} from '../types.ts';
import { EmptyState, Modal, SkeletonTable, StatusTag } from './ui/Primitives.tsx';

interface InvoicesViewProps {
  user: User;
  currency: string;
  selectedId?: number | null;
  onClearSelected?: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

interface InvoiceDetailBundle {
  invoice: Invoice;
  items: InvoiceItem[];
  payments: Payment[];
  issuer: Partial<SystemSettings>;
}

export function InvoicesView({
  user,
  currency,
  selectedId,
  onClearSelected,
  onNotify,
}: InvoicesViewProps) {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // Preview Modal
  const [previewBundle, setPreviewBundle] = useState<InvoiceDetailBundle | null>(null);

  // Payment Modal
  const [paymentTarget, setPaymentTarget] = useState<Invoice | null>(null);
  const [payForm, setPayForm] = useState({
    amount: 0,
    payment_date: new Date().toISOString().slice(0, 10),
    method: 'ach' as Payment['method'],
    reference: '',
    notes: '',
  });

  // Create Invoice Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [unbilledMilestones, setUnbilledMilestones] = useState<Milestone[]>([]);
  const [invForm, setInvForm] = useState({
    client_id: 0,
    project_id: 0,
    issue_date: new Date().toISOString().slice(0, 10),
    due_date: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    status: 'sent' as 'draft' | 'sent',
    tax_rate: 8.5,
    discount_amount: 0,
    notes: '',
    items: [{ description: '', quantity: 1, unit_price: 0, milestone_id: null as number | null }],
  });

  const canManage = user.role === 'admin' || user.role === 'manager';

  async function loadInvoices() {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (statusFilter) qs.set('status', statusFilter);

      const invList = await apiFetch<Invoice[]>(`/api/invoices?${qs.toString()}`);
      setInvoices(invList);

      if (canManage) {
        const [cl, pr] = await Promise.all([
          apiFetch<Client[]>('/api/clients'),
          apiFetch<Project[]>('/api/projects'),
        ]);
        setClients(cl);
        setProjects(pr);
      }
    } catch (err: any) {
      onNotify(err.message || 'Failed to load invoices.', 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadInvoices();
  }, [search, statusFilter]);

  useEffect(() => {
    if (selectedId) {
      openPreview(selectedId);
    }
  }, [selectedId]);

  async function openPreview(id: number) {
    try {
      const bundle = await apiFetch<InvoiceDetailBundle>(`/api/invoices/${id}`);
      setPreviewBundle(bundle);
    } catch (err: any) {
      onNotify(err.message || 'Failed to load invoice preview.', 'error');
    }
  }

  async function handleDownloadPdf(id: number) {
    try {
      const bundle = await apiFetch<InvoiceDetailBundle>(`/api/invoices/${id}`);
      await generateInvoicePdf(bundle);
      onNotify(`Downloaded ${bundle.invoice.invoice_number}.pdf`);
    } catch (err: any) {
      onNotify(err.message || 'Failed to export PDF.', 'error');
    }
  }

  async function loadUnbilledForProject(projectId: number) {
    if (!projectId) {
      setUnbilledMilestones([]);
      return;
    }
    try {
      const detail = await apiFetch<{ milestones: Milestone[] }>(`/api/projects/${projectId}`);
      setUnbilledMilestones(
        (detail.milestones || []).filter((m) => !m.invoice_id && m.billing_amount > 0)
      );
    } catch {
      setUnbilledMilestones([]);
    }
  }

  function openCreateInvoice() {
    const firstClientId = clients[0]?.id || 0;
    const clientProj = projects.find((p) => p.client_id === firstClientId);
    setInvForm({
      client_id: firstClientId,
      project_id: clientProj?.id || 0,
      issue_date: new Date().toISOString().slice(0, 10),
      due_date: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
      status: 'sent',
      tax_rate: 8.5,
      discount_amount: 0,
      notes: 'Thank you for your business. Please remit payment by the due date.',
      items: [{ description: '', quantity: 1, unit_price: 0, milestone_id: null }],
    });
    if (clientProj) loadUnbilledForProject(clientProj.id);
    setCreateOpen(true);
  }

  function importMilestoneLine(m: Milestone) {
    setInvForm((prev) => {
      const filtered = prev.items.filter((i) => i.description.trim() !== '' || i.unit_price > 0);
      return {
        ...prev,
        items: [
          ...filtered,
          {
            description: `Milestone: ${m.title}`,
            quantity: 1,
            unit_price: m.billing_amount,
            milestone_id: m.id,
          },
        ],
      };
    });
  }

  async function handleCreateInvoice(e: React.FormEvent) {
    e.preventDefault();
    try {
      const created = await apiFetch<Invoice>('/api/invoices', {
        method: 'POST',
        body: JSON.stringify({
          client_id: Number(invForm.client_id),
          project_id: invForm.project_id ? Number(invForm.project_id) : null,
          issue_date: invForm.issue_date,
          due_date: invForm.due_date,
          status: invForm.status,
          tax_rate: Number(invForm.tax_rate),
          discount_amount: Number(invForm.discount_amount),
          notes: invForm.notes,
          items: invForm.items.map((item) => ({
            description: item.description,
            quantity: Number(item.quantity),
            unit_price: Number(item.unit_price),
            milestone_id: item.milestone_id,
          })),
        }),
      });
      onNotify(`Invoice ${created.invoice_number} created.`);
      setCreateOpen(false);
      loadInvoices();
    } catch (err: any) {
      onNotify(err.message || 'Failed to create invoice.', 'error');
    }
  }

  function openPaymentModal(inv: Invoice) {
    const balance = Math.max(0, Math.round((inv.total_amount - inv.amount_paid) * 100) / 100);
    setPaymentTarget(inv);
    setPayForm({
      amount: balance,
      payment_date: new Date().toISOString().slice(0, 10),
      method: 'ach',
      reference: `PAY-${inv.invoice_number.slice(-3)}-${String(Date.now()).slice(-4)}`,
      notes: '',
    });
  }

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!paymentTarget) return;
    try {
      await apiFetch(`/api/invoices/${paymentTarget.id}/payments`, {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(payForm.amount),
          payment_date: payForm.payment_date,
          method: payForm.method,
          reference: payForm.reference,
          notes: payForm.notes,
        }),
      });
      onNotify(`Payment recorded for ${paymentTarget.invoice_number}.`);
      const targetId = paymentTarget.id;
      setPaymentTarget(null);
      loadInvoices();
      if (previewBundle?.invoice.id === targetId) {
        openPreview(targetId);
      }
    } catch (err: any) {
      onNotify(err.message || 'Failed to record payment.', 'error');
    }
  }

  async function updateStatus(inv: Invoice, status: 'sent' | 'void') {
    try {
      await apiFetch(`/api/invoices/${inv.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      onNotify(`${inv.invoice_number} marked as ${status}.`);
      loadInvoices();
      if (previewBundle?.invoice.id === inv.id) {
        openPreview(inv.id);
      }
    } catch (err: any) {
      onNotify(err.message || 'Failed to update status.', 'error');
    }
  }

  const draftSubtotal = invForm.items.reduce(
    (s, it) => s + Number(it.quantity || 0) * Number(it.unit_price || 0),
    0
  );
  const draftTaxable = Math.max(0, draftSubtotal - Number(invForm.discount_amount || 0));
  const draftTax = (draftTaxable * Number(invForm.tax_rate || 0)) / 100;
  const draftTotal = draftTaxable + draftTax;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
            Invoices &amp; Payments
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Generate client invoices, preview corporate statements, download PDFs, and track settlements
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={openCreateInvoice}
            disabled={clients.length === 0}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Invoice</span>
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
            placeholder="Search invoice #, client, or project..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 overflow-x-auto">
          {[
            { id: '', label: 'All' },
            ...(canManage ? [{ id: 'draft', label: 'Draft' }] : []),
            { id: 'sent', label: 'Sent' },
            { id: 'partial', label: 'Partial' },
            { id: 'overdue', label: 'Overdue' },
            { id: 'paid', label: 'Paid' },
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
        <SkeletonTable rows={6} />
      ) : invoices.length === 0 ? (
        <EmptyState
          icon={<Receipt className="w-5 h-5" />}
          title="No invoices found"
          description="Create an invoice manually or generate one from a completed project milestone."
        />
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-5 py-3 font-medium">Invoice #</th>
                  <th className="px-4 py-3 font-medium">Client &amp; Project</th>
                  <th className="px-4 py-3 font-medium">Dates</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right">Total</th>
                  <th className="px-4 py-3 font-medium text-right">Paid</th>
                  <th className="px-4 py-3 font-medium text-right">Balance</th>
                  <th className="px-5 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {invoices.map((inv) => {
                  const balance = Math.max(0, inv.total_amount - inv.amount_paid);
                  const canPay =
                    inv.status !== 'paid' && inv.status !== 'void' && inv.status !== 'draft';
                  return (
                    <tr key={inv.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-5 py-3.5 font-mono font-semibold text-slate-900 dark:text-slate-100">
                        <button
                          type="button"
                          onClick={() => openPreview(inv.id)}
                          className="hover:text-blue-600 hover:underline"
                        >
                          {inv.invoice_number}
                        </button>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {inv.client_name}
                        </div>
                        <div className="text-slate-500">
                          {inv.project_code ? `${inv.project_code} · ${inv.project_name}` : 'General Services'}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        <div>Issued {formatDate(inv.issue_date)}</div>
                        <div className="text-slate-400">Due {formatDate(inv.due_date)}</div>
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusTag value={inv.status} />
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                        {formatCurrency(inv.total_amount, currency)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(inv.amount_paid, currency)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                        {formatCurrency(balance, currency)}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openPreview(inv.id)}
                            title="Preview Invoice"
                            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadPdf(inv.id)}
                            title="Download PDF"
                            className="p-1.5 rounded-md text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          {canPay && (
                            <button
                              type="button"
                              onClick={() => openPaymentModal(inv)}
                              title={user.role === 'client' ? 'Pay Invoice' : 'Record Payment'}
                              className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-medium inline-flex items-center gap-1"
                            >
                              <CreditCard className="w-3 h-3" />
                              <span>{user.role === 'client' ? 'Pay' : 'Record'}</span>
                            </button>
                          )}
                          {canManage && inv.status === 'draft' && (
                            <button
                              type="button"
                              onClick={() => updateStatus(inv, 'sent')}
                              title="Send Invoice"
                              className="px-2.5 py-1 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-medium inline-flex items-center gap-1"
                            >
                              <Send className="w-3 h-3" />
                              <span>Send</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Official Invoice Preview Modal */}
      <Modal
        open={Boolean(previewBundle)}
        onClose={() => {
          setPreviewBundle(null);
          onClearSelected?.();
        }}
        title={previewBundle ? `Invoice ${previewBundle.invoice.invoice_number}` : ''}
        subtitle="Print-ready billing statement & payment ledger"
        maxWidth="max-w-3xl"
      >
        {previewBundle && (
          <div className="space-y-6">
            {/* Action Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
              <StatusTag value={previewBundle.invoice.status} />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => generateInvoicePdf(previewBundle)}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PDF</span>
                </button>
                {canManage && previewBundle.invoice.status === 'draft' && (
                  <button
                    type="button"
                    onClick={() => updateStatus(previewBundle.invoice, 'sent')}
                    className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Mark Sent</span>
                  </button>
                )}
                {previewBundle.invoice.status !== 'paid' &&
                  previewBundle.invoice.status !== 'void' &&
                  previewBundle.invoice.status !== 'draft' && (
                    <button
                      type="button"
                      onClick={() => openPaymentModal(previewBundle.invoice)}
                      className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium inline-flex items-center gap-1.5"
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>{user.role === 'client' ? 'Submit Payment' : 'Record Payment'}</span>
                    </button>
                  )}
                {canManage &&
                  previewBundle.invoice.status !== 'paid' &&
                  previewBundle.invoice.status !== 'void' && (
                    <button
                      type="button"
                      onClick={() => updateStatus(previewBundle.invoice, 'void')}
                      className="px-3 py-2 rounded-lg border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 text-xs font-medium inline-flex items-center gap-1"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      <span>Void</span>
                    </button>
                  )}
              </div>
            </div>

            {/* Corporate Statement Sheet */}
            <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 space-y-6">
              <div className="flex flex-wrap justify-between gap-6">
                <div>
                  <div className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {previewBundle.issuer.company_name || 'Nexus Operations Suite'}
                  </div>
                  <div className="text-xs text-slate-500 mt-1 max-w-xs">
                    {previewBundle.issuer.company_address}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5 font-mono">
                    {previewBundle.issuer.tax_id} · {previewBundle.issuer.company_email}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
                    INVOICE
                  </div>
                  <div className="text-sm font-mono text-blue-600 dark:text-blue-400 font-semibold">
                    {previewBundle.invoice.invoice_number}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4 border-t border-slate-200 dark:border-slate-800 text-xs">
                <div>
                  <div className="font-semibold text-slate-400 mb-1">Bill To</div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {previewBundle.invoice.client_name}
                  </div>
                  <div className="text-slate-600 dark:text-slate-300 mt-0.5">
                    {previewBundle.invoice.client_contact} · {previewBundle.invoice.client_email}
                  </div>
                  <div className="text-slate-500 mt-0.5">{previewBundle.invoice.client_address}</div>
                </div>
                <div className="sm:text-right space-y-1 font-mono tabular-nums">
                  <div>
                    <span className="text-slate-500 font-sans">Issue Date: </span>
                    <span className="text-slate-900 dark:text-slate-100">
                      {formatDate(previewBundle.invoice.issue_date)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 font-sans">Due Date: </span>
                    <span className="text-slate-900 dark:text-slate-100">
                      {formatDate(previewBundle.invoice.due_date)}
                    </span>
                  </div>
                  {previewBundle.invoice.project_code && (
                    <div>
                      <span className="text-slate-500 font-sans">Project: </span>
                      <span className="text-slate-900 dark:text-slate-100">
                        {previewBundle.invoice.project_code}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Items Table */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-900 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Description</th>
                      <th className="px-3 py-2.5 font-medium text-right">Qty</th>
                      <th className="px-3 py-2.5 font-medium text-right">Unit Price</th>
                      <th className="px-4 py-2.5 font-medium text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {previewBundle.items.map((item) => (
                      <tr key={item.id}>
                        <td className="px-4 py-2.5 text-slate-900 dark:text-slate-100">
                          {item.description}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                          {item.quantity}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                          {formatCurrency(item.unit_price, currency)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums font-medium">
                          {formatCurrency(item.line_total, currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Totals */}
              <div className="flex justify-end">
                <div className="w-full max-w-xs space-y-1.5 text-xs">
                  <div className="flex justify-between text-slate-600 dark:text-slate-300">
                    <span>Subtotal</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(previewBundle.invoice.subtotal, currency)}
                    </span>
                  </div>
                  {previewBundle.invoice.discount_amount > 0 && (
                    <div className="flex justify-between text-slate-600 dark:text-slate-300">
                      <span>Discount</span>
                      <span className="font-mono tabular-nums">
                        -{formatCurrency(previewBundle.invoice.discount_amount, currency)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-slate-600 dark:text-slate-300">
                    <span>Tax ({previewBundle.invoice.tax_rate}%)</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(previewBundle.invoice.tax_amount, currency)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    <span>Total</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(previewBundle.invoice.total_amount, currency)}
                    </span>
                  </div>
                  <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                    <span>Amount Paid</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(previewBundle.invoice.amount_paid, currency)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-1.5 border-t border-slate-200 dark:border-slate-800 text-sm font-bold text-slate-900 dark:text-slate-100">
                    <span>Balance Due</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(
                        Math.max(
                          0,
                          previewBundle.invoice.total_amount - previewBundle.invoice.amount_paid
                        ),
                        currency
                      )}
                    </span>
                  </div>
                </div>
              </div>

              {previewBundle.payments.length > 0 && (
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                    Payment History
                  </div>
                  <div className="space-y-1.5 text-xs">
                    {previewBundle.payments.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between text-slate-600 dark:text-slate-300"
                      >
                        <span className="font-mono">
                          {formatDate(p.payment_date)} · {p.method.toUpperCase()} · {p.reference}
                        </span>
                        <span className="font-mono tabular-nums font-medium text-emerald-700 dark:text-emerald-400">
                          +{formatCurrency(p.amount, currency)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {previewBundle.invoice.notes && (
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                  {previewBundle.invoice.notes}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Record Payment Modal */}
      <Modal
        open={Boolean(paymentTarget)}
        onClose={() => setPaymentTarget(null)}
        title={
          paymentTarget
            ? `Record Payment · ${paymentTarget.invoice_number}`
            : 'Record Payment'
        }
        subtitle={
          paymentTarget
            ? `Remaining balance: ${formatCurrency(
                Math.max(0, paymentTarget.total_amount - paymentTarget.amount_paid),
                currency
              )}`
            : ''
        }
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Payment Amount
              </label>
              <input
                type="number"
                required
                min={0.01}
                step="0.01"
                value={payForm.amount}
                onChange={(e) => setPayForm({ ...payForm, amount: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Payment Date
              </label>
              <input
                type="date"
                required
                value={payForm.payment_date}
                onChange={(e) => setPayForm({ ...payForm, payment_date: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Method
              </label>
              <select
                value={payForm.method}
                onChange={(e) => setPayForm({ ...payForm, method: e.target.value as any })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="ach">ACH Transfer</option>
                <option value="wire">Bank Wire</option>
                <option value="credit_card">Corporate Card</option>
                <option value="check">Check</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Transaction Reference
              </label>
              <input
                type="text"
                value={payForm.reference}
                onChange={(e) => setPayForm({ ...payForm, reference: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Remittance Notes
            </label>
            <input
              type="text"
              value={payForm.notes}
              onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPaymentTarget(null)}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium"
            >
              Confirm Payment
            </button>
          </div>
        </form>
      </Modal>

      {/* Create Invoice Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Invoice"
        subtitle="Build an itemized statement or pull directly from unbilled project milestones."
        maxWidth="max-w-3xl"
      >
        <form onSubmit={handleCreateInvoice} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Client
              </label>
              <select
                required
                value={invForm.client_id}
                onChange={(e) => {
                  const cid = Number(e.target.value);
                  const firstProj = projects.find((p) => p.client_id === cid);
                  setInvForm({ ...invForm, client_id: cid, project_id: firstProj?.id || 0 });
                  loadUnbilledForProject(firstProj?.id || 0);
                }}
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
                Linked Project
              </label>
              <select
                value={invForm.project_id}
                onChange={(e) => {
                  const pid = Number(e.target.value);
                  setInvForm({ ...invForm, project_id: pid });
                  loadUnbilledForProject(pid);
                }}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value={0}>General Client Billing</option>
                {projects
                  .filter((p) => p.client_id === invForm.client_id)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} · {p.name}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          {unbilledMilestones.length > 0 && (
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
              <div className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                Unbilled Milestones Available to Import:
              </div>
              <div className="flex flex-wrap gap-2">
                {unbilledMilestones.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => importMilestoneLine(m)}
                    className="px-2.5 py-1 rounded-md border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 text-xs hover:bg-blue-100"
                  >
                    + {m.title} ({formatCurrency(m.billing_amount, currency)})
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Issue Date
              </label>
              <input
                type="date"
                required
                value={invForm.issue_date}
                onChange={(e) => setInvForm({ ...invForm, issue_date: e.target.value })}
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
                value={invForm.due_date}
                onChange={(e) => setInvForm({ ...invForm, due_date: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Initial Status
              </label>
              <select
                value={invForm.status}
                onChange={(e) => setInvForm({ ...invForm, status: e.target.value as any })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="sent">Sent to Client</option>
                <option value="draft">Save as Draft</option>
              </select>
            </div>
          </div>

          {/* Line Items */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Line Items
              </span>
              <button
                type="button"
                onClick={() =>
                  setInvForm({
                    ...invForm,
                    items: [
                      ...invForm.items,
                      { description: '', quantity: 1, unit_price: 0, milestone_id: null },
                    ],
                  })
                }
                className="text-xs text-blue-600 hover:underline font-medium"
              >
                + Add Line Item
              </button>
            </div>
            {invForm.items.map((item, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <input
                  type="text"
                  required
                  placeholder="Service or milestone description"
                  value={item.description}
                  onChange={(e) => {
                    const next = [...invForm.items];
                    next[idx] = { ...next[idx], description: e.target.value };
                    setInvForm({ ...invForm, items: next });
                  }}
                  className="col-span-6 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <input
                  type="number"
                  required
                  min={0.1}
                  step="0.5"
                  value={item.quantity}
                  onChange={(e) => {
                    const next = [...invForm.items];
                    next[idx] = { ...next[idx], quantity: Number(e.target.value) };
                    setInvForm({ ...invForm, items: next });
                  }}
                  className="col-span-2 px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-right"
                />
                <input
                  type="number"
                  required
                  min={0}
                  step="0.01"
                  value={item.unit_price}
                  onChange={(e) => {
                    const next = [...invForm.items];
                    next[idx] = { ...next[idx], unit_price: Number(e.target.value) };
                    setInvForm({ ...invForm, items: next });
                  }}
                  className="col-span-3 px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-right"
                />
                <button
                  type="button"
                  disabled={invForm.items.length === 1}
                  onClick={() =>
                    setInvForm({
                      ...invForm,
                      items: invForm.items.filter((_, i) => i !== idx),
                    })
                  }
                  className="col-span-1 p-2 text-slate-400 hover:text-red-600 disabled:opacity-30"
                  aria-label="Remove item"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Tax Rate (%)
              </label>
              <input
                type="number"
                min={0}
                max={50}
                step="0.1"
                value={invForm.tax_rate}
                onChange={(e) => setInvForm({ ...invForm, tax_rate: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Discount
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={invForm.discount_amount}
                onChange={(e) =>
                  setInvForm({ ...invForm, discount_amount: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-right">
              <div className="text-[11px] text-slate-500">Calculated Total</div>
              <div className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {formatCurrency(draftTotal, currency)}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Invoice Notes
            </label>
            <input
              type="text"
              value={invForm.notes}
              onChange={(e) => setInvForm({ ...invForm, notes: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium"
            >
              Generate Invoice
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
