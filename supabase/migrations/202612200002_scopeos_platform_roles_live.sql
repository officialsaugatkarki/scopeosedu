-- Migration 11: ScopeOS Multi-Tenant Commercial Platform, Custom Institutional Roles & Permissions, ScopeOS Live Virtual Classroom, and Notification Delivery Engine
-- Safe, additive, idempotent. Preserves existing Super Admin account and all existing institutions/data.

begin;

-- ============================================================================
-- 1. PLATFORM-LEVEL INSTITUTION PROFILE & LIFECYCLE EXTENSIONS
-- ============================================================================

alter table public.institutions add column if not exists institution_type text not null default 'college';
alter table public.institutions add column if not exists country text;
alter table public.institutions add column if not exists official_email text;
alter table public.institutions add column if not exists contact_phone text;
alter table public.institutions add column if not exists address text;
alter table public.institutions add column if not exists website text;
alter table public.institutions add column if not exists logo_file_id uuid;
alter table public.institutions add column if not exists primary_contact_name text;
alter table public.institutions add column if not exists lifecycle_status text not null default 'active';
alter table public.institutions add column if not exists subscription_tier text not null default 'standard';
alter table public.institutions add column if not exists suspended_reason text;
alter table public.institutions add column if not exists trial_ends_at timestamptz;
alter table public.institutions add column if not exists archived_at timestamptz;
alter table public.institutions add column if not exists timezone text not null default 'UTC';
alter table public.institutions add column if not exists currency_code text not null default 'USD';

alter table public.institutions drop constraint if exists institutions_type_check;
alter table public.institutions add constraint institutions_type_check
  check (institution_type in ('school', 'college', 'university', 'training_institute', 'academy', 'other'));

alter table public.institutions drop constraint if exists institutions_lifecycle_check;
alter table public.institutions add constraint institutions_lifecycle_check
  check (lifecycle_status in ('trial', 'active', 'suspended', 'archived', 'churned'));

-- Ensure platform_settings exists in repo migrations (idempotent)
create table if not exists public.platform_settings (
  id text primary key default 'scopeos-default',
  platform_name text not null default 'ScopeOS',
  platform_domain text not null default 'https://scopeos.com.np',
  default_timezone text not null default 'UTC',
  default_currency text not null default 'USD',
  allow_public_registration boolean not null default false,
  student_fee_portal_enabled boolean not null default false,
  subscription_tiers jsonb not null default '[]'::jsonb,
  billing_reminder_policy jsonb not null default '{"before_due_days":[7,0],"overdue_days":[3,7,14],"suspend_after_days":null}'::jsonb,
  live_platform_config jsonb not null default '{"default_provider":"livekit","recording_allowed":true,"max_participants_default":100}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.platform_settings add column if not exists billing_reminder_policy jsonb not null default '{"before_due_days":[7,0],"overdue_days":[3,7,14],"suspend_after_days":null}'::jsonb;
alter table public.platform_settings add column if not exists live_platform_config jsonb not null default '{"default_provider":"livekit","recording_allowed":true,"max_participants_default":100}'::jsonb;

insert into public.platform_settings (id, platform_name, platform_domain, default_timezone, default_currency, allow_public_registration, student_fee_portal_enabled)
values ('scopeos-default', 'ScopeOS', 'https://scopeos.com.np', 'UTC', 'USD', false, false)
on conflict (id) do nothing;

-- Helper: check if caller is an active platform super_admin anywhere
create or replace function public.is_platform_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.institution_memberships m
    where m.user_id = (select auth.uid())
      and m.role = 'super_admin'
      and m.active = true
  );
$$;

revoke all on function public.is_platform_super_admin() from public, anon;
grant execute on function public.is_platform_super_admin() to authenticated;

-- ============================================================================
-- 2. COMMERCIAL SUBSCRIPTION PLANS, CONTRACTS, DISCOUNTS, INVOICES & PAYMENTS
-- ============================================================================

