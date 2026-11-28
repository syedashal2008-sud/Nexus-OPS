export type Role = 'admin' | 'manager' | 'member' | 'client';

export interface User {
  id: number;
  name: string;
  email: string;
  role: Role;
  title: string;
  avatar_url: string | null;
  client_id: number | null;
  client_name?: string | null;
  hourly_rate: number;
  status: 'active' | 'inactive';
  created_at?: string;
}

export interface Client {
  id: number;
  company_name: string;
  industry: string;
  contact_name: string;
  contact_email: string;
  contact_phone: string;
  billing_address: string;
  tax_id: string;
  payment_terms: number;
  status: 'active' | 'onboarding' | 'archived';
  notes: string;
  created_at: string;
  project_count?: number;
  total_billed?: number;
  total_paid?: number;
}

export interface TeamMember {
  team_id: number;
  user_id: number;
  capacity_pct: number;
  name: string;
  email: string;
  role: Role;
  title: string;
  avatar_url: string | null;
}

export interface Team {
  id: number;
  name: string;
  department: string;
  lead_user_id: number | null;
  lead_name?: string | null;
  description: string;
  members: TeamMember[];
}

export interface Project {
  id: number;
  code: string;
  name: string;
  description: string;
  client_id: number;
  client_name?: string;
  manager_id: number | null;
  manager_name?: string | null;
  team_id: number | null;
  team_name?: string | null;
  status: 'planning' | 'active' | 'on_hold' | 'completed' | 'cancelled';
  priority: 'low' | 'medium' | 'high' | 'critical';
  budget: number;
  billing_type: 'fixed' | 'hourly' | 'retainer';
  start_date: string;
  due_date: string;
  total_milestones?: number;
  completed_milestones?: number;
  total_tasks?: number;
  completed_tasks?: number;
  logged_hours?: number;
  estimated_hours?: number;
  total_billed?: number;
}

export interface Milestone {
  id: number;
  project_id: number;
  project_name?: string;
  project_code?: string;
  client_name?: string;
  title: string;
  description: string;
  due_date: string;
  status: 'pending' | 'in_progress' | 'completed';
  billing_amount: number;
  invoice_id: number | null;
  invoice_number?: string | null;
  invoice_status?: string | null;
  sort_order: number;
}

export interface Task {
  id: number;
  project_id: number;
  project_name?: string;
  project_code?: string;
  milestone_id: number | null;
  milestone_title?: string | null;
  assignee_id: number | null;
  assignee_name?: string | null;
  assignee_avatar?: string | null;
  title: string;
  description: string;
  status: 'todo' | 'in_progress' | 'review' | 'done';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  estimated_hours: number;
  logged_hours: number;
  due_date: string;
}

export interface Invoice {
  id: number;
  invoice_number: string;
  client_id: number;
  client_name?: string;
  client_contact?: string;
  client_email?: string;
  client_address?: string;
  client_tax_id?: string;
  project_id: number | null;
  project_name?: string | null;
  project_code?: string | null;
  issue_date: string;
  due_date: string;
  status: 'draft' | 'sent' | 'partial' | 'paid' | 'overdue' | 'void';
  subtotal: number;
  tax_rate: number;
  tax_amount: number;
  discount_amount: number;
  total_amount: number;
  amount_paid: number;
  notes: string;
}

export interface InvoiceItem {
  id: number;
  invoice_id: number;
  description: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  milestone_id: number | null;
}

export interface Payment {
  id: number;
  invoice_id: number;
  amount: number;
  payment_date: string;
  method: 'ach' | 'wire' | 'credit_card' | 'check';
  reference: string;
  recorded_by_name?: string | null;
  notes: string;
}

export interface SystemSettings {
  company_name: string;
  company_email: string;
  company_address: string;
  company_phone: string;
  tax_id: string;
  currency: 'USD' | 'EUR' | 'GBP' | 'CAD' | 'AUD';
  default_tax_rate: string;
  invoice_prefix: string;
  default_payment_terms: string;
}

export interface AuditLog {
  id: number;
  user_id: number | null;
  user_name?: string | null;
  user_email?: string | null;
  user_role?: string | null;
  action: string;
  entity_type: string;
  entity_id: number | null;
  details: string;
  created_at: string;
}

export type NavTab =
  | 'dashboard'
  | 'clients'
  | 'projects'
  | 'tasks'
  | 'invoices'
  | 'reports'
  | 'admin';
