-- =============================================================================
-- XyvorA Client Portal & Agency CRM — Complete Database Schema (Phases 1–4)
-- Safe to run on a fresh database OR an existing Phase-0 database.
-- =============================================================================

create extension if not exists pgcrypto;

-- 1. Core Profiles (extends auth.users)
create table if not exists profiles (
  id uuid primary key references auth.users on delete cascade,
  email text,
  name text,
  role text not null default 'client',
  active boolean not null default true,
  phone text,
  created_at timestamptz default now()
);

alter table profiles add column if not exists active boolean not null default true;
alter table profiles add column if not exists phone text;
alter table profiles add column if not exists avatar_url text;
alter table profiles add column if not exists created_at timestamptz default now();

-- Role helper (security definer avoids RLS recursion on profiles)
create or replace function public.app_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select role from public.profiles where id = auth.uid() and active = true),
    'client'
  );
$$;

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.app_role() in ('admin', 'manager', 'member');
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.app_role() = 'admin';
$$;

-- 2. Projects (extends existing table)
create table if not exists projects (
  id uuid primary key default gen_random_uuid(),
  client_id uuid references profiles(id) on delete cascade,
  title text not null,
  status text default 'Active',
  progress int default 0,
  notes text,
  service_type text default 'website',
  start_date date,
  deadline date,
  budget numeric(12,2) default 0,
  created_at timestamptz default now()
);

alter table projects add column if not exists service_type text default 'website';
alter table projects add column if not exists start_date date;
alter table projects add column if not exists deadline date;
alter table projects add column if not exists budget numeric(12,2) default 0;

-- 3. Project Secrets (prototype links live here; no browser policy = server only)
create table if not exists project_secrets (
  project_id uuid primary key references projects(id) on delete cascade,
  prototype_url text
);

-- 4. Lead Stages
create table if not exists lead_stages (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  label text not null,
  position int not null default 0,
  color text not null default '#0f766e'
);

insert into lead_stages (slug, label, position, color) values
  ('new', 'New', 1, '#3b82f6'),
  ('contacted', 'Contacted', 2, '#8b5cf6'),
  ('proposal_sent', 'Proposal Sent', 3, '#f59e0b'),
  ('negotiation', 'Negotiation', 4, '#0f766e'),
  ('won', 'Won', 5, '#16a34a'),
  ('lost', 'Lost', 6, '#dc2626')
on conflict (slug) do nothing;

-- 5. Leads
create table if not exists leads (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  company text,
  phone text,
  email text,
  source text not null default 'website',
  service_interested text default 'website',
  budget numeric(12,2) default 0,
  expected_value numeric(12,2) default 0,
  stage text not null default 'new',
  next_follow_up date,
  lost_reason text,
  notes text,
  assigned_to uuid references profiles(id) on delete set null,
  converted_client_id uuid references profiles(id) on delete set null,
  converted_project_id uuid references projects(id) on delete set null,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 6. Client Details
create table if not exists client_details (
  client_id uuid primary key references profiles(id) on delete cascade,
  company text,
  phone text,
  gst_number text,
  address text,
  website text,
  industry text,
  source text,
  tags text[] default '{}',
  admin_note text,
  updated_at timestamptz default now()
);

-- 7. Project Members
create table if not exists project_members (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  role_label text default 'Contributor',
  created_at timestamptz default now(),
  unique (project_id, user_id)
);

create or replace function public.is_project_member(pid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.project_members
    where project_id = pid and user_id = auth.uid()
  );
$$;

-- 8. Milestones
create table if not exists milestones (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  title text not null,
  description text,
  due_date date,
  amount numeric(12,2) default 0,
  status text not null default 'pending',
  client_feedback text,
  position int not null default 0,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 9. Tasks
create table if not exists tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  milestone_id uuid references milestones(id) on delete set null,
  title text not null,
  description text,
  assignee_id uuid references profiles(id) on delete set null,
  priority text not null default 'medium',
  status text not null default 'todo',
  due_date date,
  created_at timestamptz default now()
);

-- 10. Files (Supabase Storage metadata; actual blobs in private bucket 'client-files')
create table if not exists files (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references projects(id) on delete cascade,
  client_id uuid references profiles(id) on delete cascade,
  uploaded_by uuid references profiles(id) on delete set null,
  file_name text not null,
  storage_path text not null,
  mime_type text,
  size_bytes bigint default 0,
  category text default 'deliverable',
  created_at timestamptz default now()
);

-- 11. Comments
create table if not exists comments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  milestone_id uuid references milestones(id) on delete set null,
  author_id uuid references profiles(id) on delete set null,
  author_name text,
  author_role text,
  body text not null,
  is_internal boolean not null default false,
  created_at timestamptz default now()
);