create table if not exists public.subscription_plans (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text,
  currency_code text not null default 'USD',
  monthly_price_minor bigint not null default 0 check (monthly_price_minor >= 0),
  quarterly_price_minor bigint not null default 0 check (quarterly_price_minor >= 0),
  annual_price_minor bigint not null default 0 check (annual_price_minor >= 0),
  max_students integer not null default 500 check (max_students > 0),
  max_staff integer not null default 100 check (max_staff > 0),
  storage_limit_gb integer not null default 50 check (storage_limit_gb > 0),
  live_minutes_monthly integer not null default 0 check (live_minutes_monthly >= 0),
  recording_storage_gb integer not null default 0 check (recording_storage_gb >= 0),
  support_level text not null default 'standard' check (support_level in ('community', 'standard', 'priority', 'dedicated')),
  trial_days integer not null default 14 check (trial_days >= 0),
  features jsonb not null default '[]'::jsonb,
  overage_config jsonb not null default '{}'::jsonb,
  is_custom boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Contract snapshot table: editing a plan's default pricing NEVER silently rewrites existing customer contracts
create table if not exists public.institution_subscriptions (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  plan_id uuid references public.subscription_plans(id) on delete set null,
  plan_name_snapshot text not null,
  billing_cycle text not null default 'monthly' check (billing_cycle in ('monthly', 'quarterly', 'annual', 'custom')),
  currency_code text not null default 'USD',
  base_price_minor bigint not null default 0 check (base_price_minor >= 0),
  discount_type text not null default 'none' check (discount_type in ('none', 'percent', 'fixed')),
  discount_value numeric(12,2) not null default 0 check (discount_value >= 0),
  final_price_minor bigint not null default 0 check (final_price_minor >= 0),
  credit_balance_minor bigint not null default 0 check (credit_balance_minor >= 0),
  max_students_override integer,
  max_staff_override integer,
  storage_limit_gb_override integer,
  special_conditions text,
  status text not null default 'trial' check (status in ('trial', 'active', 'past_due', 'suspended', 'cancelled', 'expired')),
  starts_at date not null default current_date,
  expires_at date,
  trial_ends_at date,
  auto_renew boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.platform_discounts (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  subscription_id uuid references public.institution_subscriptions(id) on delete set null,
  discount_kind text not null check (discount_kind in ('percent', 'fixed', 'credit', 'trial_extension', 'custom_pricing')),
  amount_value numeric(12,2) not null check (amount_value >= 0),
  currency_code text,
  is_permanent boolean not null default false,
  reason text not null,
  starts_on date not null default current_date,
  ends_on date,
  authorized_by uuid references auth.users(id) on delete set null,
  approval_notes text,
  status text not null default 'active' check (status in ('active', 'expired', 'revoked')),
  created_at timestamptz not null default now()
);

create table if not exists public.platform_invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_number text not null unique,
  institution_id uuid not null references public.institutions(id) on delete cascade,
  subscription_id uuid references public.institution_subscriptions(id) on delete set null,
  plan_name text not null,
  billing_period_start date not null,
  billing_period_end date not null,
  currency_code text not null default 'USD',
  base_amount_minor bigint not null default 0 check (base_amount_minor >= 0),
  discount_amount_minor bigint not null default 0 check (discount_amount_minor >= 0),
  credit_applied_minor bigint not null default 0 check (credit_applied_minor >= 0),
  tax_amount_minor bigint not null default 0 check (tax_amount_minor >= 0),
  total_amount_minor bigint not null default 0 check (total_amount_minor >= 0),
  paid_amount_minor bigint not null default 0 check (paid_amount_minor >= 0),
  due_date date not null,
  status text not null default 'issued' check (status in ('draft', 'issued', 'partially_paid', 'paid', 'overdue', 'cancelled', 'credited')),
  notes text,
  issued_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Immutable platform payments ledger (NO DELETE policy)
create table if not exists public.platform_payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.platform_invoices(id) on delete restrict,
  institution_id uuid not null references public.institutions(id) on delete cascade,
  receipt_number text not null unique,
  amount_minor bigint not null check (amount_minor <> 0),
  currency_code text not null default 'USD',
  method text not null check (method in ('bank_transfer', 'wire', 'cheque', 'card', 'digital_wallet', 'cash', 'credit_adjustment')),
  reference text,
  verification_status text not null default 'verified' check (verification_status in ('pending_verification', 'verified', 'rejected', 'reversed')),
  verified_by uuid references auth.users(id) on delete set null,
  verified_at timestamptz,
  notes text,
  recorded_by uuid references auth.users(id) on delete set null,
  recorded_at timestamptz not null default now()
);

create table if not exists public.platform_payment_reminders (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.platform_invoices(id) on delete cascade,
  institution_id uuid not null references public.institutions(id) on delete cascade,
  stage text not null check (stage in ('upcoming_7d', 'due_today', 'overdue_3d', 'overdue_7d', 'overdue_14d', 'escalation')),
  channel text not null default 'in_app',
  status text not null default 'sent' check (status in ('sent', 'skipped_unconfigured', 'failed')),
  message text not null,
  sent_at timestamptz not null default now(),
  unique (invoice_id, stage, channel)
);

-- Platform-wide communication broadcasts
create table if not exists public.platform_broadcasts (
  id uuid primary key default gen_random_uuid(),
  sender_user_id uuid references auth.users(id) on delete set null,
  broadcast_type text not null check (broadcast_type in ('billing_reminder', 'renewal_reminder', 'maintenance', 'platform_update', 'security_alert', 'service_interruption', 'general')),
  target_scope text not null check (target_scope in ('all', 'selected', 'single_institution', 'single_admin', 'overdue', 'expiring_soon', 'trial')),
  target_institution_ids uuid[] not null default '{}'::uuid[],
  target_admin_user_id uuid references auth.users(id) on delete set null,
  title text not null,
  body text not null,
  channels text[] not null default array['in_app']::text[],
  scheduled_for timestamptz,
  sent_at timestamptz,
  status text not null default 'sent' check (status in ('draft', 'scheduled', 'sent', 'failed')),
  recipient_count integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.platform_broadcast_recipients (
  id uuid primary key default gen_random_uuid(),
  broadcast_id uuid not null references public.platform_broadcasts(id) on delete cascade,
  institution_id uuid references public.institutions(id) on delete cascade,
  recipient_user_id uuid not null references auth.users(id) on delete cascade,
  delivery_status text not null default 'delivered' check (delivery_status in ('queued', 'delivered', 'read', 'failed')),
  delivered_at timestamptz not null default now(),
  read_at timestamptz,
  unique (broadcast_id, recipient_user_id)
);

create table if not exists public.platform_notification_templates (
  id uuid primary key default gen_random_uuid(),
  event_key text not null unique,
  name text not null,
  channel text not null default 'in_app' check (channel in ('in_app', 'email', 'push', 'sms', 'whatsapp')),
  subject_template text not null,
  body_template text not null,
  active boolean not null default true,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

-- ============================================================================
-- 3. CUSTOM INSTITUTIONAL ROLES, GRANULAR PERMISSION MATRIX & INVITATIONS
-- ============================================================================

create table if not exists public.institution_roles (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  name text not null,
  slug text not null,
  description text,
  base_role text not null default 'staff',
  template_key text,
  is_system boolean not null default false,
  active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institution_id, slug),
  unique (institution_id, id)
);

create table if not exists public.institution_role_permissions (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  role_id uuid not null references public.institution_roles(id) on delete cascade,
  module_key text not null,
  can_view boolean not null default false,
  can_create boolean not null default false,
  can_edit boolean not null default false,
  can_delete boolean not null default false,
  can_approve boolean not null default false,
  can_publish boolean not null default false,
  can_export boolean not null default false,
  can_manage boolean not null default false,
  data_scope text not null default 'assigned' check (data_scope in ('own', 'assigned', 'department', 'class', 'institution')),
  updated_at timestamptz not null default now(),
  unique (role_id, module_key)
);

create table if not exists public.user_custom_roles (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role_id uuid not null references public.institution_roles(id) on delete cascade,
  assigned_by uuid references auth.users(id) on delete set null,
  active boolean not null default true,
  assigned_at timestamptz not null default now(),
  unique (institution_id, user_id, role_id)
);

-- Secure account invitation tracking (NEVER stores plaintext passwords)
create table if not exists public.staff_invitations (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  email text not null,
  full_name text not null,
  phone text,
  designation text,
  department_id uuid references public.departments(id) on delete set null,
  employee_number text,
  base_role text not null,
  custom_role_id uuid references public.institution_roles(id) on delete set null,
  invited_user_id uuid references auth.users(id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'sent', 'accepted', 'expired', 'revoked', 'failed')),
  provider_message text,
  invited_by uuid references auth.users(id) on delete set null,
  expires_at timestamptz not null default (now() + interval '7 days'),
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ============================================================================
-- 4. SCOPEOS LIVE: VIRTUAL CLASSROOM SYSTEM
-- ============================================================================

alter table public.institution_settings add column if not exists live_config jsonb not null
  default '{"enabled":true,"provider":"livekit","min_attendance_pct":70,"allow_recording":true,"recording_retention_days":90,"waiting_room_default":true}'::jsonb;

create table if not exists public.live_classes (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  title text not null,
  description text,
  subject_id uuid,
  class_id uuid,
  section_id uuid,
  academic_year_id uuid,
  semester_id uuid,
  assignment_id uuid,
  host_user_id uuid not null references auth.users(id) on delete restrict,
  host_staff_id uuid,
  meeting_code text not null unique,
  provider text not null default 'livekit' check (provider in ('livekit', 'jitsi', 'custom_webrtc')),
  provider_room_name text not null,
  scheduled_date date not null,
  starts_at time without time zone not null,
  ends_at time without time zone not null,
  timezone text not null default 'UTC',
  status text not null default 'scheduled' check (status in ('scheduled', 'live', 'ended', 'cancelled')),
  waiting_room_enabled boolean not null default true,
  recording_enabled boolean not null default false,
  is_locked boolean not null default false,
  max_participants integer not null default 100 check (max_participants between 2 and 1000),
  min_attendance_pct smallint not null default 70 check (min_attendance_pct between 1 and 100),
  shared_materials jsonb not null default '[]'::jsonb,
  started_at timestamptz,
  ended_at timestamptz,
  attendance_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint live_classes_time_range check (ends_at > starts_at)
);

create table if not exists public.live_class_participants (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  live_class_id uuid not null references public.live_classes(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  student_id uuid references public.students(id) on delete set null,
  display_name text not null,
  participant_role text not null default 'student' check (participant_role in ('host', 'cohost', 'student')),
  admission_status text not null default 'waiting' check (admission_status in ('waiting', 'admitted', 'removed', 'left')),
  is_muted boolean not null default false,
  is_video_on boolean not null default false,
  hand_raised boolean not null default false,
  joined_at timestamptz,
  left_at timestamptz,
  last_seen_at timestamptz not null default now(),
  unique (live_class_id, user_id)
);

-- Immutable join/leave sessions for accurate multi-rejoin live attendance calculation
create table if not exists public.live_class_attendance_sessions (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  live_class_id uuid not null references public.live_classes(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  student_id uuid references public.students(id) on delete set null,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.live_class_messages (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  live_class_id uuid not null references public.live_classes(id) on delete cascade,
  sender_user_id uuid not null references auth.users(id) on delete cascade,
  sender_name text not null,
  body text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.live_class_recordings (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  live_class_id uuid not null references public.live_classes(id) on delete cascade,
  file_attachment_id uuid references public.file_attachments(id) on delete set null,
  title text not null,
  duration_seconds integer not null default 0,
  size_bytes bigint not null default 0,
  retention_until date,
  status text not null default 'processing' check (status in ('processing', 'ready', 'failed', 'deleted')),
  recorded_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- ============================================================================
-- 5. CENTRALIZED NOTIFICATION DELIVERY LOGS
-- ============================================================================

create table if not exists public.notification_delivery_logs (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid references public.institutions(id) on delete cascade,
  notification_id uuid references public.notifications(id) on delete set null,
  recipient_user_id uuid references auth.users(id) on delete set null,
  event_type text not null,
  channel text not null check (channel in ('in_app', 'email', 'push', 'sms', 'whatsapp')),
  status text not null check (status in ('queued', 'sent', 'failed', 'skipped_unconfigured')),
  provider text,
  provider_message_id text,
  attempt_count integer not null default 1,
  last_error text,
  created_at timestamptz not null default now(),
  delivered_at timestamptz
);

-- ============================================================================
-- 6. SECURITY HELPER FOR LIVE CLASS AUTHORIZATION
-- ============================================================================

create or replace function public.can_access_live_class(p_institution uuid, p_live_class uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.live_classes lc
    where lc.id = p_live_class
      and lc.institution_id = p_institution
      and (
        lc.host_user_id = (select auth.uid())
        or public.has_institution_role(p_institution, array['super_admin', 'admin', 'principal', 'academic_coordinator']::text[])
        or (
          -- Enrolled student in the class/section ONLY
          public.has_institution_role(p_institution, array['student']::text[])
          and exists (
            select 1 from public.students s
            where s.institution_id = p_institution
              and s.user_id = (select auth.uid())
              and s.archived_at is null
              and s.active = true
              and (lc.class_id is null or s.class_id = lc.class_id)
              and (lc.section_id is null or s.section_id = lc.section_id)
          )
        )
        or (
          -- Verified parent may view schedule metadata (joining restricted server-side)
          public.has_institution_role(p_institution, array['parent']::text[])
          and exists (
            select 1 from public.students s
            where s.institution_id = p_institution
              and s.archived_at is null
              and (lc.class_id is null or s.class_id = lc.class_id)
              and (lc.section_id is null or s.section_id = lc.section_id)
              and public.is_verified_parent_of(p_institution, s.id)
          )
        )
      )
  );
$$;

revoke all on function public.can_access_live_class(uuid, uuid) from public, anon;
grant execute on function public.can_access_live_class(uuid, uuid) to authenticated;

-- ============================================================================
-- 7. ROW LEVEL SECURITY & GRANTS
-- ============================================================================

do $$
declare t text;
begin
  foreach t in array array[
    'platform_settings',
    'subscription_plans',
    'institution_subscriptions',
    'platform_discounts',
    'platform_invoices',
    'platform_payments',
    'platform_payment_reminders',
    'platform_broadcasts',
    'platform_broadcast_recipients',
    'platform_notification_templates',
    'institution_roles',
    'institution_role_permissions',
    'user_custom_roles',
    'staff_invitations',
    'live_classes',
    'live_class_participants',
    'live_class_attendance_sessions',
    'live_class_messages',
    'live_class_recordings',
    'notification_delivery_logs'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- Platform tables: strictly Super Admin only (except institution admins reading their own subscription/invoices/broadcasts)
drop policy if exists platform_settings_rw on public.platform_settings;
create policy platform_settings_rw on public.platform_settings for all to authenticated
  using (public.is_platform_super_admin())
  with check (public.is_platform_super_admin());

drop policy if exists subscription_plans_read on public.subscription_plans;
create policy subscription_plans_read on public.subscription_plans for select to authenticated
  using (public.is_platform_super_admin() or active = true);
drop policy if exists subscription_plans_write on public.subscription_plans;
create policy subscription_plans_write on public.subscription_plans for all to authenticated
  using (public.is_platform_super_admin())
  with check (public.is_platform_super_admin());

drop policy if exists institution_subs_read on public.institution_subscriptions;
create policy institution_subs_read on public.institution_subscriptions for select to authenticated
  using (public.is_platform_super_admin() or public.has_institution_role(institution_id, array['admin', 'principal']::text[]));
drop policy if exists institution_subs_write on public.institution_subscriptions;
create policy institution_subs_write on public.institution_subscriptions for all to authenticated
  using (public.is_platform_super_admin())
  with check (public.is_platform_super_admin());

-- Immutable discounts: SELECT + INSERT + status UPDATE (NO DELETE)
drop policy if exists platform_discounts_read on public.platform_discounts;
create policy platform_discounts_read on public.platform_discounts for select to authenticated
  using (public.is_platform_super_admin() or public.has_institution_role(institution_id, array['admin']::text[]));
drop policy if exists platform_discounts_insert on public.platform_discounts;
create policy platform_discounts_insert on public.platform_discounts for insert to authenticated
  with check (public.is_platform_super_admin());
drop policy if exists platform_discounts_update on public.platform_discounts;
create policy platform_discounts_update on public.platform_discounts for update to authenticated
  using (public.is_platform_super_admin())
  with check (public.is_platform_super_admin());

drop policy if exists platform_invoices_read on public.platform_invoices;
create policy platform_invoices_read on public.platform_invoices for select to authenticated
  using (public.is_platform_super_admin() or public.has_institution_role(institution_id, array['admin', 'principal', 'accountant']::text[]));
drop policy if exists platform_invoices_write on public.platform_invoices;
create policy platform_invoices_write on public.platform_invoices for insert to authenticated
  with check (public.is_platform_super_admin());
drop policy if exists platform_invoices_update on public.platform_invoices;
create policy platform_invoices_update on public.platform_invoices for update to authenticated
  using (public.is_platform_super_admin())
  with check (public.is_platform_super_admin());

-- Immutable platform payments (NO DELETE)
drop policy if exists platform_payments_read on public.platform_payments;
create policy platform_payments_read on public.platform_payments for select to authenticated
  using (public.is_platform_super_admin() or public.has_institution_role(institution_id, array['admin', 'principal']::text[]));
drop policy if exists platform_payments_insert on public.platform_payments;
create policy platform_payments_insert on public.platform_payments for insert to authenticated
  with check (public.is_platform_super_admin());
drop policy if exists platform_payments_update on public.platform_payments;
create policy platform_payments_update on public.platform_payments for update to authenticated
  using (public.is_platform_super_admin())
  with check (public.is_platform_super_admin());

drop policy if exists platform_reminders_rw on public.platform_payment_reminders;
create policy platform_reminders_rw on public.platform_payment_reminders for all to authenticated
  using (public.is_platform_super_admin())
  with check (public.is_platform_super_admin());

drop policy if exists platform_broadcasts_rw on public.platform_broadcasts;
create policy platform_broadcasts_rw on public.platform_broadcasts for all to authenticated
  using (public.is_platform_super_admin())
  with check (public.is_platform_super_admin());

drop policy if exists platform_broadcast_rcpt_read on public.platform_broadcast_recipients;
create policy platform_broadcast_rcpt_read on public.platform_broadcast_recipients for select to authenticated
  using (public.is_platform_super_admin() or recipient_user_id = (select auth.uid()));
drop policy if exists platform_broadcast_rcpt_insert on public.platform_broadcast_recipients;
create policy platform_broadcast_rcpt_insert on public.platform_broadcast_recipients for insert to authenticated
  with check (public.is_platform_super_admin());
drop policy if exists platform_broadcast_rcpt_update on public.platform_broadcast_recipients;
create policy platform_broadcast_rcpt_update on public.platform_broadcast_recipients for update to authenticated
  using (recipient_user_id = (select auth.uid()))
  with check (recipient_user_id = (select auth.uid()));

drop policy if exists platform_templates_rw on public.platform_notification_templates;
create policy platform_templates_rw on public.platform_notification_templates for all to authenticated
  using (public.is_platform_super_admin())
  with check (public.is_platform_super_admin());

-- Custom institutional roles & permissions
drop policy if exists inst_roles_read on public.institution_roles;
create policy inst_roles_read on public.institution_roles for select to authenticated
  using (public.is_platform_super_admin() or public.has_institution_role(institution_id, array['admin', 'principal', 'academic_coordinator', 'hr_manager']::text[]));
drop policy if exists inst_roles_write on public.institution_roles;
create policy inst_roles_write on public.institution_roles for all to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'super_admin']::text[]))
  with check (public.has_institution_role(institution_id, array['admin', 'super_admin']::text[]));

drop policy if exists inst_role_perms_read on public.institution_role_permissions;
create policy inst_role_perms_read on public.institution_role_permissions for select to authenticated
  using (public.is_platform_super_admin() or public.has_institution_role(institution_id, array['admin', 'principal', 'academic_coordinator', 'hr_manager']::text[]));
drop policy if exists inst_role_perms_write on public.institution_role_permissions;
create policy inst_role_perms_write on public.institution_role_permissions for all to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'super_admin']::text[]))
  with check (public.has_institution_role(institution_id, array['admin', 'super_admin']::text[]));

drop policy if exists user_custom_roles_read on public.user_custom_roles;
create policy user_custom_roles_read on public.user_custom_roles for select to authenticated
  using (user_id = (select auth.uid()) or public.has_institution_role(institution_id, array['admin', 'super_admin', 'principal']::text[]));
drop policy if exists user_custom_roles_write on public.user_custom_roles;
create policy user_custom_roles_write on public.user_custom_roles for all to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'super_admin']::text[]))
  with check (public.has_institution_role(institution_id, array['admin', 'super_admin']::text[]));

