-- ============================================================================
-- ScopeOS Migration: Public Leads, Data Deletion Requests, Email Unsubscribes,
-- and Controlled Public Subscription Plan Catalog
-- Additive & idempotent. Preserves all existing records & Super Admin setup.
-- ============================================================================

-- 1. Public demo / contact / sales inquiries
create table if not exists public.public_demo_requests (
  id uuid primary key default gen_random_uuid(),
  request_type text not null default 'demo' check (request_type in ('demo', 'contact', 'sales')),
  full_name text not null,
  email text not null,
  phone text,
  institution_name text,
  institution_type text check (
    institution_type is null or institution_type in (
      'school',
      'college',
      'university',
      'training_institute',
      'academy',
      'other'
    )
  ),
  country text,
  estimated_students integer check (estimated_students is null or (estimated_students >= 0 and estimated_students <= 10000000)),
  message text,
  status text not null default 'new' check (status in ('new', 'contacted', 'qualified', 'scheduled', 'closed', 'spam')),
  internal_notes text,
  handled_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_public_demo_requests_status_created
  on public.public_demo_requests (status, created_at desc);

-- 2. Data deletion, correction & export requests (legal/privacy workflow)
create table if not exists public.data_deletion_requests (
  id uuid primary key default gen_random_uuid(),
  reference_code text not null unique,
  request_type text not null check (request_type in ('deletion', 'correction', 'export', 'access')),
  full_name text not null,
  email text not null,
  institution_name text,
  role_description text,
  details text not null,
  status text not null default 'received' check (status in ('received', 'verifying_identity', 'in_review', 'completed', 'denied_retention', 'withdrawn')),
  notes text,
  handled_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_data_deletion_requests_status_created
  on public.data_deletion_requests (status, created_at desc);

-- 3. Email unsubscribe registry (for marketing / non-transactional outreach)
create table if not exists public.email_unsubscribes (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  reason text,
  unsubscribed_at timestamptz not null default now()
);

create index if not exists idx_email_unsubscribes_email
  on public.email_unsubscribes (lower(email));

-- 4. Enable RLS on all new tables
alter table public.public_demo_requests enable row level security;
alter table public.data_deletion_requests enable row level security;
alter table public.email_unsubscribes enable row level security;

-- Super Admin ONLY for reading and updating inquiries, data requests, and unsubscribes
drop policy if exists public_demo_requests_admin_read on public.public_demo_requests;
create policy public_demo_requests_admin_read on public.public_demo_requests
  for select to authenticated
  using (public.is_platform_super_admin());

drop policy if exists public_demo_requests_admin_update on public.public_demo_requests;
create policy public_demo_requests_admin_update on public.public_demo_requests
  for update to authenticated
  using (public.is_platform_super_admin())
  with check (public.is_platform_super_admin());

-- Controlled public insert policy (strictly status = 'new' and unhandled)
drop policy if exists public_demo_requests_public_insert on public.public_demo_requests;
create policy public_demo_requests_public_insert on public.public_demo_requests
  for insert to anon, authenticated
  with check (
    status = 'new'
    and handled_by is null
    and internal_notes is null
    and length(trim(full_name)) >= 2
    and length(trim(email)) >= 5
  );

drop policy if exists data_deletion_requests_admin_read on public.data_deletion_requests;
create policy data_deletion_requests_admin_read on public.data_deletion_requests
  for select to authenticated
  using (public.is_platform_super_admin());

drop policy if exists data_deletion_requests_admin_update on public.data_deletion_requests;
create policy data_deletion_requests_admin_update on public.data_deletion_requests
  for update to authenticated
  using (public.is_platform_super_admin())
  with check (public.is_platform_super_admin());

drop policy if exists data_deletion_requests_public_insert on public.data_deletion_requests;
create policy data_deletion_requests_public_insert on public.data_deletion_requests
  for insert to anon, authenticated
  with check (
    status = 'received'
    and handled_by is null
    and notes is null
    and length(trim(full_name)) >= 2
    and length(trim(email)) >= 5
    and length(trim(details)) >= 10
  );

drop policy if exists email_unsubscribes_admin_read on public.email_unsubscribes;
create policy email_unsubscribes_admin_read on public.email_unsubscribes
  for select to authenticated
  using (public.is_platform_super_admin());

drop policy if exists email_unsubscribes_public_insert on public.email_unsubscribes;
create policy email_unsubscribes_public_insert on public.email_unsubscribes
  for insert to anon, authenticated
  with check (length(trim(email)) >= 5);

-- No DELETE policies on data_deletion_requests or public_demo_requests (audit preservation)

-- 5. Allow anonymous visitors on the public marketing page to read ONLY active, non-custom plans
-- (Exposes zero institutional data, contracts, discounts, or customer records.)
drop policy if exists subscription_plans_public_catalog on public.subscription_plans;
create policy subscription_plans_public_catalog on public.subscription_plans
  for select to anon
  using (active = true and is_custom = false);

-- 6. Safe anonymous RPCs? Not required; RLS above enforces strict insert-only constraints
-- without exposing any existing rows.
revoke truncate, delete on public.public_demo_requests from anon, authenticated;
revoke truncate, delete on public.data_deletion_requests from anon, authenticated;
revoke truncate, delete on public.email_unsubscribes from anon, authenticated;
grant insert on public.public_demo_requests to anon, authenticated;
grant insert on public.data_deletion_requests to anon, authenticated;
grant insert on public.email_unsubscribes to anon, authenticated;
grant select, update on public.public_demo_requests to authenticated;
grant select, update on public.data_deletion_requests to authenticated;
grant select on public.email_unsubscribes to authenticated;
