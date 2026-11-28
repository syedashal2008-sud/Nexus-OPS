import React, { useEffect, useState } from 'react';
import { Pencil, Plus, Settings, Shield, Users, History } from 'lucide-react';
import { apiFetch, formatCurrency, formatDate } from '../lib/api.ts';
import type { AuditLog, Client, Role, SystemSettings, Team, User } from '../types.ts';
import { Avatar, Modal, SkeletonTable, StatusTag } from './ui/Primitives.tsx';

interface AdminViewProps {
  currency: string;
  onSettingsUpdated: (next: SystemSettings) => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

export function AdminView({ currency, onSettingsUpdated, onNotify }: AdminViewProps) {
  const [subTab, setSubTab] = useState<'users' | 'teams' | 'settings' | 'audit'>('users');
  const [users, setUsers] = useState<User[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [settings, setSettings] = useState<SystemSettings | null>(null);
  const [loading, setLoading] = useState(true);

  // User Modal
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [userForm, setUserForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'member' as Role,
    title: '',
    client_id: 0,
    hourly_rate: 135,
    status: 'active' as 'active' | 'inactive',
  });

  // Team Modal
  const [teamModalOpen, setTeamModalOpen] = useState(false);
  const [editingTeam, setEditingTeam] = useState<Team | null>(null);
  const [teamForm, setTeamForm] = useState({
    name: '',
    department: '',
    lead_user_id: 0,
    description: '',
    members: [] as Array<{ user_id: number; capacity_pct: number }>,
  });

  async function loadAdminData() {
    setLoading(true);
    try {
      const [uList, cList, tList, sData, aLogs] = await Promise.all([
        apiFetch<User[]>('/api/admin/users'),
        apiFetch<Client[]>('/api/clients'),
        apiFetch<Team[]>('/api/teams'),
        apiFetch<SystemSettings>('/api/admin/settings'),
        apiFetch<AuditLog[]>('/api/admin/audit-logs'),
      ]);
      setUsers(uList);
      setClients(cList);
      setTeams(tList);
      setSettings(sData);
      setLogs(aLogs);
    } catch (err: any) {
      onNotify(err.message || 'Failed to load admin console.', 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAdminData();
  }, []);

  function openCreateUser() {
    setEditingUser(null);
    setUserForm({
      name: '',
      email: '',
      password: '',
      role: 'member',
      title: '',
      client_id: clients[0]?.id || 0,
      hourly_rate: 135,
      status: 'active',
    });
    setUserModalOpen(true);
  }

  function openEditUser(u: User) {
    setEditingUser(u);
    setUserForm({
      name: u.name,
      email: u.email,
      password: '',
      role: u.role,
      title: u.title,
      client_id: u.client_id || clients[0]?.id || 0,
      hourly_rate: u.hourly_rate,
      status: u.status,
    });
    setUserModalOpen(true);
  }

  async function saveUser(e: React.FormEvent) {
    e.preventDefault();
    try {
      if (editingUser) {
        const payload: any = {
          name: userForm.name,
          email: userForm.email,
          role: userForm.role,
          title: userForm.title,
          client_id: userForm.role === 'client' ? Number(userForm.client_id) : null,
          hourly_rate: Number(userForm.hourly_rate),
          status: userForm.status,
        };
        if (userForm.password.trim()) {
          payload.password = userForm.password;
        }
        await apiFetch(`/api/admin/users/${editingUser.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        onNotify(`Updated ${userForm.name}.`);
      } else {
        await apiFetch('/api/admin/users', {
          method: 'POST',
          body: JSON.stringify({
            name: userForm.name,
            email: userForm.email,
            password: userForm.password,
            role: userForm.role,
            title: userForm.title,
            client_id: userForm.role === 'client' ? Number(userForm.client_id) : null,
            hourly_rate: Number(userForm.hourly_rate),
            status: userForm.status,
          }),
        });
        onNotify(`Created user ${userForm.email}.`);
      }
      setUserModalOpen(false);
      loadAdminData();
    } catch (err: any) {
      onNotify(err.message || 'Failed to save user.', 'error');
    }
  }

  function openCreateTeam() {
    setEditingTeam(null);
    setTeamForm({
      name: '',
      department: 'Engineering',
      lead_user_id: users.find((u) => u.role !== 'client')?.id || 0,
      description: '',
      members: [],
    });
    setTeamModalOpen(true);
  }

  function openEditTeam(t: Team) {
    setEditingTeam(t);
    setTeamForm({
      name: t.name,
      department: t.department,
      lead_user_id: t.lead_user_id || 0,
      description: t.description,
      members: t.members.map((m) => ({ user_id: m.user_id, capacity_pct: m.capacity_pct })),
    });
    setTeamModalOpen(true);
  }

  async function saveTeam(e: React.FormEvent) {
    e.preventDefault();
    try {
      const payload = {
        name: teamForm.name,
        department: teamForm.department,
        lead_user_id: teamForm.lead_user_id ? Number(teamForm.lead_user_id) : null,
        description: teamForm.description,
        members: teamForm.members,
      };
      if (editingTeam) {
        await apiFetch(`/api/teams/${editingTeam.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        onNotify(`Updated team ${teamForm.name}.`);
      } else {
        await apiFetch('/api/teams', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        onNotify(`Created team ${teamForm.name}.`);
      }
      setTeamModalOpen(false);
      loadAdminData();
    } catch (err: any) {
      onNotify(err.message || 'Failed to save team.', 'error');
    }
  }

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!settings) return;
    try {
      const updated = await apiFetch<SystemSettings>('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(settings),
      });
      setSettings(updated);
      onSettingsUpdated(updated);
      onNotify('System settings saved.');
      loadAdminData();
    } catch (err: any) {
      onNotify(err.message || 'Failed to save settings.', 'error');
    }
  }

  const staffUsers = users.filter((u) => u.role !== 'client' && u.status === 'active');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
            Administration Console
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Manage role-based accounts, operational teams, billing defaults, and security audit logs
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 overflow-x-auto">
          {[
            { id: 'users', label: 'Users & Roles', icon: Shield },
            { id: 'teams', label: 'Teams', icon: Users },
            { id: 'settings', label: 'System Settings', icon: Settings },
            { id: 'audit', label: 'Audit Trail', icon: History },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id as any)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  subTab === tab.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <SkeletonTable rows={6} />
      ) : subTab === 'users' ? (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={openCreateUser}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add User Account</span>
            </button>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-5 py-3 font-medium">User</th>
                    <th className="px-4 py-3 font-medium">Role &amp; Scope</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium text-right">Hourly Rate</th>
                    <th className="px-5 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {users.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <Avatar src={u.avatar_url} name={u.name} size="md" />
                          <div>
                            <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                              {u.name}
                            </div>
                            <div className="text-slate-500 font-mono">{u.email}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-medium capitalize text-slate-800 dark:text-slate-200">
                          {u.role === 'member' ? 'Team Member' : u.role}
                        </div>
                        <div className="text-slate-500">
                          {u.role === 'client'
                            ? u.client_name || 'Unlinked Client'
                            : u.title || 'Staff'}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusTag value={u.status} />
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums">
                        {u.role === 'client' ? '—' : `${formatCurrency(u.hourly_rate, currency)}/hr`}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => openEditUser(u)}
                          className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                          aria-label={`Edit ${u.name}`}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : subTab === 'teams' ? (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={openCreateTeam}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Team</span>
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {teams.map((t) => (
              <div
                key={t.id}
                className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {t.name}
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {t.department} · Lead: {t.lead_name || 'Unassigned'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openEditTeam(t)}
                      aria-label={`Edit ${t.name}`}
                      className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {t.description && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-2.5 leading-relaxed">
                      {t.description}
                    </p>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="text-[11px] font-medium text-slate-500">
                    Assigned Members ({t.members.length})
                  </div>
                  {t.members.length === 0 ? (
                    <div className="text-xs text-slate-400">No members assigned</div>
                  ) : (
                    t.members.map((m) => (
                      <div key={m.user_id} className="flex items-center justify-between text-xs">
                        <span className="text-slate-800 dark:text-slate-200">{m.name}</span>
                        <span className="font-mono tabular-nums text-slate-500">
                          {m.capacity_pct}% cap
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : subTab === 'settings' && settings ? (
        <form
          onSubmit={saveSettings}
          className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5 max-w-3xl"
        >
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Organization &amp; Billing Defaults
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              These details appear on all generated invoice previews, PDF downloads, and tax calculations.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Company Name
              </label>
              <input
                type="text"
                required
                value={settings.company_name}
                onChange={(e) => setSettings({ ...settings, company_name: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Billing Email
              </label>
              <input
                type="email"
                required
                value={settings.company_email}
                onChange={(e) => setSettings({ ...settings, company_email: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Phone
              </label>
              <input
                type="text"
                value={settings.company_phone}
                onChange={(e) => setSettings({ ...settings, company_phone: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Corporate Tax ID / EIN
              </label>
              <input
                type="text"
                value={settings.tax_id}
                onChange={(e) => setSettings({ ...settings, tax_id: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Registered Billing Address
            </label>
            <input
              type="text"
              value={settings.company_address}
              onChange={(e) => setSettings({ ...settings, company_address: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Currency
              </label>
              <select
                value={settings.currency}
                onChange={(e) => setSettings({ ...settings, currency: e.target.value as any })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
                <option value="CAD">CAD ($)</option>
                <option value="AUD">AUD ($)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Default Tax (%)
              </label>
              <input
                type="text"
                required
                value={settings.default_tax_rate}
                onChange={(e) => setSettings({ ...settings, default_tax_rate: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Invoice Prefix
              </label>
              <input
                type="text"
                required
                value={settings.invoice_prefix}
                onChange={(e) => setSettings({ ...settings, invoice_prefix: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Payment Terms (Days)
              </label>
              <input
                type="text"
                required
                value={settings.default_payment_terms}
                onChange={(e) =>
                  setSettings({ ...settings, default_payment_terms: e.target.value })
                }
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium"
            >
              Save System Settings
            </button>
          </div>
        </form>
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-5 py-3 font-medium">Timestamp</th>
                  <th className="px-4 py-3 font-medium">Actor</th>
                  <th className="px-4 py-3 font-medium">Event</th>
                  <th className="px-5 py-3 font-medium">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-5 py-3 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {l.created_at}
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-slate-900 dark:text-slate-100">
                        {l.user_name || 'System'}
                      </span>
                      {l.user_role && (
                        <span className="ml-1.5 text-slate-500 capitalize">({l.user_role})</span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-blue-600 dark:text-blue-400">
                      {l.action}
                    </td>
                    <td className="px-5 py-3 text-slate-600 dark:text-slate-300">{l.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* User Modal */}
      <Modal
        open={userModalOpen}
        onClose={() => setUserModalOpen(false)}
        title={editingUser ? `Edit ${editingUser.name}` : 'Create User Account'}
        subtitle="Assign role permissions and optional client organization scoping."
      >
        <form onSubmit={saveUser} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Full Name
              </label>
              <input
                type="text"
                required
                value={userForm.name}
                onChange={(e) => setUserForm({ ...userForm, name: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Email Address
              </label>
              <input
                type="email"
                required
                value={userForm.email}
                onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Role
              </label>
              <select
                value={userForm.role}
                onChange={(e) => setUserForm({ ...userForm, role: e.target.value as Role })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="admin">Admin</option>
                <option value="manager">Manager</option>
                <option value="member">Team Member</option>
                <option value="client">Client</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Status
              </label>
              <select
                value={userForm.status}
                onChange={(e) => setUserForm({ ...userForm, status: e.target.value as any })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Hourly Rate
              </label>
              <input
                type="number"
                min={0}
                disabled={userForm.role === 'client'}
                value={userForm.hourly_rate}
                onChange={(e) => setUserForm({ ...userForm, hourly_rate: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-50"
              />
            </div>
          </div>

          {userForm.role === 'client' ? (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Linked Client Organization
              </label>
              <select
                required
                value={userForm.client_id}
                onChange={(e) => setUserForm({ ...userForm, client_id: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.company_name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Job Title
              </label>
              <input
                type="text"
                value={userForm.title}
                onChange={(e) => setUserForm({ ...userForm, title: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {editingUser ? 'New Password (leave blank to keep current)' : 'Password (min 8 characters)'}
            </label>
            <input
              type="password"
              required={!editingUser}
              minLength={editingUser ? undefined : 8}
              value={userForm.password}
              onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setUserModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium"
            >
              {editingUser ? 'Save User' : 'Create User'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Team Modal */}
      <Modal
        open={teamModalOpen}
        onClose={() => setTeamModalOpen(false)}
        title={editingTeam ? `Edit Team: ${editingTeam.name}` : 'Create Operational Team'}
        subtitle="Assign a team lead and member capacity allocations."
      >
        <form onSubmit={saveTeam} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Team Name
              </label>
              <input
                type="text"
                required
                value={teamForm.name}
                onChange={(e) => setTeamForm({ ...teamForm, name: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Department
              </label>
              <input
                type="text"
                required
                value={teamForm.department}
                onChange={(e) => setTeamForm({ ...teamForm, department: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Team Lead
            </label>
            <select
              value={teamForm.lead_user_id}
              onChange={(e) => setTeamForm({ ...teamForm, lead_user_id: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value={0}>Unassigned</option>
              {staffUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.role})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Description
            </label>
            <textarea
              rows={2}
              value={teamForm.description}
              onChange={(e) => setTeamForm({ ...teamForm, description: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div>
            <div className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
              Team Members &amp; Allocation
            </div>
            <div className="space-y-2 max-h-44 overflow-y-auto p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
              {staffUsers.map((u) => {
                const existing = teamForm.members.find((m) => m.user_id === u.id);
                return (
                  <div key={u.id} className="flex items-center justify-between gap-3 text-xs">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(existing)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setTeamForm({
                              ...teamForm,
                              members: [...teamForm.members, { user_id: u.id, capacity_pct: 100 }],
                            });
                          } else {
                            setTeamForm({
                              ...teamForm,
                              members: teamForm.members.filter((m) => m.user_id !== u.id),
                            });
                          }
                        }}
                      />
                      <span className="text-slate-800 dark:text-slate-200">{u.name}</span>
                    </label>
                    {existing && (
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={5}
                          max={100}
                          value={existing.capacity_pct}
                          onChange={(e) => {
                            const pct = Number(e.target.value);
                            setTeamForm({
                              ...teamForm,
                              members: teamForm.members.map((m) =>
                                m.user_id === u.id ? { ...m, capacity_pct: pct } : m
                              ),
                            });
                          }}
                          className="w-16 px-2 py-1 text-right font-mono rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                        />
                        <span className="text-slate-500">%</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setTeamModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium"
            >
              {editingTeam ? 'Save Team' : 'Create Team'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