drop policy if exists staff_invitations_rw on public.staff_invitations;
create policy staff_invitations_rw on public.staff_invitations for all to authenticated
  using (public.is_platform_super_admin() or public.has_institution_role(institution_id, array['admin', 'super_admin']::text[]))
  with check (public.is_platform_super_admin() or public.has_institution_role(institution_id, array['admin', 'super_admin']::text[]));

-- ScopeOS Live RLS (strictly tenant + class/student isolated)
drop policy if exists live_classes_read on public.live_classes;
create policy live_classes_read on public.live_classes for select to authenticated
  using (public.can_access_live_class(institution_id, id));
drop policy if exists live_classes_write on public.live_classes;
create policy live_classes_write on public.live_classes for all to authenticated
  using (
    host_user_id = (select auth.uid())
    or public.has_institution_role(institution_id, array['admin', 'super_admin', 'principal', 'academic_coordinator']::text[])
  )
  with check (
    host_user_id = (select auth.uid())
    or public.has_institution_role(institution_id, array['admin', 'super_admin', 'principal', 'academic_coordinator']::text[])
  );

drop policy if exists live_participants_read on public.live_class_participants;
create policy live_participants_read on public.live_class_participants for select to authenticated
  using (user_id = (select auth.uid()) or public.can_access_live_class(institution_id, live_class_id));
