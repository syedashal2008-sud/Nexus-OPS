import React, { useState } from 'react';
import { Building2, Lock, ShieldCheck, KeyRound, ArrowRight } from 'lucide-react';
import { apiFetch, setAuthToken } from '../lib/api.ts';
import type { Role, User } from '../types.ts';

interface AuthGateProps {
  onAuthenticated: (user: User) => void;
}

const ROLE_PORTALS: Array<{
  role: Role;
  title: string;
  person: string;
  email: string;
  scope: string;
}> = [
  {
    role: 'admin',
    title: 'Admin Portal',
    person: 'Jordan Blake',
    email: 'admin@nexusops.io',
    scope: 'Executive overview, clients, projects, billing & reports',
  },
  {
    role: 'manager',
    title: 'Manager Portal',
    person: 'Elena Rostova',
    email: 'manager@nexusops.io',
    scope: 'Clients, projects, milestones, invoices & reports',
  },
  {
    role: 'member',
    title: 'Team Member',
    person: 'Marcus Chen',
    email: 'engineer@nexusops.io',
    scope: 'Assigned projects, task execution & hour logs',
  },
  {
    role: 'client',
    title: 'Client Portal',
    person: 'Claire Vance',
    email: 'client@meridianlabs.com',
    scope: 'Meridian BioLabs projects, PDFs & payments',
  },
];

export function AuthGate({ onAuthenticated }: AuthGateProps) {
  const [email, setEmail] = useState('admin@nexusops.io');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleRoleEnter(role: Role) {
    setError('');
    setSubmitting(true);
    try {
      const data = await apiFetch<{ token: string; user: User }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ rolePreset: role }),
      });
      setAuthToken(data.token);
      onAuthenticated(data.user);
    } catch (err: any) {
      setError(err.message || 'Unable to open role workspace.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const data = await apiFetch<{ token: string; user: User }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setAuthToken(data.token);
      onAuthenticated(data.user);
    } catch (err: any) {
      setError(err.message || 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
        {/* Left Context Panel */}
        <div className="lg:col-span-5 bg-slate-900 text-white p-8 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5 text-sm font-semibold tracking-tight text-white">
              <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center">
                <Building2 className="w-4 h-4 text-white" />
              </div>
              <span>Nexus Operations Suite</span>
            </div>

            <h1 className="mt-8 text-2xl font-semibold tracking-tight text-balance leading-snug">
              Role-Based Billing &amp; Workflow Portal
            </h1>
            <p className="mt-3 text-sm text-slate-300 leading-relaxed">
              Centralize client records, project milestones, task tracking, invoicing, PDF downloads, and interactive financial reporting in a fast client-side workspace.
            </p>
          </div>

          <div className="mt-8 pt-6 border-t border-slate-800 space-y-3 text-xs text-slate-300">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-blue-400 shrink-0" />
              <span>Scoped workspaces for Admin, Manager, Team Member &amp; Client</span>
            </div>
            <div className="flex items-center gap-2.5">
              <KeyRound className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Instant browser persistence with localStorage</span>
            </div>
          </div>
        </div>

        {/* Right Portal & Login Panel */}
        <div className="lg:col-span-7 p-8 sm:p-10 space-y-6">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Select a Role Portal
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Enter any role workspace directly to test permissions, billing, and reports.
            </p>
          </div>

          {error && (
            <div className="px-3.5 py-2.5 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {ROLE_PORTALS.map((portal) => (
              <button
                key={portal.role}
                type="button"
                disabled={submitting}
                onClick={() => handleRoleEnter(portal.role)}
                className="text-left p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-blue-500 dark:hover:border-blue-500 hover:bg-blue-50/40 dark:hover:bg-blue-950/20 transition-colors group"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400">
                    {portal.title}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-600 transition-transform group-hover:translate-x-0.5" />
                </div>
                <div className="text-xs font-medium text-slate-700 dark:text-slate-300 mt-1">
                  {portal.person}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                  {portal.scope}
                </div>
              </button>
            ))}
          </div>

          <div className="pt-5 border-t border-slate-200 dark:border-slate-800">
            <form onSubmit={handleLogin} className="space-y-3">
              <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Or sign in by account email
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="email"
                  required
                  placeholder="Email address"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <input
                  type="password"
                  placeholder="Password (if configured)"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2 px-4 rounded-lg bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-slate-200 text-white dark:text-slate-900 text-xs font-medium inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Sign In with Email</span>
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
