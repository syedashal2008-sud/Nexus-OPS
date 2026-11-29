import React, { Suspense, lazy, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BarChart3,
  Building2,
  CheckSquare,
  FolderKanban,
  Info,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Receipt,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { apiFetch, setAuthToken } from './lib/api.ts';
import type { NavTab, Role, User } from './types.ts';
import { Avatar, Modal, SkeletonTable } from './components/ui/Primitives.tsx';
import { AuthGate } from './components/AuthGate.tsx';

const DashboardView = lazy(() =>
  import('./components/DashboardView.tsx').then((m) => ({ default: m.DashboardView }))
);
const ClientsView = lazy(() =>
  import('./components/ClientsView.tsx').then((m) => ({ default: m.ClientsView }))
);
const ProjectsView = lazy(() =>
  import('./components/ProjectsView.tsx').then((m) => ({ default: m.ProjectsView }))
);
const TasksView = lazy(() =>
  import('./components/TasksView.tsx').then((m) => ({ default: m.TasksView }))
);
const InvoicesView = lazy(() =>
  import('./components/InvoicesView.tsx').then((m) => ({ default: m.InvoicesView }))
);
const ReportsView = lazy(() =>
  import('./components/ReportsView.tsx').then((m) => ({ default: m.ReportsView }))
);

interface NavItem {
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: Role[];
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    icon: LayoutDashboard,
    roles: ['admin', 'manager', 'member', 'client'],
  },
  {
    id: 'clients',
    label: 'Clients',
    icon: Users,
    roles: ['admin', 'manager', 'member'],
  },
  {
    id: 'projects',
    label: 'Projects',
    icon: FolderKanban,
    roles: ['admin', 'manager', 'member', 'client'],
  },
  {
    id: 'tasks',
    label: 'Tasks',
    icon: CheckSquare,
    roles: ['admin', 'manager', 'member'],
  },
  {
    id: 'invoices',
    label: 'Invoices',
    icon: Receipt,
    roles: ['admin', 'manager', 'client'],
  },
  {
    id: 'reports',
    label: 'Reports',
    icon: BarChart3,
    roles: ['admin', 'manager'],
  },
];

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [companyName, setCompanyName] = useState('Nexus Operations Suite');
  const [currency, setCurrency] = useState('USD');
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [selectedContextId, setSelectedContextId] = useState<number | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [experienceModalOpen, setExperienceModalOpen] = useState(false);
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error' } | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  function notify(message: string, tone: 'success' | 'error' = 'success') {
    setToast({ message, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3800);
  }

  async function handleAuthenticated(loggedInUser: User) {
    setUser(loggedInUser);
    setActiveTab('dashboard');
    setSelectedContextId(null);
    try {
      const me = await apiFetch<{ user: User; companyName: string; currency: string }>('/api/auth/me');
      setCompanyName(me.companyName);
      setCurrency(me.currency);
    } catch {
      // Fallback already set
    }
  }

  async function handleLogout() {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
    setAuthToken(null);
    setUser(null);
    setSelectedContextId(null);
  }

  function handleNavigate(tab: NavTab, contextId?: number) {
    setActiveTab(tab);
    setSelectedContextId(contextId ?? null);
    setMobileMenuOpen(false);
  }

  if (!user) {
    return <AuthGate onAuthenticated={handleAuthenticated} />;
  }

  const allowedNav = NAV_ITEMS.filter((item) => item.roles.includes(user.role));
  const currentNavLabel = allowedNav.find((n) => n.id === activeTab)?.label || 'Dashboard';
  const roleLabel =
    user.role === 'member'
      ? 'Team Member'
      : user.role.charAt(0).toUpperCase() + user.role.slice(1);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="h-16 px-5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center shrink-0">
            <Building2 className="w-4 h-4 text-white" />
          </div>
          <span className="text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100 truncate">
            {companyName}
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Primary navigation">
          {allowedNav.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`w-full px-3 py-2.5 rounded-lg text-xs font-medium flex items-center gap-2.5 transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}

          <div className="pt-2 mt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setExperienceModalOpen(true)}
              className="w-full px-3 py-2.5 rounded-lg text-xs font-medium flex items-center gap-2.5 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap"
            >
              <Info className="w-4 h-4 shrink-0" />
              <span>Website Experience</span>
            </button>
          </div>
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center gap-3">
            <Avatar src={user.avatar_url} name={user.name} size="md" />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                {user.name}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {roleLabel} · {user.email}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center justify-center gap-2 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Switch Role / Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[80vw] bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col">
            <div className="h-14 px-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="text-sm font-semibold truncate">{companyName}</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation"
                className="p-1.5 rounded-lg text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {allowedNav.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className={`w-full px-3 py-2.5 rounded-lg text-xs font-medium flex items-center gap-2.5 ${
                      active
                        ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}

              <div className="pt-2 mt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setExperienceModalOpen(true);
                  }}
                  className="w-full px-3 py-2.5 rounded-lg text-xs font-medium flex items-center gap-2.5 text-slate-600 dark:text-slate-400"
                >
                  <Info className="w-4 h-4 shrink-0" />
                  <span>Website Experience</span>
                </button>
              </div>
            </nav>
            <div className="p-4 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium flex items-center justify-center gap-2"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Switch Role / Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 px-4 sm:px-8 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 truncate">
              <span className="font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                {currentNavLabel}
              </span>
              <span aria-hidden="true">/</span>
              <span className="truncate">{roleLabel} Workspace</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setExperienceModalOpen(true)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <Info className="w-3.5 h-3.5 text-blue-600" />
              <span>Website Info</span>
            </button>
            <button
              type="button"
              onClick={() => setDarkMode((prev) => !prev)}
              aria-label="Toggle color theme"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-[1400px] w-full mx-auto">
          <Suspense fallback={<SkeletonTable rows={6} />}>
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.14 }}
              >
                {activeTab === 'dashboard' && (
                  <DashboardView
                    user={user}
                    currency={currency}
                    onNavigate={handleNavigate}
                    onNotify={notify}
                  />
                )}
                {activeTab === 'clients' && (
                  <ClientsView user={user} currency={currency} onNotify={notify} />
                )}
                {activeTab === 'projects' && (
                  <ProjectsView
                    user={user}
                    currency={currency}
                    selectedId={selectedContextId}
                    onClearSelected={() => setSelectedContextId(null)}
                    onNavigate={handleNavigate}
                    onNotify={notify}
                  />
                )}
                {activeTab === 'tasks' && <TasksView user={user} onNotify={notify} />}
                {activeTab === 'invoices' && (
                  <InvoicesView
                    user={user}
                    currency={currency}
                    selectedId={selectedContextId}
                    onClearSelected={() => setSelectedContextId(null)}
                    onNotify={notify}
                  />
                )}
                {activeTab === 'reports' && (
                  <ReportsView currency={currency} onNotify={notify} />
                )}
              </motion.div>
            </AnimatePresence>
          </Suspense>
        </main>
      </div>

      {/* Website Experience Message Modal */}
      <Modal
        open={experienceModalOpen}
        onClose={() => setExperienceModalOpen(false)}
        title="Website for Experience"
        subtitle="Interactive frontend operations & billing showcase"
      >
        <div className="space-y-4 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
            This website is built for interactive experience and workflow demonstration.
          </p>
          <p>
            You can explore client records, project milestones, task boards, invoice previews, PDF downloads, payment tracking, and financial reports across four role views (Admin, Manager, Team Member, and Client). All actions run directly in your browser and persist locally without a live backend server.
          </p>
          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={() => setExperienceModalOpen(false)}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium"
            >
              Got it
            </button>
          </div>
        </div>
      </Modal>

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-lg border shadow-lg text-xs font-medium flex items-center gap-3 ${
            toast.tone === 'error'
              ? 'bg-red-50 dark:bg-red-950 border-red-200 dark:border-red-800 text-red-700 dark:text-red-200'
              : 'bg-slate-900 dark:bg-slate-100 border-slate-800 dark:border-slate-200 text-white dark:text-slate-900'
          }`}
        >
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="opacity-70 hover:opacity-100"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