drop policy if exists live_participants_write on public.live_class_participants;
create policy live_participants_write on public.live_class_participants for all to authenticated
  using (
    user_id = (select auth.uid())
    or exists (select 1 from public.live_classes lc where lc.id = live_class_id and lc.host_user_id = (select auth.uid()))
    or public.has_institution_role(institution_id, array['admin', 'super_admin', 'academic_coordinator']::text[])
  )
  with check (
    user_id = (select auth.uid())
    or exists (select 1 from public.live_classes lc where lc.id = live_class_id and lc.host_user_id = (select auth.uid()))
    or public.has_institution_role(institution_id, array['admin', 'super_admin', 'academic_coordinator']::text[])
  );

-- Immutable live attendance sessions (NO DELETE)
drop policy if exists live_att_sessions_read on public.live_class_attendance_sessions;
create policy live_att_sessions_read on public.live_class_attendance_sessions for select to authenticated
  using (
    user_id = (select auth.uid())
    or exists (select 1 from public.live_classes lc where lc.id = live_class_id and lc.host_user_id = (select auth.uid()))
    or public.has_institution_role(institution_id, array['admin', 'super_admin', 'principal', 'academic_coordinator', 'teacher']::text[])
  );
drop policy if exists live_att_sessions_insert on public.live_class_attendance_sessions;
create policy live_att_sessions_insert on public.live_class_attendance_sessions for insert to authenticated
  with check (user_id = (select auth.uid()) and public.can_access_live_class(institution_id, live_class_id));
