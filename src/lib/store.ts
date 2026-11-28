import type {
  AuditLog,
  Client,
  Invoice,
  InvoiceItem,
  Milestone,
  Payment,
  Project,
  SystemSettings,
  Task,
  Team,
  User,
} from '../types.ts';

export interface StoredUser extends User {
  passcode?: string;
}

export interface NexusDatabase {
  users: StoredUser[];
  clients: Client[];
  teams: Array<{
    id: number;
    name: string;
    department: string;
    lead_user_id: number | null;
    description: string;
    members: Array<{ user_id: number; capacity_pct: number }>;
  }>;
  projects: Project[];
  milestones: Milestone[];
  tasks: Task[];
  invoices: Invoice[];
  invoiceItems: InvoiceItem[];
  payments: Payment[];
  settings: SystemSettings;
  auditLogs: AuditLog[];
  nextIds: {
    user: number;
    client: number;
    team: number;
    project: number;
    milestone: number;
    task: number;
    invoice: number;
    invoiceItem: number;
    payment: number;
    audit: number;
  };
}

const STORAGE_KEY = 'nexus_ops_frontend_store_v1';

export function createInitialDatabase(): NexusDatabase {
  const users: StoredUser[] = [
    {
      id: 1,
      name: 'Jordan Blake',
      email: 'admin@nexusops.io',
      role: 'admin',
      title: 'Operations Director',
      avatar_url: '/src/assets/images/avatar_admin_director_1795841095799.jpg',
      client_id: null,
      hourly_rate: 185,
      status: 'active',
      created_at: '2026-06-01',
    },
    {
      id: 2,
      name: 'Elena Rostova',
      email: 'manager@nexusops.io',
      role: 'manager',
      title: 'Delivery Operations Manager',
      avatar_url: '/src/assets/images/avatar_project_manager_1795841095896.jpg',
      client_id: null,
      hourly_rate: 165,
      status: 'active',
      created_at: '2026-06-01',
    },
    {
      id: 3,
      name: 'Marcus Chen',
      email: 'engineer@nexusops.io',
      role: 'member',
      title: 'Principal Systems Engineer',
      avatar_url: '/src/assets/images/avatar_senior_engineer_1795841096560.jpg',
      client_id: null,
      hourly_rate: 145,
      status: 'active',
      created_at: '2026-06-01',
    },
    {
      id: 4,
      name: 'Claire Vance',
      email: 'client@meridianlabs.com',
      role: 'client',
      title: 'VP of Operations, Meridian BioLabs',
      avatar_url: '/src/assets/images/avatar_client_exec_1795841096813.jpg',
      client_id: 1,
      hourly_rate: 0,
      status: 'active',
      created_at: '2026-06-01',
    },
  ];

  const clients: Client[] = [
    {
      id: 1,
      company_name: 'Meridian BioLabs',
      industry: 'Biotechnology',
      contact_name: 'Claire Vance',
      contact_email: 'client@meridianlabs.com',
      contact_phone: '+1 (617) 555-0184',
      billing_address: '210 Broadway, Floor 6, Cambridge, MA 02139',
      tax_id: 'US-EIN 47-2198341',
      payment_terms: 30,
      status: 'active',
      notes: 'Enterprise laboratory telemetry & compliance portal retainer.',
      created_at: '2026-06-15',
    },
    {
      id: 2,
      company_name: 'Northstar Logistics Group',
      industry: 'Supply Chain & Freight',
      contact_name: 'David Kowalski',
      contact_email: 'dkowalski@northstarfreight.com',
      contact_phone: '+1 (312) 555-0142',
      billing_address: '400 N Michigan Ave, Suite 1200, Chicago, IL 60611',
      tax_id: 'US-EIN 36-8910423',
      payment_terms: 30,
      status: 'active',
      notes: 'Multi-region fleet dispatch & automated EDI billing workflows.',
      created_at: '2026-07-02',
    },
    {
      id: 3,
      company_name: 'Kestrel Financial Partners',
      industry: 'Asset Management',
      contact_name: 'Nadia Okafor',
      contact_email: 'n.okafor@kestrelfp.com',
      contact_phone: '+1 (212) 555-0199',
      billing_address: '100 Wall Street, Suite 2100, New York, NY 10005',
      tax_id: 'US-EIN 13-5520912',
      payment_terms: 15,
      status: 'active',
      notes: 'SOC2 audit workflow automation and investor reporting suite.',
      created_at: '2026-05-20',
    },
    {
      id: 4,
      company_name: 'Solstice Grid Energy',
      industry: 'Clean Infrastructure',
      contact_name: 'Henrik Lindqvist',
      contact_email: 'henrik@solsticegrid.io',
      contact_phone: '+1 (512) 555-0167',
      billing_address: '600 Congress Ave, Suite 1400, Austin, TX 78701',
      tax_id: 'US-EIN 74-9012388',
      payment_terms: 30,
      status: 'onboarding',
      notes: 'Grid storage SCADA onboarding and field operations portal.',
      created_at: '2026-10-18',
    },
  ];

  const teams: NexusDatabase['teams'] = [
    {
      id: 1,
      name: 'Platform Engineering',
      department: 'Engineering',
      lead_user_id: 3,
      description: 'Core cloud architecture, API integrations, and security hardening.',
      members: [{ user_id: 3, capacity_pct: 85 }],
    },
    {
      id: 2,
      name: 'Enterprise Delivery',
      department: 'Operations',
      lead_user_id: 2,
      description: 'Client onboarding, workflow governance, and milestone QA.',
      members: [
        { user_id: 2, capacity_pct: 90 },
        { user_id: 3, capacity_pct: 15 },
      ],
    },
    {
      id: 3,
      name: 'Financial Systems',
      department: 'Finance & BI',
      lead_user_id: 1,
      description: 'Automated invoicing, reconciliation ledgers, and executive analytics.',
      members: [{ user_id: 1, capacity_pct: 60 }],
    },
  ];

  const projects: Project[] = [
    {
      id: 1,
      code: 'NX-2026-01',
      name: 'Meridian Telemetry & Audit Portal',
      description:
        'Real-time lab instrument telemetry, compliance sign-offs, and automated regulatory packet export.',
      client_id: 1,
      manager_id: 2,
      team_id: 1,
      status: 'active',
      priority: 'high',
      budget: 68000,
      billing_type: 'fixed',
      start_date: '2026-09-01',
      due_date: '2027-01-15',
    },
    {
      id: 2,
      code: 'NX-2026-02',
      name: 'Northstar Fleet EDI & Billing Engine',
      description:
        'Automated carrier settlement workflows, customs manifests, and multi-warehouse cost allocation.',
      client_id: 2,
      manager_id: 2,
      team_id: 2,
      status: 'active',
      priority: 'critical',
      budget: 92000,
      billing_type: 'fixed',
      start_date: '2026-08-15',
      due_date: '2026-12-20',
    },
    {
      id: 3,
      code: 'NX-2026-03',
      name: 'Kestrel Investor Ledger & SOC2 Vault',
      description: 'Quarterly LP distribution reporting and immutable access audit pipelines.',
      client_id: 3,
      manager_id: 1,
      team_id: 3,
      status: 'completed',
      priority: 'medium',
      budget: 45000,
      billing_type: 'fixed',
      start_date: '2026-06-01',
      due_date: '2026-10-15',
    },
    {
      id: 4,
      code: 'NX-2026-04',
      name: 'Solstice Field Dispatch Integration',
      description:
        'Substation maintenance ticketing, SLA escalation rules, and technician timecards.',
      client_id: 4,
      manager_id: 2,
      team_id: 1,
      status: 'planning',
      priority: 'medium',
      budget: 54000,
      billing_type: 'hourly',
      start_date: '2026-11-15',
      due_date: '2027-03-01',
    },
    {
      id: 5,
      code: 'NX-2026-05',
      name: 'Meridian Cloud Reliability Retainer',
      description: 'Ongoing SRE coverage, query tuning, and quarterly security reviews.',
      client_id: 1,
      manager_id: 2,
      team_id: 1,
      status: 'active',
      priority: 'low',
      budget: 24000,
      billing_type: 'retainer',
      start_date: '2026-10-01',
      due_date: '2027-03-31',
    },
  ];

  const invoices: Invoice[] = [
    {
      id: 1,
      invoice_number: 'NX-INV-2026-101',
      client_id: 3,
      project_id: 3,
      issue_date: '2026-08-05',
      due_date: '2026-08-20',
      status: 'paid',
      subtotal: 22500,
      tax_rate: 8.5,
      tax_amount: 1912.5,
      discount_amount: 0,
      total_amount: 24412.5,
      amount_paid: 24412.5,
      notes: 'Phase 1 architecture & SOC2 vault deployment.',
    },
    {
      id: 2,
      invoice_number: 'NX-INV-2026-102',
      client_id: 3,
      project_id: 3,
      issue_date: '2026-10-16',
      due_date: '2026-10-31',
      status: 'paid',
      subtotal: 22500,
      tax_rate: 8.5,
      tax_amount: 1912.5,
      discount_amount: 0,
      total_amount: 24412.5,
      amount_paid: 24412.5,
      notes: 'Final LP distribution reporting & production handoff.',
    },
    {
      id: 3,
      invoice_number: 'NX-INV-2026-103',
      client_id: 1,
      project_id: 1,
      issue_date: '2026-09-20',
      due_date: '2026-10-20',
      status: 'paid',
      subtotal: 20000,
      tax_rate: 8.5,
      tax_amount: 1700,
      discount_amount: 0,
      total_amount: 21700,
      amount_paid: 21700,
      notes: 'Discovery, data schema specification, and initial ingestion pipeline.',
    },
    {
      id: 4,
      invoice_number: 'NX-INV-2026-104',
      client_id: 2,
      project_id: 2,
      issue_date: '2026-09-28',
      due_date: '2026-10-28',
      status: 'overdue',
      subtotal: 32000,
      tax_rate: 8.5,
      tax_amount: 2720,
      discount_amount: 0,
      total_amount: 34720,
      amount_paid: 15000,
      notes: 'Carrier EDI connector core — partial deposit received; remaining balance overdue.',
    },
    {
      id: 5,
      invoice_number: 'NX-INV-2026-105',
      client_id: 1,
      project_id: 1,
      issue_date: '2026-11-10',
      due_date: '2026-12-10',
      status: 'sent',
      subtotal: 24000,
      tax_rate: 8.5,
      tax_amount: 1997.5,
      discount_amount: 500,
      total_amount: 25497.5,
      amount_paid: 0,
      notes: 'Compliance dashboard & electronic signature workflow.',
    },
    {
      id: 6,
      invoice_number: 'NX-INV-2026-106',
      client_id: 1,
      project_id: 5,
      issue_date: '2026-11-01',
      due_date: '2026-12-01',
      status: 'partial',
      subtotal: 6000,
      tax_rate: 0,
      tax_amount: 0,
      discount_amount: 0,
      total_amount: 6000,
      amount_paid: 3000,
      notes: 'November SRE & reliability retainer installment.',
    },
    {
      id: 7,
      invoice_number: 'NX-INV-2026-107',
      client_id: 2,
      project_id: 2,
      issue_date: '2026-11-24',
      due_date: '2026-12-24',
      status: 'draft',
      subtotal: 28000,
      tax_rate: 8.5,
      tax_amount: 2380,
      discount_amount: 0,
      total_amount: 30380,
      amount_paid: 0,
      notes: 'Draft invoice for Warehouse Cost Allocation milestone upon QA sign-off.',
    },
  ];

  const milestones: Milestone[] = [
    {
      id: 1,
      project_id: 1,
      title: 'Telemetry Schema & Ingestion Pipeline',
      description: 'Telemetry schema and sensor validation bridge.',
      due_date: '2026-09-25',
      status: 'completed',
      billing_amount: 20000,
      invoice_id: 3,
      sort_order: 1,
    },
    {
      id: 2,
      project_id: 1,
      title: 'Compliance Sign-Off & Audit Trail UI',
      description: 'Role-gated compliance approval views and PDF export.',
      due_date: '2026-11-15',
      status: 'completed',
      billing_amount: 24000,
      invoice_id: 5,
      sort_order: 2,
    },
    {
      id: 3,
      project_id: 1,
      title: 'Production Cutover & Load Verification',
      description: 'Full failover testing and laboratory rollout.',
      due_date: '2027-01-10',
      status: 'in_progress',
      billing_amount: 24000,
      invoice_id: null,
      sort_order: 3,
    },
    {
      id: 4,
      project_id: 2,
      title: 'Carrier EDI Protocol Connectors',
      description: 'AS2 & SFTP EDI 214/210 freight manifest parsers.',
      due_date: '2026-09-25',
      status: 'completed',
      billing_amount: 32000,
      invoice_id: 4,
      sort_order: 1,
    },
    {
      id: 5,
      project_id: 2,
      title: 'Warehouse Cost Allocation Matrix',
      description: 'Automated hub cost splitting and exception flagging.',
      due_date: '2026-11-28',
      status: 'in_progress',
      billing_amount: 28000,
      invoice_id: 7,
      sort_order: 2,
    },
    {
      id: 6,
      project_id: 2,
      title: 'Automated Freight Settlement & ERP Sync',
      description: 'NetSuite ledger synchronization and dispute workflow.',
      due_date: '2026-12-18',
      status: 'pending',
      billing_amount: 32000,
      invoice_id: null,
      sort_order: 3,
    },
    {
      id: 7,
      project_id: 3,
      title: 'SOC2 Evidence Vault & RBAC Core',
      description: 'Access control policies and encrypted document storage.',
      due_date: '2026-08-01',
      status: 'completed',
      billing_amount: 22500,
      invoice_id: 1,
      sort_order: 1,
    },
    {
      id: 8,
      project_id: 3,
      title: 'LP Quarterly Distribution Engine',
      description: 'Waterfall calculation engine and investor statements.',
      due_date: '2026-10-12',
      status: 'completed',
      billing_amount: 22500,
      invoice_id: 2,
      sort_order: 2,
    },
    {
      id: 9,
      project_id: 4,
      title: 'Discovery & Substation Data Mapping',
      description: 'Field topology audit and ticketing SLA matrix.',
      due_date: '2026-12-12',
      status: 'in_progress',
      billing_amount: 18000,
      invoice_id: null,
      sort_order: 1,
    },
    {
      id: 10,
      project_id: 4,
      title: 'Mobile Field Technician Dispatch',
      description: 'Offline-resilient inspection checklists and work orders.',
      due_date: '2027-02-05',
      status: 'pending',
      billing_amount: 36000,
      invoice_id: null,
      sort_order: 2,
    },
    {
      id: 11,
      project_id: 5,
      title: 'Q4 SRE Coverage & Query Optimization',
      description: 'Monthly index tuning, backup drills, and incident response.',
      due_date: '2026-12-31',
      status: 'in_progress',
      billing_amount: 12000,
      invoice_id: 6,
      sort_order: 1,
    },
  ];

  const invoiceItems: InvoiceItem[] = [
    { id: 1, invoice_id: 1, description: 'SOC2 Evidence Vault & RBAC Core Milestone', quantity: 1, unit_price: 22500, line_total: 22500, milestone_id: 7 },
    { id: 2, invoice_id: 2, description: 'LP Quarterly Distribution Engine Milestone', quantity: 1, unit_price: 22500, line_total: 22500, milestone_id: 8 },
    { id: 3, invoice_id: 3, description: 'Telemetry Schema & Ingestion Pipeline', quantity: 1, unit_price: 20000, line_total: 20000, milestone_id: 1 },
    { id: 4, invoice_id: 4, description: 'Carrier EDI Protocol Connectors (AS2 / SFTP)', quantity: 1, unit_price: 32000, line_total: 32000, milestone_id: 4 },
    { id: 5, invoice_id: 5, description: 'Compliance Sign-Off & Audit Trail UI', quantity: 1, unit_price: 24000, line_total: 24000, milestone_id: 2 },
    { id: 6, invoice_id: 6, description: 'November Cloud Reliability Retainer (40 hrs)', quantity: 40, unit_price: 150, line_total: 6000, milestone_id: 11 },
    { id: 7, invoice_id: 7, description: 'Warehouse Cost Allocation Matrix', quantity: 1, unit_price: 28000, line_total: 28000, milestone_id: 5 },
  ];

  const payments: Payment[] = [
    { id: 1, invoice_id: 1, amount: 24412.5, payment_date: '2026-08-18', method: 'wire', reference: 'WIRE-KFP-8812', recorded_by_name: 'Jordan Blake', notes: 'Settled in full' },
    { id: 2, invoice_id: 2, amount: 24412.5, payment_date: '2026-10-29', method: 'ach', reference: 'ACH-KFP-9044', recorded_by_name: 'Jordan Blake', notes: 'Settled in full' },
    { id: 3, invoice_id: 3, amount: 21700, payment_date: '2026-10-12', method: 'ach', reference: 'ACH-MBL-4120', recorded_by_name: 'Jordan Blake', notes: 'Cleared via Mercury ACH' },
    { id: 4, invoice_id: 4, amount: 15000, payment_date: '2026-10-15', method: 'wire', reference: 'WIRE-NLG-3009', recorded_by_name: 'Jordan Blake', notes: 'Initial 43% milestone deposit' },
    { id: 5, invoice_id: 6, amount: 3000, payment_date: '2026-11-12', method: 'credit_card', reference: 'CC-MBL-7710', recorded_by_name: 'Jordan Blake', notes: 'First half of November retainer' },
  ];

  const tasks: Task[] = [
    { id: 1, project_id: 1, milestone_id: 1, assignee_id: 3, title: 'Design chamber telemetry ingestion schema', description: 'Normalize high-frequency sensor tables and retention indexes.', status: 'done', priority: 'high', estimated_hours: 24, logged_hours: 22, due_date: '2026-09-12' },
    { id: 2, project_id: 1, milestone_id: 1, assignee_id: 3, title: 'Implement HMAC device payload verification', description: 'Validate hardware signatures at ingress.', status: 'done', priority: 'high', estimated_hours: 16, logged_hours: 15.5, due_date: '2026-09-20' },
    { id: 3, project_id: 1, milestone_id: 2, assignee_id: 3, title: 'Build electronic sign-off audit ledger', description: 'Immutable approval rows with role verification.', status: 'done', priority: 'medium', estimated_hours: 20, logged_hours: 21, due_date: '2026-11-05' },
    { id: 4, project_id: 1, milestone_id: 2, assignee_id: 2, title: 'Conduct UAT compliance walkthrough with Meridian QA', description: 'Verify FDA 21 CFR Part 11 export formatting.', status: 'done', priority: 'high', estimated_hours: 10, logged_hours: 9.5, due_date: '2026-11-12' },
    { id: 5, project_id: 1, milestone_id: 3, assignee_id: 3, title: 'Execute 10k req/min load stress test', description: 'Benchmark concurrent telemetry writes.', status: 'in_progress', priority: 'high', estimated_hours: 18, logged_hours: 11, due_date: '2026-12-08' },
    { id: 6, project_id: 1, milestone_id: 3, assignee_id: 3, title: 'Configure automated failover runbooks', description: 'Document multi-zone recovery verification.', status: 'todo', priority: 'medium', estimated_hours: 12, logged_hours: 0, due_date: '2026-12-22' },
    { id: 7, project_id: 2, milestone_id: 4, assignee_id: 3, title: 'Implement EDI 214 shipment status parser', description: 'Handle batched carrier status webhooks.', status: 'done', priority: 'urgent', estimated_hours: 32, logged_hours: 34, due_date: '2026-09-18' },
    { id: 8, project_id: 2, milestone_id: 5, assignee_id: 3, title: 'Build multi-hub cost allocation engine', description: 'Split drayage and warehouse fees by SKU weight.', status: 'review', priority: 'high', estimated_hours: 28, logged_hours: 26, due_date: '2026-11-28' },
    { id: 9, project_id: 2, milestone_id: 5, assignee_id: 2, title: 'Reconcile Q4 carrier rate cards', description: 'Cross-check tariff exceptions with Northstar finance.', status: 'in_progress', priority: 'high', estimated_hours: 14, logged_hours: 8, due_date: '2026-11-30' },
    { id: 10, project_id: 2, milestone_id: 6, assignee_id: 3, title: 'NetSuite journal entry export adapter', description: 'Map GL account codes for automated settlement.', status: 'todo', priority: 'medium', estimated_hours: 24, logged_hours: 0, due_date: '2026-12-12' },
    { id: 11, project_id: 3, milestone_id: 7, assignee_id: 3, title: 'Configure role-based document encryption', description: 'Scoped access policies for LP documents.', status: 'done', priority: 'high', estimated_hours: 20, logged_hours: 19, due_date: '2026-07-28' },
    { id: 12, project_id: 3, milestone_id: 8, assignee_id: 1, title: 'Validate waterfall distribution formulas', description: 'Audit carried interest rounding to 2 decimals.', status: 'done', priority: 'high', estimated_hours: 16, logged_hours: 16, due_date: '2026-10-08' },
    { id: 13, project_id: 4, milestone_id: 9, assignee_id: 2, title: 'Map substation SLA escalation tiers', description: 'Define P1-P3 response windows with regional leads.', status: 'in_progress', priority: 'medium', estimated_hours: 16, logged_hours: 7.5, due_date: '2026-12-05' },
    { id: 14, project_id: 4, milestone_id: 9, assignee_id: 3, title: 'Draft SCADA webhook integration spec', description: 'Define polling intervals and retry thresholds.', status: 'todo', priority: 'medium', estimated_hours: 12, logged_hours: 2, due_date: '2026-12-10' },
    { id: 15, project_id: 4, milestone_id: 10, assignee_id: 3, title: 'Prototype offline technician inspection queue', description: 'Local queue sync for remote grid sites.', status: 'todo', priority: 'low', estimated_hours: 30, logged_hours: 0, due_date: '2027-01-20' },
    { id: 16, project_id: 5, milestone_id: 11, assignee_id: 3, title: 'Optimize reporting & billing query performance', description: 'Maintain sub-10ms report filtering.', status: 'in_progress', priority: 'medium', estimated_hours: 12, logged_hours: 6.5, due_date: '2026-12-04' },
  ];

  const settings: SystemSettings = {
    company_name: 'Nexus Operations Suite',
    company_email: 'billing@nexusops.io',
    company_address: '548 Market Street, Suite 4200, San Francisco, CA 94104',
    company_phone: '+1 (415) 890-4420',
    tax_id: 'US-EIN 84-3920144',
    currency: 'USD',
    default_tax_rate: '8.5',
    invoice_prefix: 'NX-INV',
    default_payment_terms: '30',
  };

  const auditLogs: AuditLog[] = [
    {
      id: 1,
      user_id: 1,
      user_name: 'Jordan Blake',
      user_email: 'admin@nexusops.io',
      user_role: 'admin',
      action: 'WORKSPACE_READY',
      entity_type: 'system',
      entity_id: null,
      details: 'Client-side operational workspace initialized.',
      created_at: '2026-11-27 09:00:00',
    },
    {
      id: 2,
      user_id: 2,
      user_name: 'Elena Rostova',
      user_email: 'manager@nexusops.io',
      user_role: 'manager',
      action: 'INVOICE_ISSUED',
      entity_type: 'invoice',
      entity_id: 5,
      details: 'NX-INV-2026-105 issued to Meridian BioLabs ($25,497.50)',
      created_at: '2026-11-10 14:22:00',
    },
  ];

  return {
    users,
    clients,
    teams,
    projects,
    milestones,
    tasks,
    invoices,
    invoiceItems,
    payments,
    settings,
    auditLogs,
    nextIds: {
      user: 5,
      client: 5,
      team: 4,
      project: 6,
      milestone: 12,
      task: 17,
      invoice: 8,
      invoiceItem: 8,
      payment: 6,
      audit: 3,
    },
  };
}

export function loadDatabase(): NexusDatabase {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw) as NexusDatabase;
    }
  } catch {
    // Fallback to fresh dataset
  }
  const initial = createInitialDatabase();
  saveDatabase(initial);
  return initial;
}

export function saveDatabase(db: NexusDatabase): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    // Ignore storage quota errors
  }
}

export function resetDatabase(): NexusDatabase {
  const initial = createInitialDatabase();
  saveDatabase(initial);
  return initial;
}