-- 12. Proposals
create table if not exists proposals (
  id uuid primary key default gen_random_uuid(),
  proposal_number text unique not null,
  lead_id uuid references leads(id) on delete set null,
  client_id uuid references profiles(id) on delete set null,
  title text not null,
  items jsonb not null default '[]'::jsonb,
  subtotal numeric(12,2) not null default 0,
  discount_percent numeric(5,2) not null default 0,
  discount_amount numeric(12,2) not null default 0,
  gst_percent numeric(5,2) not null default 18,
  total numeric(12,2) not null default 0,
  valid_until date,
  status text not null default 'draft',
  notes text,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz default now()
);

-- 13. Invoices (auto-numbered XYV-0001)
create sequence if not exists invoice_number_seq start 1;

create table if not exists invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_number text unique not null,
  client_id uuid not null references profiles(id) on delete cascade,
  project_id uuid references projects(id) on delete set null,
  milestone_id uuid references milestones(id) on delete set null,
  proposal_id uuid references proposals(id) on delete set null,
  status text not null default 'Draft',
  issue_date date not null default current_date,
  due_date date not null default (current_date + interval '14 days')::date,
  subtotal numeric(12,2) not null default 0,
  discount_amount numeric(12,2) not null default 0,
  gst_percent numeric(5,2) not null default 18,
  gst_amount numeric(12,2) not null default 0,
  total numeric(12,2) not null default 0,
  amount_paid numeric(12,2) not null default 0,
  payment_link text,
  upi_link text,
  notes text,
  last_reminder_at timestamptz,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 14. Invoice Items
create table if not exists invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references invoices(id) on delete cascade,
  description text not null,
  quantity numeric(10,2) not null default 1,
  unit_price numeric(12,2) not null default 0,
  amount numeric(12,2) not null default 0,
  position int not null default 0
);

-- 15. Payments
create table if not exists payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references invoices(id) on delete cascade,
  client_id uuid not null references profiles(id) on delete cascade,
  amount numeric(12,2) not null,
  payment_date date not null default current_date,
  method text not null default 'UPI',
  reference text,
  notes text,
  recorded_by uuid references profiles(id) on delete set null,
  created_at timestamptz default now()
);

-- 16. Renewals
create table if not exists renewals (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references profiles(id) on delete cascade,
  project_id uuid references projects(id) on delete set null,
  category text not null default 'Domain',
  service_name text not null,
  provider text,
  renewal_date date not null,
  cost numeric(12,2) not null default 0,
  billing_cycle text not null default 'yearly',
  auto_remind boolean not null default true,
  status text not null default 'active',
  last_reminded_days int,
  notes text,
  created_at timestamptz default now()
);

-- 17. Activities (Timeline + Audit Log)
create table if not exists activities (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null,
  entity_id uuid,
  lead_id uuid references leads(id) on delete cascade,
  client_id uuid references profiles(id) on delete cascade,
  project_id uuid references projects(id) on delete cascade,
  activity_type text not null default 'note',
  title text not null,
  body text,
  metadata jsonb default '{}'::jsonb,
  actor_id uuid references profiles(id) on delete set null,
  actor_name text,
  actor_role text,
  created_at timestamptz default now()
);

-- 18. Reminders (Follow-up tasks & daily digest)
create table if not exists reminders (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  due_date date not null,
  entity_type text not null default 'lead',
  entity_id uuid,
  lead_id uuid references leads(id) on delete cascade,
  client_id uuid references profiles(id) on delete cascade,
  assigned_to uuid references profiles(id) on delete set null,
  completed boolean not null default false,
  completed_at timestamptz,
  digest_sent_at timestamptz,
  created_at timestamptz default now()
);