drop policy if exists live_att_sessions_update on public.live_class_attendance_sessions;
create policy live_att_sessions_update on public.live_class_attendance_sessions for update to authenticated
  using (
    user_id = (select auth.uid())
    or exists (select 1 from public.live_classes lc where lc.id = live_class_id and lc.host_user_id = (select auth.uid()))
  )
  with check (
    user_id = (select auth.uid())
    or exists (select 1 from public.live_classes lc where lc.id = live_class_id and lc.host_user_id = (select auth.uid()))
  );

drop policy if exists live_messages_read on public.live_class_messages;
create policy live_messages_read on public.live_class_messages for select to authenticated
  using (public.can_access_live_class(institution_id, live_class_id));
drop policy if exists live_messages_insert on public.live_class_messages;
create policy live_messages_insert on public.live_class_messages for insert to authenticated
  with check (
    sender_user_id = (select auth.uid())
    and public.can_access_live_class(institution_id, live_class_id)
    and not public.has_institution_role(institution_id, array['parent']::text[])
  );

drop policy if exists live_recordings_read on public.live_class_recordings;
create policy live_recordings_read on public.live_class_recordings for select to authenticated
  using (
    public.can_access_live_class(institution_id, live_class_id)
    and status <> 'deleted'
  );
drop policy if exists live_recordings_write on public.live_class_recordings;
create policy live_recordings_write on public.live_class_recordings for all to authenticated
  using (
    exists (select 1 from public.live_classes lc where lc.id = live_class_id and lc.host_user_id = (select auth.uid()))
    or public.has_institution_role(institution_id, array['admin', 'super_admin', 'academic_coordinator']::text[])
  )
  with check (
    exists (select 1 from public.live_classes lc where lc.id = live_class_id and lc.host_user_id = (select auth.uid()))
    or public.has_institution_role(institution_id, array['admin', 'super_admin', 'academic_coordinator']::text[])
  );

