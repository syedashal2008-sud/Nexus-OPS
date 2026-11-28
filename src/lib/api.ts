import { loadDatabase, resetDatabase, saveDatabase, type NexusDatabase, type StoredUser } from './store.ts';
import type { Role, User } from '../types.ts';

let activeUserId: number | null = null;

export function setAuthToken(token: string | null): void {
  if (!token) {
    activeUserId = null;
    return;
  }
  const parsed = Number(token.replace('user:', ''));
  activeUserId = Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

export function getAuthToken(): string | null {
  return activeUserId ? `user:${activeUserId}` : null;
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function roundMoney(n: number): number {
  return Math.round(n * 100) / 100;
}

function sanitizeUser(u: StoredUser): User {
  const { passcode: _ignored, ...rest } = u;
  return rest;
}

function appendAudit(
  db: NexusDatabase,
  actor: StoredUser | null,
  action: string,
  entity_type: string,
  entity_id: number | null,
  details: string
): void {
  const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
  db.auditLogs.unshift({
    id: db.nextIds.audit++,
    user_id: actor?.id ?? null,
    user_name: actor?.name ?? 'System',
    user_email: actor?.email ?? null,
    user_role: actor?.role ?? null,
    action,
    entity_type,
    entity_id,
    details,
    created_at: now,
  });
  if (db.auditLogs.length > 100) {
    db.auditLogs.length = 100;
  }
}

function refreshOverdue(db: NexusDatabase): void {
  const today = new Date().toISOString().slice(0, 10);
  let changed = false;
  for (const inv of db.invoices) {
    if (
      (inv.status === 'sent' || inv.status === 'partial') &&
      inv.due_date < today &&
      inv.amount_paid < inv.total_amount
    ) {
      inv.status = 'overdue';
      changed = true;
    }
  }
  if (changed) saveDatabase(db);
}

function requireUser(db: NexusDatabase): StoredUser {
  if (!activeUserId) {
    throw new ApiError(401, 'Authentication required.');
  }
  const user = db.users.find((u) => u.id === activeUserId);
  if (!user || user.status !== 'active') {
    throw new ApiError(401, 'Session is invalid or inactive.');
  }
  return user;
}

function assertRole(user: StoredUser, roles: Role[]): void {
  if (!roles.includes(user.role)) {
    throw new ApiError(403, 'You do not have permission to perform this action.');
  }
}

function hasMemberProjectAccess(db: NexusDatabase, userId: number, projectId: number): boolean {
  const proj = db.projects.find((p) => p.id === projectId);
  if (!proj) return false;
  const inTeam = proj.team_id
    ? db.teams.some(
        (t) => t.id === proj.team_id && t.members.some((m) => m.user_id === userId)
      )
    : false;
  const hasTask = db.tasks.some((t) => t.project_id === projectId && t.assignee_id === userId);
  return inTeam || hasTask;
}

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const body = options.body ? JSON.parse(String(options.body)) : {};
  const url = new URL(path, 'https://nexus.local');
  const pathname = url.pathname;
  const query = url.searchParams;

  const db = loadDatabase();

  // ---- AUTH ----
  if (pathname === '/api/auth/login' && method === 'POST') {
    if (body.rolePreset) {
      const preset = db.users.find(
        (u) => u.role === body.rolePreset && u.status === 'active'
      );
      if (!preset) throw new ApiError(404, 'No active user found for this role.');
      activeUserId = preset.id;
      appendAudit(db, preset, 'USER_LOGIN', 'user', preset.id, `Signed in as ${preset.role}`);
      saveDatabase(db);
      return { token: `user:${preset.id}`, user: sanitizeUser(preset) } as T;
    }

    const email = String(body.email || '').trim().toLowerCase();
    const user = db.users.find((u) => u.email.toLowerCase() === email);
    if (!user) throw new ApiError(401, 'No user found with that email address.');
    if (user.status !== 'active') throw new ApiError(403, 'Account is deactivated.');
    if (user.passcode && body.password !== user.passcode) {
      throw new ApiError(401, 'Invalid email or password.');
    }
    activeUserId = user.id;
    appendAudit(db, user, 'USER_LOGIN', 'user', user.id, 'Signed in');
    saveDatabase(db);
    return { token: `user:${user.id}`, user: sanitizeUser(user) } as T;
  }

  if (pathname === '/api/auth/logout' && method === 'POST') {
    activeUserId = null;
    return { ok: true } as T;
  }

  if (pathname === '/api/auth/me' && method === 'GET') {
    const user = requireUser(db);
    return {
      user: sanitizeUser(user),
      companyName: db.settings.company_name,
      currency: db.settings.currency,
    } as T;
  }

  // ---- DASHBOARD ----
  if (pathname === '/api/dashboard' && method === 'GET') {
    refreshOverdue(db);
    const user = requireUser(db);

    if (user.role === 'client') {
      const cid = user.client_id ?? -1;
      const clientInfo = db.clients.find((c) => c.id === cid) ?? null;
      const clientProjects = db.projects.filter((p) => p.client_id === cid);
      const clientInvoices = db.invoices.filter(
        (i) => i.client_id === cid && i.status !== 'draft'
      );

      const projectStats = {
        total_projects: clientProjects.length,
        active_projects: clientProjects.filter((p) => p.status === 'active').length,
        completed_projects: clientProjects.filter((p) => p.status === 'completed').length,
      };
      const invoiceStats = {
        total_billed: roundMoney(
          clientInvoices
            .filter((i) => i.status !== 'void')
            .reduce((s, i) => s + i.total_amount, 0)
        ),
        total_paid: roundMoney(
          clientInvoices
            .filter((i) => i.status !== 'void')
            .reduce((s, i) => s + i.amount_paid, 0)
        ),
        outstanding_balance: roundMoney(
          clientInvoices
            .filter((i) => ['sent', 'partial', 'overdue'].includes(i.status))
            .reduce((s, i) => s + (i.total_amount - i.amount_paid), 0)
        ),
        overdue_count: clientInvoices.filter((i) => i.status === 'overdue').length,
      };

      const projects = clientProjects.map((p) => {
        const ms = db.milestones.filter((m) => m.project_id === p.id);
        const ts = db.tasks.filter((t) => t.project_id === p.id);
        return {
          ...p,
          total_milestones: ms.length,
          completed_milestones: ms.filter((m) => m.status === 'completed').length,
          total_tasks: ts.length,
          completed_tasks: ts.filter((t) => t.status === 'done').length,
        };
      });

      const recentInvoices = [...clientInvoices]
        .sort((a, b) => b.issue_date.localeCompare(a.issue_date))
        .slice(0, 8)
        .map((i) => ({
          ...i,
          project_name: db.projects.find((p) => p.id === i.project_id)?.name ?? null,
        }));

      return {
        role: 'client',
        clientInfo,
        kpis: { projectStats, invoiceStats },
        projects,
        recentInvoices,
      } as T;
    }

    if (user.role === 'member') {
      const myTasksRaw = db.tasks.filter((t) => t.assignee_id === user.id);
      const taskStats = {
        total_tasks: myTasksRaw.length,
        todo_count: myTasksRaw.filter((t) => t.status === 'todo').length,
        in_progress_count: myTasksRaw.filter((t) => t.status === 'in_progress').length,
        review_count: myTasksRaw.filter((t) => t.status === 'review').length,
        done_count: myTasksRaw.filter((t) => t.status === 'done').length,
        total_logged_hours: roundMoney(myTasksRaw.reduce((s, t) => s + t.logged_hours, 0)),
        total_estimated_hours: roundMoney(myTasksRaw.reduce((s, t) => s + t.estimated_hours, 0)),
      };

      const myTasks = myTasksRaw.map((t) => {
        const proj = db.projects.find((p) => p.id === t.project_id);
        const ms = db.milestones.find((m) => m.id === t.milestone_id);
        return {
          ...t,
          project_name: proj?.name,
          project_code: proj?.code,
          milestone_title: ms?.title ?? null,
        };
      });

      const assignedProjects = db.projects
        .filter((p) => hasMemberProjectAccess(db, user.id, p.id))
        .map((p) => ({
          ...p,
          client_name: db.clients.find((c) => c.id === p.client_id)?.company_name,
        }));

      const upcomingMilestones = db.milestones
        .filter(
          (m) => m.status !== 'completed' && hasMemberProjectAccess(db, user.id, m.project_id)
        )
        .sort((a, b) => a.due_date.localeCompare(b.due_date))
        .slice(0, 6)
        .map((m) => {
          const proj = db.projects.find((p) => p.id === m.project_id);
          return { ...m, project_name: proj?.name, project_code: proj?.code };
        });

      return {
        role: 'member',
        kpis: { taskStats },
        myTasks,
        assignedProjects,
        upcomingMilestones,
      } as T;
    }

    // Admin & Manager
    const financialKpis = {
      total_billed: roundMoney(
        db.invoices
          .filter((i) => i.status !== 'void' && i.status !== 'draft')
          .reduce((s, i) => s + i.total_amount, 0)
      ),
      total_collected: roundMoney(
        db.invoices.filter((i) => i.status !== 'void').reduce((s, i) => s + i.amount_paid, 0)
      ),
      outstanding_ar: roundMoney(
        db.invoices
          .filter((i) => ['sent', 'partial', 'overdue'].includes(i.status))
          .reduce((s, i) => s + (i.total_amount - i.amount_paid), 0)
      ),
      overdue_ar: roundMoney(
        db.invoices
          .filter((i) => i.status === 'overdue')
          .reduce((s, i) => s + (i.total_amount - i.amount_paid), 0)
      ),
      overdue_invoices: db.invoices.filter((i) => i.status === 'overdue').length,
    };

    const projectKpis = {
      total_projects: db.projects.length,
      active_projects: db.projects.filter((p) => p.status === 'active').length,
      completed_projects: db.projects.filter((p) => p.status === 'completed').length,
      total_budget: roundMoney(db.projects.reduce((s, p) => s + p.budget, 0)),
    };

    const taskKpis = {
      total_tasks: db.tasks.length,
      done_tasks: db.tasks.filter((t) => t.status === 'done').length,
      active_tasks: db.tasks.filter((t) => t.status === 'in_progress').length,
      logged_hours: roundMoney(db.tasks.reduce((s, t) => s + t.logged_hours, 0)),
      estimated_hours: roundMoney(db.tasks.reduce((s, t) => s + t.estimated_hours, 0)),
    };

    const clientCount = {
      active_clients: db.clients.filter((c) => c.status === 'active').length,
    };

    const monthMap = new Map<string, { month: string; invoiced: number; collected: number }>();
    for (const inv of db.invoices) {
      const m = inv.issue_date.slice(0, 7);
      const curr = monthMap.get(m) || { month: m, invoiced: 0, collected: 0 };
      if (inv.status !== 'void' && inv.status !== 'draft') {
        curr.invoiced = roundMoney(curr.invoiced + inv.total_amount);
      }
      if (inv.status !== 'void') {
        curr.collected = roundMoney(curr.collected + inv.amount_paid);
      }
      monthMap.set(m, curr);
    }
    const monthlyRevenue = [...monthMap.values()].sort((a, b) => a.month.localeCompare(b.month));

    const statusMap = new Map<string, { status: string; count: number; amount: number }>();
    for (const inv of db.invoices) {
      const curr = statusMap.get(inv.status) || { status: inv.status, count: 0, amount: 0 };
      curr.count += 1;
      curr.amount = roundMoney(curr.amount + inv.total_amount);
      statusMap.set(inv.status, curr);
    }

    const activeProjects = db.projects.slice(0, 6).map((p) => {
      const ts = db.tasks.filter((t) => t.project_id === p.id);
      const ms = db.milestones.filter((m) => m.project_id === p.id);
      return {
        ...p,
        client_name: db.clients.find((c) => c.id === p.client_id)?.company_name,
        manager_name: db.users.find((u) => u.id === p.manager_id)?.name ?? null,
        total_tasks: ts.length,
        completed_tasks: ts.filter((t) => t.status === 'done').length,
        total_milestones: ms.length,
        completed_milestones: ms.filter((m) => m.status === 'completed').length,
      };
    });

    const upcomingMilestones = db.milestones
      .filter((m) => m.status !== 'completed')
      .sort((a, b) => a.due_date.localeCompare(b.due_date))
      .slice(0, 6)
      .map((m) => {
        const proj = db.projects.find((p) => p.id === m.project_id);
        const cl = proj ? db.clients.find((c) => c.id === proj.client_id) : null;
        return {
          ...m,
          project_name: proj?.name,
          project_code: proj?.code,
          client_name: cl?.company_name,
        };
      });

    return {
      role: user.role,
      kpis: { financialKpis, projectKpis, taskKpis, clientCount },
      monthlyRevenue,
      invoiceBreakdown: [...statusMap.values()],
      activeProjects,
      upcomingMilestones,
    } as T;
  }

  // ---- CLIENTS ----
  if (pathname === '/api/clients' && method === 'GET') {
    const user = requireUser(db);
    assertRole(user, ['admin', 'manager', 'member']);
    const search = (query.get('search') || '').trim().toLowerCase();
    const status = (query.get('status') || '').trim();

    return db.clients
      .filter((c) => {
        if (status && c.status !== status) return false;
        if (
          search &&
          !`${c.company_name} ${c.contact_name} ${c.industry}`.toLowerCase().includes(search)
        ) {
          return false;
        }
        return true;
      })
      .map((c) => {
        const cInvs = db.invoices.filter((i) => i.client_id === c.id);
        return {
          ...c,
          project_count: db.projects.filter((p) => p.client_id === c.id).length,
          total_billed: roundMoney(
            cInvs
              .filter((i) => i.status !== 'draft' && i.status !== 'void')
              .reduce((s, i) => s + i.total_amount, 0)
          ),
          total_paid: roundMoney(
            cInvs.filter((i) => i.status !== 'void').reduce((s, i) => s + i.amount_paid, 0)
          ),
        };
      }) as T;
  }

  const clientDetailMatch = pathname.match(/^\/api\/clients\/(\d+)$/);
  if (clientDetailMatch) {
    const id = Number(clientDetailMatch[1]);
    const user = requireUser(db);

    if (method === 'GET') {
      assertRole(user, ['admin', 'manager']);
      const client = db.clients.find((c) => c.id === id);
      if (!client) throw new ApiError(404, 'Client not found.');
      return {
        client,
        projects: db.projects.filter((p) => p.client_id === id),
        invoices: db.invoices.filter((i) => i.client_id === id),
      } as T;
    }

    if (method === 'PUT') {
      assertRole(user, ['admin', 'manager']);
      const idx = db.clients.findIndex((c) => c.id === id);
      if (idx === -1) throw new ApiError(404, 'Client not found.');
      db.clients[idx] = { ...db.clients[idx], ...body };
      appendAudit(db, user, 'CLIENT_UPDATED', 'client', id, db.clients[idx].company_name);
      saveDatabase(db);
      return db.clients[idx] as T;
    }

    if (method === 'DELETE') {
      assertRole(user, ['admin']);
      if (
        db.projects.some((p) => p.client_id === id) ||
        db.invoices.some((i) => i.client_id === id)
      ) {
        throw new ApiError(
          409,
          'Cannot delete a client with existing projects or invoices. Archive the client instead.'
        );
      }
      db.clients = db.clients.filter((c) => c.id !== id);
      appendAudit(db, user, 'CLIENT_DELETED', 'client', id, `Deleted client #${id}`);
      saveDatabase(db);
      return { ok: true } as T;
    }
  }

  if (pathname === '/api/clients' && method === 'POST') {
    const user = requireUser(db);
    assertRole(user, ['admin', 'manager']);
    const created = {
      id: db.nextIds.client++,
      company_name: String(body.company_name || '').trim(),
      industry: String(body.industry || '').trim(),
      contact_name: String(body.contact_name || '').trim(),
      contact_email: String(body.contact_email || '').trim(),
      contact_phone: String(body.contact_phone || '').trim(),
      billing_address: String(body.billing_address || '').trim(),
      tax_id: String(body.tax_id || '').trim(),
      payment_terms: Number(body.payment_terms ?? 30),
      status: body.status || 'active',
      notes: String(body.notes || ''),
      created_at: new Date().toISOString().slice(0, 10),
    };
    db.clients.push(created);
    appendAudit(db, user, 'CLIENT_CREATED', 'client', created.id, created.company_name);
    saveDatabase(db);
    return created as T;
  }

  // ---- PROJECTS & MILESTONES ----
  if (pathname === '/api/projects' && method === 'GET') {
    const user = requireUser(db);
    const search = (query.get('search') || '').trim().toLowerCase();
    const status = (query.get('status') || '').trim();

    return db.projects
      .filter((p) => {
        if (user.role === 'client' && p.client_id !== user.client_id) return false;
        if (user.role === 'member' && !hasMemberProjectAccess(db, user.id, p.id)) return false;
        if (status && p.status !== status) return false;
        const clName = db.clients.find((c) => c.id === p.client_id)?.company_name || '';
        if (
          search &&
          !`${p.name} ${p.code} ${clName}`.toLowerCase().includes(search)
        ) {
          return false;
        }
        return true;
      })
      .map((p) => {
        const ms = db.milestones.filter((m) => m.project_id === p.id);
        const ts = db.tasks.filter((t) => t.project_id === p.id);
        return {
          ...p,
          client_name: db.clients.find((c) => c.id === p.client_id)?.company_name,
          manager_name: db.users.find((u) => u.id === p.manager_id)?.name ?? null,
          team_name: db.teams.find((tm) => tm.id === p.team_id)?.name ?? null,
          total_milestones: ms.length,
          completed_milestones: ms.filter((m) => m.status === 'completed').length,
          total_tasks: ts.length,
          completed_tasks: ts.filter((t) => t.status === 'done').length,
          logged_hours: roundMoney(ts.reduce((s, t) => s + t.logged_hours, 0)),
          estimated_hours: roundMoney(ts.reduce((s, t) => s + t.estimated_hours, 0)),
        };
      }) as T;
  }

  const projectMatch = pathname.match(/^\/api\/projects\/(\d+)$/);
  if (projectMatch) {
    const id = Number(projectMatch[1]);
    const user = requireUser(db);

    if (method === 'GET') {
      const p = db.projects.find((item) => item.id === id);
      if (!p) throw new ApiError(404, 'Project not found.');
      if (user.role === 'client' && p.client_id !== user.client_id) {
        throw new ApiError(403, 'Access denied to this project.');
      }
      if (user.role === 'member' && !hasMemberProjectAccess(db, user.id, p.id)) {
        throw new ApiError(403, 'Access denied to this project.');
      }

      const milestones = db.milestones
        .filter((m) => m.project_id === id)
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((m) => {
          const inv = db.invoices.find((i) => i.id === m.invoice_id);
          return {
            ...m,
            invoice_number: inv?.invoice_number ?? null,
            invoice_status: inv?.status ?? null,
          };
        });

      const tasks = db.tasks
        .filter((t) => t.project_id === id)
        .map((t) => {
          const assignee = db.users.find((u) => u.id === t.assignee_id);
          const ms = db.milestones.find((m) => m.id === t.milestone_id);
          return {
            ...t,
            assignee_name: assignee?.name ?? null,
            assignee_avatar: assignee?.avatar_url ?? null,
            milestone_title: ms?.title ?? null,
          };
        });

      const invoices =
        user.role === 'member'
          ? []
          : db.invoices.filter(
              (i) => i.project_id === id && (user.role !== 'client' || i.status !== 'draft')
            );

      return {
        project: {
          ...p,
          client_name: db.clients.find((c) => c.id === p.client_id)?.company_name,
          manager_name: db.users.find((u) => u.id === p.manager_id)?.name ?? null,
          team_name: db.teams.find((tm) => tm.id === p.team_id)?.name ?? null,
        },
        milestones,
        tasks,
        invoices,
      } as T;
    }

    if (method === 'PUT') {
      assertRole(user, ['admin', 'manager']);
      const idx = db.projects.findIndex((p) => p.id === id);
      if (idx === -1) throw new ApiError(404, 'Project not found.');
      db.projects[idx] = {
        ...db.projects[idx],
        ...body,
        code: body.code || db.projects[idx].code,
      };
      appendAudit(db, user, 'PROJECT_UPDATED', 'project', id, db.projects[idx].name);
      saveDatabase(db);
      return db.projects[idx] as T;
    }

    if (method === 'DELETE') {
      assertRole(user, ['admin']);
      db.projects = db.projects.filter((p) => p.id !== id);
      db.milestones = db.milestones.filter((m) => m.project_id !== id);
      db.tasks = db.tasks.filter((t) => t.project_id !== id);
      appendAudit(db, user, 'PROJECT_DELETED', 'project', id, `Deleted project #${id}`);
      saveDatabase(db);
      return { ok: true } as T;
    }
  }

  if (pathname === '/api/projects' && method === 'POST') {
    const user = requireUser(db);
    assertRole(user, ['admin', 'manager']);
    const id = db.nextIds.project++;
    const code =
      String(body.code || '').trim() ||
      `NX-${new Date().getFullYear()}-${String(id).padStart(2, '0')}`;
    const created = {
      id,
      code,
      name: String(body.name || '').trim(),
      description: String(body.description || ''),
      client_id: Number(body.client_id),
      manager_id: body.manager_id ? Number(body.manager_id) : user.id,
      team_id: body.team_id ? Number(body.team_id) : null,
      status: body.status || 'planning',
      priority: body.priority || 'medium',
      budget: Number(body.budget ?? 0),
      billing_type: body.billing_type || 'fixed',
      start_date: body.start_date,
      due_date: body.due_date,
    };
    db.projects.push(created);
    appendAudit(db, user, 'PROJECT_CREATED', 'project', id, `${code} · ${created.name}`);
    saveDatabase(db);
    return created as T;
  }

  if (pathname === '/api/milestones' && method === 'POST') {
    const user = requireUser(db);
    assertRole(user, ['admin', 'manager']);
    const created = {
      id: db.nextIds.milestone++,
      project_id: Number(body.project_id),
      title: String(body.title || '').trim(),
      description: String(body.description || ''),
      due_date: body.due_date,
      status: body.status || 'pending',
      billing_amount: Number(body.billing_amount ?? 0),
      invoice_id: null,
      sort_order: Number(body.sort_order ?? 1),
    };
    db.milestones.push(created);
    appendAudit(db, user, 'MILESTONE_CREATED', 'milestone', created.id, created.title);
    saveDatabase(db);
    return created as T;
  }

  const msInvoiceMatch = pathname.match(/^\/api\/milestones\/(\d+)\/invoice$/);
  if (msInvoiceMatch && method === 'POST') {
    const id = Number(msInvoiceMatch[1]);
    const user = requireUser(db);
    assertRole(user, ['admin', 'manager']);
    const ms = db.milestones.find((m) => m.id === id);
    if (!ms) throw new ApiError(404, 'Milestone not found.');
    if (ms.invoice_id) throw new ApiError(409, 'This milestone is already linked to an invoice.');
    if (ms.billing_amount <= 0) throw new ApiError(400, 'Milestone must have a positive billing amount.');

    const proj = db.projects.find((p) => p.id === ms.project_id);
    if (!proj) throw new ApiError(404, 'Linked project not found.');
    const client = db.clients.find((c) => c.id === proj.client_id);

    const taxRate = Number(db.settings.default_tax_rate || 0);
    const terms = Number(client?.payment_terms || db.settings.default_payment_terms || 30);
    const issueDate = new Date().toISOString().slice(0, 10);
    const dueDate = new Date(Date.now() + terms * 86400000).toISOString().slice(0, 10);

    const subtotal = roundMoney(ms.billing_amount);
    const taxAmount = roundMoney((subtotal * taxRate) / 100);
    const totalAmount = roundMoney(subtotal + taxAmount);

    const invId = db.nextIds.invoice++;
    const invNumber = `${db.settings.invoice_prefix || 'NX-INV'}-${new Date().getFullYear()}-${100 + invId}`;

    const invoice = {
      id: invId,
      invoice_number: invNumber,
      client_id: proj.client_id,
      project_id: proj.id,
      issue_date: issueDate,
      due_date: dueDate,
      status: 'sent' as const,
      subtotal,
      tax_rate: taxRate,
      tax_amount: taxAmount,
      discount_amount: 0,
      total_amount: totalAmount,
      amount_paid: 0,
      notes: `Milestone billing for ${proj.name}: ${ms.title}`,
    };

    db.invoices.unshift(invoice);
    db.invoiceItems.push({
      id: db.nextIds.invoiceItem++,
      invoice_id: invId,
      description: `${ms.title} (${proj.name})`,
      quantity: 1,
      unit_price: subtotal,
      line_total: subtotal,
      milestone_id: ms.id,
    });
    ms.invoice_id = invId;
    appendAudit(db, user, 'INVOICE_GENERATED_FROM_MILESTONE', 'invoice', invId, invNumber);
    saveDatabase(db);
    return invoice as T;
  }

  const msMatch = pathname.match(/^\/api\/milestones\/(\d+)$/);
  if (msMatch) {
    const id = Number(msMatch[1]);
    const user = requireUser(db);
    assertRole(user, ['admin', 'manager']);
    if (method === 'PUT') {
      const idx = db.milestones.findIndex((m) => m.id === id);
      if (idx === -1) throw new ApiError(404, 'Milestone not found.');
      db.milestones[idx] = { ...db.milestones[idx], ...body };
      appendAudit(db, user, 'MILESTONE_UPDATED', 'milestone', id, db.milestones[idx].title);
      saveDatabase(db);
      return db.milestones[idx] as T;
    }
    if (method === 'DELETE') {
      db.milestones = db.milestones.filter((m) => m.id !== id);
      appendAudit(db, user, 'MILESTONE_DELETED', 'milestone', id, `Deleted milestone #${id}`);
      saveDatabase(db);
      return { ok: true } as T;
    }
  }

  // ---- TASKS ----
  if (pathname === '/api/tasks' && method === 'GET') {
    const user = requireUser(db);
    if (user.role === 'client') throw new ApiError(403, 'Clients cannot view internal tasks.');

    const projectId = Number(query.get('projectId') || 0);
    const assigneeId = Number(query.get('assigneeId') || 0);
    const status = (query.get('status') || '').trim();
    const search = (query.get('search') || '').trim().toLowerCase();

    return db.tasks
      .filter((t) => {
        if (
          user.role === 'member' &&
          t.assignee_id !== user.id &&
          !hasMemberProjectAccess(db, user.id, t.project_id)
        ) {
          return false;
        }
        if (projectId && t.project_id !== projectId) return false;
        if (assigneeId && t.assignee_id !== assigneeId) return false;
        if (status && t.status !== status) return false;
        const proj = db.projects.find((p) => p.id === t.project_id);
        if (
          search &&
          !`${t.title} ${proj?.name || ''} ${proj?.code || ''}`.toLowerCase().includes(search)
        ) {
          return false;
        }
        return true;
      })
      .map((t) => {
        const proj = db.projects.find((p) => p.id === t.project_id);
        const ms = db.milestones.find((m) => m.id === t.milestone_id);
        const assignee = db.users.find((u) => u.id === t.assignee_id);
        return {
          ...t,
          project_name: proj?.name,
          project_code: proj?.code,
          milestone_title: ms?.title ?? null,
          assignee_name: assignee?.name ?? null,
          assignee_avatar: assignee?.avatar_url ?? null,
        };
      }) as T;
  }

  if (pathname === '/api/tasks' && method === 'POST') {
    const user = requireUser(db);
    assertRole(user, ['admin', 'manager', 'member']);
    const created = {
      id: db.nextIds.task++,
      project_id: Number(body.project_id),
      milestone_id: body.milestone_id ? Number(body.milestone_id) : null,
      assignee_id: body.assignee_id ? Number(body.assignee_id) : user.id,
      title: String(body.title || '').trim(),
      description: String(body.description || ''),
      status: body.status || 'todo',
      priority: body.priority || 'medium',
      estimated_hours: Number(body.estimated_hours ?? 0),
      logged_hours: Number(body.logged_hours ?? 0),
      due_date: body.due_date,
    };
    db.tasks.push(created);
    appendAudit(db, user, 'TASK_CREATED', 'task', created.id, created.title);
    saveDatabase(db);
    return created as T;
  }

  const taskMatch = pathname.match(/^\/api\/tasks\/(\d+)$/);
  if (taskMatch) {
    const id = Number(taskMatch[1]);
    const user = requireUser(db);
    if (method === 'PUT') {
      assertRole(user, ['admin', 'manager', 'member']);
      const idx = db.tasks.findIndex((t) => t.id === id);
      if (idx === -1) throw new ApiError(404, 'Task not found.');
      db.tasks[idx] = { ...db.tasks[idx], ...body };
      appendAudit(db, user, 'TASK_UPDATED', 'task', id, `${db.tasks[idx].title} -> ${db.tasks[idx].status}`);
      saveDatabase(db);
      return db.tasks[idx] as T;
    }
    if (method === 'DELETE') {
      assertRole(user, ['admin', 'manager']);
      db.tasks = db.tasks.filter((t) => t.id !== id);
      appendAudit(db, user, 'TASK_DELETED', 'task', id, `Deleted task #${id}`);
      saveDatabase(db);
      return { ok: true } as T;
    }
  }

  // ---- INVOICES & PAYMENTS ----
  if (pathname === '/api/invoices' && method === 'GET') {
    refreshOverdue(db);
    const user = requireUser(db);
    assertRole(user, ['admin', 'manager', 'client']);
    const status = (query.get('status') || '').trim();
    const search = (query.get('search') || '').trim().toLowerCase();

    return db.invoices
      .filter((i) => {
        if (user.role === 'client' && (i.client_id !== user.client_id || i.status === 'draft')) {
          return false;
        }
        if (status && i.status !== status) return false;
        const cl = db.clients.find((c) => c.id === i.client_id);
        const pr = db.projects.find((p) => p.id === i.project_id);
        if (
          search &&
          !`${i.invoice_number} ${cl?.company_name || ''} ${pr?.name || ''}`
            .toLowerCase()
            .includes(search)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.issue_date.localeCompare(a.issue_date))
      .map((i) => {
        const cl = db.clients.find((c) => c.id === i.client_id);
        const pr = db.projects.find((p) => p.id === i.project_id);
        return {
          ...i,
          client_name: cl?.company_name,
          client_contact: cl?.contact_name,
          client_email: cl?.contact_email,
          project_name: pr?.name ?? null,
          project_code: pr?.code ?? null,
        };
      }) as T;
  }

  const invPayMatch = pathname.match(/^\/api\/invoices\/(\d+)\/payments$/);
  if (invPayMatch && method === 'POST') {
    const id = Number(invPayMatch[1]);
    const user = requireUser(db);
    assertRole(user, ['admin', 'manager', 'client']);
    const inv = db.invoices.find((i) => i.id === id);
    if (!inv) throw new ApiError(404, 'Invoice not found.');
    if (user.role === 'client' && inv.client_id !== user.client_id) {
      throw new ApiError(403, 'Access denied.');
    }
    if (inv.status === 'paid' || inv.status === 'void' || inv.status === 'draft') {
      throw new ApiError(400, `Cannot record payment on a ${inv.status} invoice.`);
    }

    const amount = roundMoney(Number(body.amount));
    const remaining = roundMoney(inv.total_amount - inv.amount_paid);
    if (amount <= 0 || amount > remaining + 0.01) {
      throw new ApiError(400, `Payment must be between $0.01 and $${remaining.toFixed(2)}.`);
    }

    const payment = {
      id: db.nextIds.payment++,
      invoice_id: id,
      amount,
      payment_date: body.payment_date,
      method: body.method,
      reference: String(body.reference || ''),
      recorded_by_name: user.name,
      notes: String(body.notes || ''),
    };
    db.payments.unshift(payment);
    inv.amount_paid = roundMoney(inv.amount_paid + amount);
    inv.status =
      inv.amount_paid >= inv.total_amount - 0.01
        ? 'paid'
        : inv.due_date < new Date().toISOString().slice(0, 10)
          ? 'overdue'
          : 'partial';

    appendAudit(db, user, 'PAYMENT_RECORDED', 'payment', payment.id, `${inv.invoice_number}: $${amount.toFixed(2)}`);
    saveDatabase(db);
    return { invoice: inv, payment } as T;
  }

  const invStatusMatch = pathname.match(/^\/api\/invoices\/(\d+)\/status$/);
  if (invStatusMatch && method === 'PATCH') {
    const id = Number(invStatusMatch[1]);
    const user = requireUser(db);
    assertRole(user, ['admin', 'manager']);
    const inv = db.invoices.find((i) => i.id === id);
    if (!inv) throw new ApiError(404, 'Invoice not found.');
    inv.status = body.status;
    appendAudit(db, user, 'INVOICE_STATUS_UPDATED', 'invoice', id, `${inv.invoice_number} -> ${body.status}`);
    saveDatabase(db);
    return inv as T;
  }

  const invMatch = pathname.match(/^\/api\/invoices\/(\d+)$/);
  if (invMatch && method === 'GET') {
    refreshOverdue(db);
    const id = Number(invMatch[1]);
    const user = requireUser(db);
    assertRole(user, ['admin', 'manager', 'client']);
    const inv = db.invoices.find((i) => i.id === id);
    if (!inv) throw new ApiError(404, 'Invoice not found.');
    if (user.role === 'client' && (inv.client_id !== user.client_id || inv.status === 'draft')) {
      throw new ApiError(403, 'Access denied.');
    }
    const cl = db.clients.find((c) => c.id === inv.client_id);
    const pr = db.projects.find((p) => p.id === inv.project_id);
    return {
      invoice: {
        ...inv,
        client_name: cl?.company_name,
        client_contact: cl?.contact_name,
        client_email: cl?.contact_email,
        client_address: cl?.billing_address,
        client_tax_id: cl?.tax_id,
        project_name: pr?.name ?? null,
        project_code: pr?.code ?? null,
      },
      items: db.invoiceItems.filter((it) => it.invoice_id === id),
      payments: db.payments.filter((p) => p.invoice_id === id),
      issuer: db.settings,
    } as T;
  }

  if (pathname === '/api/invoices' && method === 'POST') {
    const user = requireUser(db);
    assertRole(user, ['admin', 'manager']);
    const id = db.nextIds.invoice++;
    const invoice_number = `${db.settings.invoice_prefix || 'NX-INV'}-${new Date().getFullYear()}-${100 + id}`;

    const itemsInput = Array.isArray(body.items) ? body.items : [];
    const subtotal = roundMoney(
      itemsInput.reduce((s: number, it: any) => s + Number(it.quantity) * Number(it.unit_price), 0)
    );
    const discount_amount = roundMoney(Number(body.discount_amount ?? 0));
    const tax_rate = Number(body.tax_rate ?? 0);
    const taxable = Math.max(0, roundMoney(subtotal - discount_amount));
    const tax_amount = roundMoney((taxable * tax_rate) / 100);
    const total_amount = roundMoney(taxable + tax_amount);

    const created = {
      id,
      invoice_number,
      client_id: Number(body.client_id),
      project_id: body.project_id ? Number(body.project_id) : null,
      issue_date: body.issue_date,
      due_date: body.due_date,
      status: body.status || 'sent',
      subtotal,
      tax_rate,
      tax_amount,
      discount_amount,
      total_amount,
      amount_paid: 0,
      notes: String(body.notes || ''),
    };
    db.invoices.unshift(created);
    for (const it of itemsInput) {
      const lineTotal = roundMoney(Number(it.quantity) * Number(it.unit_price));
      db.invoiceItems.push({
        id: db.nextIds.invoiceItem++,
        invoice_id: id,
        description: String(it.description),
        quantity: Number(it.quantity),
        unit_price: Number(it.unit_price),
        line_total: lineTotal,
        milestone_id: it.milestone_id ? Number(it.milestone_id) : null,
      });
      if (it.milestone_id) {
        const ms = db.milestones.find((m) => m.id === Number(it.milestone_id));
        if (ms) ms.invoice_id = id;
      }
    }
    appendAudit(db, user, 'INVOICE_CREATED', 'invoice', id, `${invoice_number} ($${total_amount.toFixed(2)})`);
    saveDatabase(db);
    return created as T;
  }

  // ---- REPORTS ----
  if (pathname === '/api/reports/summary' && method === 'GET') {
    refreshOverdue(db);
    const user = requireUser(db);
    assertRole(user, ['admin', 'manager']);

    const startDate = query.get('startDate') || '';
    const endDate = query.get('endDate') || '';
    const clientId = Number(query.get('clientId') || 0);
    const projectId = Number(query.get('projectId') || 0);
    const status = query.get('status') || '';

    const filteredInvoices = db.invoices.filter((i) => {
      if (i.status === 'void') return false;
      if (startDate && i.issue_date < startDate) return false;
      if (endDate && i.issue_date > endDate) return false;
      if (clientId && i.client_id !== clientId) return false;
      if (projectId && i.project_id !== projectId) return false;
      if (status && i.status !== status) return false;
      return true;
    });

    const totals = {
      invoice_count: filteredInvoices.length,
      total_invoiced: roundMoney(
        filteredInvoices.filter((i) => i.status !== 'draft').reduce((s, i) => s + i.total_amount, 0)
      ),
      total_collected: roundMoney(filteredInvoices.reduce((s, i) => s + i.amount_paid, 0)),
      total_outstanding: roundMoney(
        filteredInvoices
          .filter((i) => ['sent', 'partial', 'overdue'].includes(i.status))
          .reduce((s, i) => s + (i.total_amount - i.amount_paid), 0)
      ),
      total_overdue: roundMoney(
        filteredInvoices
          .filter((i) => i.status === 'overdue')
          .reduce((s, i) => s + (i.total_amount - i.amount_paid), 0)
      ),
      total_tax: roundMoney(
        filteredInvoices.filter((i) => i.status !== 'draft').reduce((s, i) => s + i.tax_amount, 0)
      ),
    };

    const monthMap = new Map<string, { period: string; invoice_count: number; invoiced: number; collected: number }>();
    for (const i of filteredInvoices) {
      const period = i.issue_date.slice(0, 7);
      const curr = monthMap.get(period) || { period, invoice_count: 0, invoiced: 0, collected: 0 };
      curr.invoice_count += 1;
      if (i.status !== 'draft') curr.invoiced = roundMoney(curr.invoiced + i.total_amount);
      curr.collected = roundMoney(curr.collected + i.amount_paid);
      monthMap.set(period, curr);
    }

    const byClient = db.clients
      .filter((c) => !clientId || c.id === clientId)
      .map((c) => {
        const cInvs = filteredInvoices.filter((i) => i.client_id === c.id);
        return {
          client_id: c.id,
          company_name: c.company_name,
          industry: c.industry,
          invoice_count: cInvs.length,
          invoiced: roundMoney(
            cInvs.filter((i) => i.status !== 'draft').reduce((s, i) => s + i.total_amount, 0)
          ),
          collected: roundMoney(cInvs.reduce((s, i) => s + i.amount_paid, 0)),
          outstanding: roundMoney(
            cInvs
              .filter((i) => ['sent', 'partial', 'overdue'].includes(i.status))
              .reduce((s, i) => s + (i.total_amount - i.amount_paid), 0)
          ),
        };
      })
      .sort((a, b) => b.invoiced - a.invoiced);

    const projectHealth = db.projects
      .filter((p) => (!clientId || p.client_id === clientId) && (!projectId || p.id === projectId))
      .map((p) => {
        const ts = db.tasks.filter((t) => t.project_id === p.id);
        const pInvs = db.invoices.filter(
          (i) => i.project_id === p.id && i.status !== 'draft' && i.status !== 'void'
        );
        return {
          id: p.id,
          code: p.code,
          name: p.name,
          status: p.status,
          budget: p.budget,
          client_name: db.clients.find((c) => c.id === p.client_id)?.company_name,
          billed_amount: roundMoney(pInvs.reduce((s, i) => s + i.total_amount, 0)),
          estimated_hours: roundMoney(ts.reduce((s, t) => s + t.estimated_hours, 0)),
          logged_hours: roundMoney(ts.reduce((s, t) => s + t.logged_hours, 0)),
          total_tasks: ts.length,
          completed_tasks: ts.filter((t) => t.status === 'done').length,
        };
      });

    const teamUtilization = db.users
      .filter((u) => u.role !== 'client' && u.status === 'active')
      .map((u) => {
        const ts = db.tasks.filter((t) => t.assignee_id === u.id);
        const logged = roundMoney(ts.reduce((s, t) => s + t.logged_hours, 0));
        return {
          id: u.id,
          name: u.name,
          role: u.role,
          title: u.title,
          hourly_rate: u.hourly_rate,
          assigned_tasks: ts.length,
          completed_tasks: ts.filter((t) => t.status === 'done').length,
          estimated_hours: roundMoney(ts.reduce((s, t) => s + t.estimated_hours, 0)),
          logged_hours: logged,
          billable_value: roundMoney(logged * u.hourly_rate),
        };
      });

    return {
      totals,
      byMonth: [...monthMap.values()].sort((a, b) => a.period.localeCompare(b.period)),
      byClient,
      projectHealth,
      teamUtilization,
    } as T;
  }

  // ---- TEAMS ----
  if (pathname === '/api/teams' && method === 'GET') {
    const user = requireUser(db);
    assertRole(user, ['admin', 'manager', 'member']);
    return db.teams.map((tm) => ({
      ...tm,
      lead_name: db.users.find((u) => u.id === tm.lead_user_id)?.name ?? null,
      members: tm.members
        .map((m) => {
          const u = db.users.find((usr) => usr.id === m.user_id);
          if (!u) return null;
          return {
            team_id: tm.id,
            user_id: m.user_id,
            capacity_pct: m.capacity_pct,
            name: u.name,
            email: u.email,
            role: u.role,
            title: u.title,
            avatar_url: u.avatar_url,
          };
        })
        .filter(Boolean),
    })) as T;
  }

  if (pathname === '/api/teams' && method === 'POST') {
    const user = requireUser(db);
    assertRole(user, ['admin', 'manager']);
    const created = {
      id: db.nextIds.team++,
      name: String(body.name || '').trim(),
      department: String(body.department || '').trim(),
      lead_user_id: body.lead_user_id ? Number(body.lead_user_id) : null,
      description: String(body.description || ''),
      members: Array.isArray(body.members) ? body.members : [],
    };
    db.teams.push(created);
    appendAudit(db, user, 'TEAM_CREATED', 'team', created.id, created.name);
    saveDatabase(db);
    return created as T;
  }

  const teamMatch = pathname.match(/^\/api\/teams\/(\d+)$/);
  if (teamMatch && method === 'PUT') {
    const id = Number(teamMatch[1]);
    const user = requireUser(db);
    assertRole(user, ['admin', 'manager']);
    const idx = db.teams.findIndex((t) => t.id === id);
    if (idx === -1) throw new ApiError(404, 'Team not found.');
    db.teams[idx] = { ...db.teams[idx], ...body };
    appendAudit(db, user, 'TEAM_UPDATED', 'team', id, db.teams[idx].name);
    saveDatabase(db);
    return db.teams[idx] as T;
  }

  // ---- DIRECTORY & ADMIN ----
  if (pathname === '/api/users/directory' && method === 'GET') {
    const user = requireUser(db);
    assertRole(user, ['admin', 'manager', 'member']);
    return db.users.filter((u) => u.status === 'active').map(sanitizeUser) as T;
  }

  if (pathname === '/api/admin/users' && method === 'GET') {
    const user = requireUser(db);
    assertRole(user, ['admin']);
    return db.users.map((u) => ({
      ...sanitizeUser(u),
      client_name: db.clients.find((c) => c.id === u.client_id)?.company_name ?? null,
    })) as T;
  }

  if (pathname === '/api/admin/users' && method === 'POST') {
    const user = requireUser(db);
    assertRole(user, ['admin']);
    const email = String(body.email || '').trim().toLowerCase();
    if (db.users.some((u) => u.email.toLowerCase() === email)) {
      throw new ApiError(409, 'A user with this email already exists.');
    }
    const created: StoredUser = {
      id: db.nextIds.user++,
      name: String(body.name || '').trim(),
      email,
      passcode: body.password ? String(body.password) : undefined,
      role: body.role,
      title: String(body.title || ''),
      avatar_url: null,
      client_id: body.role === 'client' ? Number(body.client_id) : null,
      hourly_rate: Number(body.hourly_rate ?? 125),
      status: body.status || 'active',
      created_at: new Date().toISOString().slice(0, 10),
    };
    db.users.push(created);
    appendAudit(db, user, 'USER_CREATED', 'user', created.id, `${email} (${created.role})`);
    saveDatabase(db);
    return sanitizeUser(created) as T;
  }

  const adminUserMatch = pathname.match(/^\/api\/admin\/users\/(\d+)$/);
  if (adminUserMatch && method === 'PUT') {
    const id = Number(adminUserMatch[1]);
    const user = requireUser(db);
    assertRole(user, ['admin']);
    const idx = db.users.findIndex((u) => u.id === id);
    if (idx === -1) throw new ApiError(404, 'User not found.');
    const prev = db.users[idx];
    const nextRole = body.role ?? prev.role;
    const nextStatus = body.status ?? prev.status;

    if (prev.role === 'admin' && (nextRole !== 'admin' || nextStatus === 'inactive')) {
      const otherAdmins = db.users.filter(
        (u) => u.id !== id && u.role === 'admin' && u.status === 'active'
      );
      if (otherAdmins.length === 0) {
        throw new ApiError(400, 'At least one active administrator account must remain.');
      }
    }

    db.users[idx] = {
      ...prev,
      name: body.name ?? prev.name,
      email: (body.email ?? prev.email).toLowerCase(),
      passcode: body.password ? String(body.password) : prev.passcode,
      role: nextRole,
      title: body.title ?? prev.title,
      client_id: nextRole === 'client' ? Number(body.client_id ?? prev.client_id) : null,
      hourly_rate: body.hourly_rate ?? prev.hourly_rate,
      status: nextStatus,
    };
    appendAudit(db, user, 'USER_UPDATED', 'user', id, db.users[idx].email);
    saveDatabase(db);
    return sanitizeUser(db.users[idx]) as T;
  }

  if (pathname === '/api/admin/settings') {
    const user = requireUser(db);
    assertRole(user, ['admin']);
    if (method === 'GET') return db.settings as T;
    if (method === 'PUT') {
      db.settings = { ...db.settings, ...body };
      appendAudit(db, user, 'SETTINGS_UPDATED', 'system', null, 'System settings updated');
      saveDatabase(db);
      return db.settings as T;
    }
  }

  if (pathname === '/api/admin/audit-logs' && method === 'GET') {
    const user = requireUser(db);
    assertRole(user, ['admin']);
    return db.auditLogs as T;
  }

  if (pathname === '/api/admin/reset' && method === 'POST') {
    const user = requireUser(db);
    assertRole(user, ['admin']);
    resetDatabase();
    return { ok: true } as T;
  }

  throw new ApiError(404, `Unhandled route: ${method} ${pathname}`);
}

export function formatCurrency(amount: number | null | undefined, currency = 'USD'): string {
  const value = typeof amount === 'number' && Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr.includes('T') ? dateStr : `${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(d);
}

export function csvSafeCell(raw: unknown): string {
  const s = String(raw ?? '');
  const trimmed = s.replace(/\r?\n/g, ' ');
  const neutralized = /^[=+\-@\t\r]/.test(trimmed) ? `'${trimmed}` : trimmed;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export function downloadCsv(filename: string, headers: string[], rows: Array<Array<unknown>>): void {
  const lines = [
    headers.map(csvSafeCell).join(','),
    ...rows.map((r) => r.map(csvSafeCell).join(',')),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