-- 19. Agency Settings (singleton row id=1)
create table if not exists agency_settings (
  id int primary key default 1 check (id = 1),
  agency_name text not null default 'XyvorA',
  tagline text default '',
  logo_url text default '/logo.png',
  email text,
  phone text,
  website text,
  gst_number text,
  address text,
  bank_name text,
  bank_account_name text,
  bank_account_number text,
  bank_ifsc text,
  upi_id text,
  invoice_prefix text not null default 'XYV',
  invoice_terms text default 'Payment due within 14 days. Thank you for partnering with XyvorA.',
  email_templates jsonb not null default '{
    "invoice": "Hi {{name}}, please find invoice {{invoice_number}} for {{amount}} due on {{due_date}}.",
    "overdue": "Hi {{name}}, reminder that invoice {{invoice_number}} ({{amount}}) is overdue since {{due_date}}.",
    "renewal": "Hi {{name}}, your {{category}} ({{service_name}}) renews on {{renewal_date}} ({{cost}}).",
    "invite": "Welcome to XyvorA Client Portal! Use your secure link to sign in and track progress."
  }'::jsonb,
  updated_at timestamptz default now()
);

insert into agency_settings (id) values (1) on conflict (id) do nothing;

-- =============================================================================
-- Enable Row Level Security (RLS) on ALL tables
-- =============================================================================
alter table profiles enable row level security;
alter table projects enable row level security;
alter table project_secrets enable row level security;
alter table lead_stages enable row level security;
alter table leads enable row level security;
alter table client_details enable row level security;
alter table project_members enable row level security;
alter table milestones enable row level security;
alter table tasks enable row level security;
alter table files enable row level security;
alter table comments enable row level security;
alter table proposals enable row level security;
alter table invoices enable row level security;
alter table invoice_items enable row level security;
alter table payments enable row level security;
alter table renewals enable row level security;
alter table activities enable row level security;
alter table reminders enable row level security;
alter table agency_settings enable row level security;

-- =============================================================================
-- RLS Policies (Clean, Idempotent, Per-Role)
-- =============================================================================

-- profiles
drop policy if exists "own profile" on profiles;
create policy "own profile" on profiles for select using (id = auth.uid() or public.is_admin() or public.app_role() = 'manager');

drop policy if exists "admin manage profiles" on profiles;
create policy "admin manage profiles" on profiles for all using (public.is_admin()) with check (public.is_admin());

-- projects (clients see own; members see assigned; manager & admin see all)
drop policy if exists "own projects" on projects;
create policy "own projects" on projects for select using (
  client_id = auth.uid()
  or public.app_role() in ('admin', 'manager')
  or public.is_project_member(id)
);

drop policy if exists "staff write projects" on projects;
create policy "staff write projects" on projects for all using (
  public.app_role() in ('admin', 'manager')
) with check (public.app_role() in ('admin', 'manager'));

-- project_secrets stays locked down (no client/browser policy; server-role only)

-- lead_stages
drop policy if exists "staff read lead_stages" on lead_stages;
create policy "staff read lead_stages" on lead_stages for select using (public.is_staff());

drop policy if exists "admin write lead_stages" on lead_stages;
create policy "admin write lead_stages" on lead_stages for all using (public.is_admin()) with check (public.is_admin());

-- leads (admin & manager; members can see leads assigned to them)
drop policy if exists "staff leads access" on leads;
create policy "staff leads access" on leads for all using (
  public.app_role() in ('admin', 'manager')
  or (public.app_role() = 'member' and assigned_to = auth.uid())
) with check (
  public.app_role() in ('admin', 'manager')
);

-- client_details
drop policy if exists "client_details read" on client_details;
create policy "client_details read" on client_details for select using (
  client_id = auth.uid() or public.app_role() in ('admin', 'manager')
);

drop policy if exists "client_details write" on client_details;
create policy "client_details write" on client_details for all using (
  public.app_role() in ('admin', 'manager')
) with check (public.app_role() in ('admin', 'manager'));