-- Notification delivery logs (immutable: SELECT + INSERT only)
drop policy if exists notif_delivery_logs_read on public.notification_delivery_logs;
create policy notif_delivery_logs_read on public.notification_delivery_logs for select to authenticated
  using (
    public.is_platform_super_admin()
    or (institution_id is not null and public.has_institution_role(institution_id, array['admin']::text[]))
  );
drop policy if exists notif_delivery_logs_insert on public.notification_delivery_logs;
create policy notif_delivery_logs_insert on public.notification_delivery_logs for insert to authenticated
  with check (
    public.is_platform_super_admin()
    or institution_id is not null
  );

-- ============================================================================
-- 8. PERFORMANCE INDEXES
-- ============================================================================

create index if not exists idx_inst_subs_inst_status on public.institution_subscriptions(institution_id, status);
create index if not exists idx_platform_invoices_inst_status on public.platform_invoices(institution_id, status, due_date);
create index if not exists idx_platform_payments_inv on public.platform_payments(invoice_id);
create index if not exists idx_platform_discounts_inst on public.platform_discounts(institution_id, status);
create index if not exists idx_platform_broadcasts_created on public.platform_broadcasts(created_at desc);
create index if not exists idx_inst_roles_inst on public.institution_roles(institution_id) where active = true;
create index if not exists idx_user_custom_roles_user on public.user_custom_roles(institution_id, user_id) where active = true;
create index if not exists idx_staff_invitations_inst on public.staff_invitations(institution_id, status);
create index if not exists idx_live_classes_inst_date on public.live_classes(institution_id, scheduled_date desc, status);
create index if not exists idx_live_classes_class on public.live_classes(institution_id, class_id, section_id);
create index if not exists idx_live_att_sessions_lc on public.live_class_attendance_sessions(live_class_id, user_id);
create index if not exists idx_live_messages_lc on public.live_class_messages(live_class_id, created_at);
create index if not exists idx_notif_delivery_logs_created on public.notification_delivery_logs(created_at desc);