-- project_members
drop policy if exists "project_members read" on project_members;
create policy "project_members read" on project_members for select using (
  user_id = auth.uid() or public.app_role() in ('admin', 'manager')
);

drop policy if exists "project_members write" on project_members;
create policy "project_members write" on project_members for all using (
  public.app_role() in ('admin', 'manager')
) with check (public.app_role() in ('admin', 'manager'));

-- milestones
drop policy if exists "milestones read" on milestones;
create policy "milestones read" on milestones for select using (
  exists (
    select 1 from projects p where p.id = milestones.project_id
    and (p.client_id = auth.uid() or public.app_role() in ('admin', 'manager') or public.is_project_member(p.id))
  )
);

drop policy if exists "milestones write" on milestones;
create policy "milestones write" on milestones for all using (
  public.app_role() in ('admin', 'manager') or public.is_project_member(project_id)
) with check (
  public.app_role() in ('admin', 'manager') or public.is_project_member(project_id)
);

-- tasks
drop policy if exists "tasks access" on tasks;
create policy "tasks access" on tasks for all using (
  public.app_role() in ('admin', 'manager')
  or assignee_id = auth.uid()
  or public.is_project_member(project_id)
) with check (
  public.app_role() in ('admin', 'manager')
  or assignee_id = auth.uid()
  or public.is_project_member(project_id)
);

-- files
drop policy if exists "files read" on files;
create policy "files read" on files for select using (
  client_id = auth.uid()
  or public.app_role() in ('admin', 'manager')
  or (project_id is not null and public.is_project_member(project_id))
);

drop policy if exists "files write" on files;
create policy "files write" on files for all using (
  public.app_role() in ('admin', 'manager')
  or (project_id is not null and public.is_project_member(project_id))
) with check (
  public.app_role() in ('admin', 'manager')
  or (project_id is not null and public.is_project_member(project_id))
);

-- comments (clients see non-internal comments on their own projects)
drop policy if exists "comments read" on comments;
create policy "comments read" on comments for select using (
  public.app_role() in ('admin', 'manager')
  or public.is_project_member(project_id)
  or (
    not is_internal
    and exists (select 1 from projects p where p.id = comments.project_id and p.client_id = auth.uid())
  )
);

drop policy if exists "comments insert" on comments;
create policy "comments insert" on comments for insert with check (
  public.app_role() in ('admin', 'manager')
  or public.is_project_member(project_id)
  or (
    not is_internal
    and exists (select 1 from projects p where p.id = comments.project_id and p.client_id = auth.uid())
  )
);

-- proposals, invoices, invoice_items, payments (Admin only; clients read own invoices/items/payments)
drop policy if exists "proposals admin" on proposals;
create policy "proposals admin" on proposals for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "invoices access" on invoices;
create policy "invoices access" on invoices for select using (
  public.is_admin() or client_id = auth.uid()
);

drop policy if exists "invoices admin write" on invoices;
create policy "invoices admin write" on invoices for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "invoice_items read" on invoice_items;
create policy "invoice_items read" on invoice_items for select using (
  public.is_admin()
  or exists (select 1 from invoices i where i.id = invoice_items.invoice_id and i.client_id = auth.uid())
);

drop policy if exists "invoice_items admin write" on invoice_items;
create policy "invoice_items admin write" on invoice_items for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "payments read" on payments;
create policy "payments read" on payments for select using (
  public.is_admin() or client_id = auth.uid()
);

drop policy if exists "payments admin write" on payments;
create policy "payments admin write" on payments for all using (public.is_admin()) with check (public.is_admin());

-- renewals (admin & manager; clients see own)
drop policy if exists "renewals read" on renewals;
create policy "renewals read" on renewals for select using (
  client_id = auth.uid() or public.app_role() in ('admin', 'manager')
);

drop policy if exists "renewals write" on renewals;
create policy "renewals write" on renewals for all using (
  public.app_role() in ('admin', 'manager')
) with check (public.app_role() in ('admin', 'manager'));

-- activities (staff read/write; clients can read non-audit/non-internal on own projects or create support requests)
drop policy if exists "activities staff" on activities;
create policy "activities staff" on activities for all using (
  public.app_role() in ('admin', 'manager')
  or (project_id is not null and public.is_project_member(project_id))
) with check (
  public.is_staff()
);

drop policy if exists "activities client read" on activities;
create policy "activities client read" on activities for select using (
  client_id = auth.uid() and activity_type <> 'audit'
);

-- reminders
drop policy if exists "reminders staff" on reminders;
create policy "reminders staff" on reminders for all using (
  public.app_role() in ('admin', 'manager') or assigned_to = auth.uid()
) with check (
  public.app_role() in ('admin', 'manager') or assigned_to = auth.uid()
);

-- agency_settings (admin write; authenticated read basic profile)
drop policy if exists "agency_settings read" on agency_settings;
create policy "agency_settings read" on agency_settings for select using (auth.uid() is not null);

drop policy if exists "agency_settings admin write" on agency_settings;
create policy "agency_settings admin write" on agency_settings for all using (public.is_admin()) with check (public.is_admin());

-- =============================================================================
-- Private Storage Bucket ('client-files') + Policies
-- =============================================================================
insert into storage.buckets (id, name, public)
values ('client-files', 'client-files', false)
on conflict (id) do update set public = false;

drop policy if exists "client_files_select" on storage.objects;
create policy "client_files_select" on storage.objects
for select using (
  bucket_id = 'client-files'
  and (
    public.app_role() in ('admin', 'manager')
    or auth.uid()::text = (storage.foldername(name))[1]
  )
);

drop policy if exists "client_files_insert" on storage.objects;
create policy "client_files_insert" on storage.objects
for insert with check (
  bucket_id = 'client-files'
  and public.is_staff()
);

drop policy if exists "client_files_delete" on storage.objects;
create policy "client_files_delete" on storage.objects
for delete using (
  bucket_id = 'client-files'
  and public.app_role() in ('admin', 'manager')
);

-- Refresh PostgREST schema cache immediately
notify pgrst, 'reload schema';

-- AFTER creating your own admin user in Supabase > Authentication > Users, run:
-- insert into profiles (id,email,name,role) values ('YOUR-USER-UUID','you@email.com','Admin','admin')
-- on conflict (id) do update set role = 'admin', active = true;


-- =============================================================================
-- Tiers 1–3 Extensions: Expenses, Contracts, Time Logs, Tickets, Payment Proofs,
-- Recurring Invoices, In-App Notifications, and Extended Task Fields
-- =============================================================================

alter table tasks add column if not exists estimated_hours numeric(6,2) default 0;
alter table tasks add column if not exists checklist jsonb default '[]'::jsonb;

-- 20. Expenses (Admin only)
create table if not exists expenses (
  id uuid primary key default gen_random_uuid(),
  category text not null default 'Software',
  vendor text,
  amount numeric(12,2) not null,
  gst_amount numeric(12,2) default 0,
  expense_date date not null default current_date,
  project_id uuid references projects(id) on delete set null,
  receipt_path text,
  notes text,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz default now()
);

-- 21. Contracts / Agreements (with client e-signature)
create table if not exists contracts (
  id uuid primary key default gen_random_uuid(),
  contract_number text unique not null,
  client_id uuid not null references profiles(id) on delete cascade,
  project_id uuid references projects(id) on delete set null,
  title text not null,
  body text not null,
  start_date date,
  end_date date,
  status text not null default 'Draft',
  signed_name text,
  signed_at timestamptz,
  signed_ip text,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz default now()
);

-- 22. Time Tracking & Billable Hours
create table if not exists time_logs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  task_id uuid references tasks(id) on delete set null,
  user_id uuid not null references profiles(id) on delete cascade,
  log_date date not null default current_date,
  hours numeric(6,2) not null check (hours > 0),
  billable boolean not null default true,
  hourly_rate numeric(10,2) default 0,
  notes text,
  invoiced boolean not null default false,
  created_at timestamptz default now()
);