-- ============================================================================
-- 9. SEED DEFAULT PLATFORM NOTIFICATION TEMPLATES (INSTITUTION-INDEPENDENT)
-- ============================================================================

insert into public.platform_notification_templates (event_key, name, channel, subject_template, body_template)
values
  ('account_invitation', 'Account Invitation', 'email', 'You are invited to {{institution_name}} on ScopeOS', 'Hello {{full_name}}, your institutional account has been provisioned. Activate it using your secure invitation link.'),
  ('upcoming_7d', 'Subscription Reminder (7 Days Before Due)', 'in_app', 'Upcoming Invoice Due: {{invoice_number}}', 'Your ScopeOS subscription invoice {{invoice_number}} ({{amount}}) is due on {{due_date}}.'),
  ('overdue_3d', 'Subscription Overdue Reminder (3 Days)', 'in_app', 'Payment Overdue: {{invoice_number}}', 'Invoice {{invoice_number}} ({{amount}}) is now 3 days past due. Please complete payment to maintain uninterrupted service.'),
  ('live_class_scheduled', 'Live Class Scheduled', 'in_app', 'Live Class: {{title}}', '{{title}} is scheduled on {{date}} from {{starts_at}} to {{ends_at}} ({{timezone}}).'),
  ('live_class_started', 'Live Class Started', 'in_app', 'Live Now: {{title}}', 'Your class {{title}} has started. Join now from ScopeOS Live.')
on conflict (event_key) do nothing;

-- ============================================================================
-- 10. SUPER ADMIN PROVISIONING & STATUS RPCs (SAFE IF NOT ALREADY PRESENT)
-- ============================================================================

create or replace function public.create_platform_institution(
  p_name text,
  p_slug text default null,
  p_timezone text default 'UTC',
  p_currency text default 'USD',
  p_tier text default 'standard'
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_slug text;
begin
  if not public.is_platform_super_admin() then
    raise exception using errcode = '42501', message = 'Platform Super Admin access required';
  end if;
  v_slug := coalesce(nullif(lower(regexp_replace(btrim(p_slug), '[^a-zA-Z0-9-]+', '-', 'g')), ''), lower(regexp_replace(btrim(p_name), '[^a-zA-Z0-9]+', '-', 'g')) || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 5));

  insert into public.institutions (name, slug, active, subscription_tier, timezone, currency_code, lifecycle_status)
  values (btrim(p_name), v_slug, true, coalesce(nullif(btrim(p_tier), ''), 'standard'), coalesce(nullif(btrim(p_timezone), ''), 'UTC'), upper(coalesce(nullif(btrim(p_currency), ''), 'USD')), 'active')
  returning id into v_id;

  insert into public.institution_settings (institution_id, legal_name, timezone, currency_code)
  values (v_id, btrim(p_name), coalesce(nullif(btrim(p_timezone), ''), 'UTC'), upper(coalesce(nullif(btrim(p_currency), ''), 'USD')))
  on conflict (institution_id) do nothing;

  insert into public.audit_logs (institution_id, actor_user_id, module_name, action_name, resource_type, resource_id, summary)
  values (v_id, (select auth.uid()), 'Platform', 'INSTITUTION_PROVISIONED', 'institution', v_id::text, 'Provisioned institution ' || btrim(p_name));

  return v_id;
end;
$$;

create or replace function public.set_platform_institution_status(
  p_institution_id uuid,
  p_active boolean,
  p_reason text default null
) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_super_admin() then
    raise exception using errcode = '42501', message = 'Platform Super Admin access required';
  end if;
  update public.institutions
  set active = p_active,
      lifecycle_status = case when p_active then 'active' else 'suspended' end,
      suspended_reason = case when p_active then null else nullif(btrim(p_reason), '') end
  where id = p_institution_id;

  insert into public.audit_logs (institution_id, actor_user_id, module_name, action_name, resource_type, resource_id, summary)
  values (p_institution_id, (select auth.uid()), 'Platform', case when p_active then 'INSTITUTION_REACTIVATED' else 'INSTITUTION_SUSPENDED' end, 'institution', p_institution_id::text, case when p_active then 'Reactivated institution' else 'Suspended institution: ' || coalesce(p_reason, 'Policy action') end);
end;
$$;

revoke all on function public.create_platform_institution(text, text, text, text, text) from public, anon;
revoke all on function public.set_platform_institution_status(uuid, boolean, text) from public, anon;
grant execute on function public.create_platform_institution(text, text, text, text, text) to authenticated;
grant execute on function public.set_platform_institution_status(uuid, boolean, text) to authenticated;

commit;