-- 23. Support Tickets & Replies
create table if not exists tickets (
  id uuid primary key default gen_random_uuid(),
  ticket_number text unique not null,
  client_id uuid not null references profiles(id) on delete cascade,
  project_id uuid references projects(id) on delete set null,
  subject text not null,
  message text not null,
  status text not null default 'Open',
  priority text not null default 'Medium',
  assignee_id uuid references profiles(id) on delete set null,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists ticket_replies (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references tickets(id) on delete cascade,
  author_id uuid references profiles(id) on delete set null,
  author_name text,
  author_role text,
  body text not null,
  created_at timestamptz default now()
);

-- 24. Payment Proofs ("I've Paid" UTR + screenshot)
create table if not exists payment_proofs (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references invoices(id) on delete cascade,
  client_id uuid not null references profiles(id) on delete cascade,
  amount numeric(12,2) not null,
  utr_reference text not null,
  proof_path text,
  notes text,
  status text not null default 'Pending',
  reviewed_by uuid references profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz default now()
);

-- 25. Recurring Retainer Invoices
create table if not exists recurring_invoices (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references profiles(id) on delete cascade,
  project_id uuid references projects(id) on delete set null,
  title text not null,
  frequency text not null default 'monthly',
  amount numeric(12,2) not null,
  gst_percent numeric(5,2) not null default 18,
  next_run_date date not null,
  active boolean not null default true,
  notes text,
  last_run_at timestamptz,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz default now()
);

-- 26. In-App Notifications
create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  title text not null,
  body text,
  link text,
  is_read boolean not null default false,
  created_at timestamptz default now()
);

-- Enable RLS
alter table expenses enable row level security;
alter table contracts enable row level security;
alter table time_logs enable row level security;
alter table tickets enable row level security;
alter table ticket_replies enable row level security;
alter table payment_proofs enable row level security;
alter table recurring_invoices enable row level security;
alter table notifications enable row level security;

-- RLS Policies
drop policy if exists "expenses admin only" on expenses;
create policy "expenses admin only" on expenses for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "contracts read" on contracts;
create policy "contracts read" on contracts for select using (
  public.is_admin() or public.app_role() = 'manager' or client_id = auth.uid()
);
drop policy if exists "contracts admin write" on contracts;
create policy "contracts admin write" on contracts for all using (
  public.app_role() in ('admin', 'manager')
) with check (
  public.app_role() in ('admin', 'manager')
);

drop policy if exists "time_logs access" on time_logs;
create policy "time_logs access" on time_logs for all using (
  public.app_role() in ('admin', 'manager') or user_id = auth.uid()
) with check (
  public.app_role() in ('admin', 'manager') or user_id = auth.uid()
);

drop policy if exists "tickets read" on tickets;
create policy "tickets read" on tickets for select using (
  client_id = auth.uid() or public.is_staff()
);
drop policy if exists "tickets insert" on tickets;
create policy "tickets insert" on tickets for insert with check (
  client_id = auth.uid() or public.is_staff()
);
drop policy if exists "tickets staff update" on tickets;
create policy "tickets staff update" on tickets for update using (public.is_staff());

drop policy if exists "ticket_replies read" on ticket_replies;
create policy "ticket_replies read" on ticket_replies for select using (
  public.is_staff()
  or exists (select 1 from tickets t where t.id = ticket_replies.ticket_id and t.client_id = auth.uid())
);
drop policy if exists "ticket_replies insert" on ticket_replies;
create policy "ticket_replies insert" on ticket_replies for insert with check (
  public.is_staff()
  or exists (select 1 from tickets t where t.id = ticket_replies.ticket_id and t.client_id = auth.uid())
);

drop policy if exists "payment_proofs access" on payment_proofs;
create policy "payment_proofs access" on payment_proofs for select using (
  public.is_admin() or client_id = auth.uid()
);
drop policy if exists "payment_proofs client insert" on payment_proofs;
create policy "payment_proofs client insert" on payment_proofs for insert with check (
  client_id = auth.uid() or public.is_admin()
);
drop policy if exists "payment_proofs admin write" on payment_proofs;
create policy "payment_proofs admin write" on payment_proofs for update using (public.is_admin());

drop policy if exists "recurring_invoices admin" on recurring_invoices;
create policy "recurring_invoices admin" on recurring_invoices for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "notifications own" on notifications;
create policy "notifications own" on notifications for all using (user_id = auth.uid()) with check (user_id = auth.uid());

notify pgrst, 'reload schema';
