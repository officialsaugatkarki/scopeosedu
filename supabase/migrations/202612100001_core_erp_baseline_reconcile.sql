-- Migration 1: Reconcile core & ERP baseline tables, helper functions, and transactional RPCs
-- Safe & idempotent: preserves all existing data and objects while ensuring fresh environments match production.

begin;

create extension if not exists pgcrypto;

-- 1. Core Institutions & Memberships
create table if not exists public.institutions (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.institution_memberships (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (institution_id, user_id)
);

-- Centralized role helper used by RLS policies and guarded RPCs
create or replace function public.has_institution_role(
  p_institution uuid,
  p_roles text[]
) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.institution_memberships m
    where m.institution_id = p_institution
      and m.user_id = (select auth.uid())
      and m.active = true
      and (
        m.role = any(p_roles)
        or (m.role in ('super_admin', 'principal') and 'admin' = any(p_roles))
      )
  );
$$;

revoke all on function public.has_institution_role(uuid, text[]) from public;
grant execute on function public.has_institution_role(uuid, text[]) to authenticated;

-- 2. Staff & Students Core Tables
create table if not exists public.institution_staff (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  employee_number text not null,
  full_name text not null,
  employee_type text not null default 'staff',
  department text,
  job_title text,
  email text,
  phone text,
  employment_status text not null default 'active',
  contract_type text,
  joining_date date,
  qualification text,
  experience_years numeric(4,1),
  created_at timestamptz not null default now(),
  unique (institution_id, employee_number),
  unique (institution_id, id)
);

create table if not exists public.admission_applications (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  application_number text not null default ('APP-' || to_char(now(), 'YYYY') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6))),
  full_name text not null,
  date_of_birth date not null,
  gender text,
  address text,
  previous_institution text,
  previous_qualifications text,
  desired_program text not null,
  guardian_name text not null,
  guardian_phone text not null,
  guardian_email text,
  status text not null default 'pending',
  stream_name text,
  entrance_score numeric(6,2),
  documents_verified boolean not null default false,
  internal_remarks text,
  campaign_id uuid,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (institution_id, application_number),
  unique (institution_id, id)
);

create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  admission_application_id uuid references public.admission_applications(id) on delete set null,
  admission_number text not null,
  full_name text not null,
  program text not null,
  active boolean not null default true,
  blood_group text,
  roll_number text,
  stream_name text,
  batch_label text,
  financial_hold boolean not null default false,
  date_of_birth date,
  gender text,
  email text,
  phone text,
  address text,
  enrolled_on date not null default current_date,
  archived_at timestamptz,
  program_id uuid,
  academic_year_id uuid,
  class_id uuid,
  section_id uuid,
  created_at timestamptz not null default now(),
  unique (institution_id, admission_number),
  unique (institution_id, id)
);

-- 3. Library Core Tables
create table if not exists public.library_books (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  title text not null,
  author text not null,
  isbn text,
  publisher text,
  category text,
  edition text,
  created_at timestamptz not null default now(),
  unique (institution_id, id)
);

create table if not exists public.library_book_copies (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  book_id uuid not null references public.library_books(id) on delete cascade,
  copy_number text not null,
  created_at timestamptz not null default now(),
  unique (institution_id, copy_number),
  unique (institution_id, id)
);

create table if not exists public.library_issues (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  copy_id uuid not null references public.library_book_copies(id) on delete restrict,
  student_id uuid references public.students(id) on delete restrict,
  issued_on date not null default current_date,
  due_on date not null,
  returned_at timestamptz,
  created_at timestamptz not null default now()
);

-- 4. Attendance, Legacy Fees, Exams, Timetable Core Tables
create table if not exists public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  attendance_date date not null,
  status text not null check (status in ('present', 'absent', 'late', 'excused')),
  recorded_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (institution_id, student_id, attendance_date)
);

create table if not exists public.student_fee_charges (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete restrict,
  description text not null,
  category text not null,
  amount_paisa bigint not null check (amount_paisa > 0),
  due_date date not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.student_fee_payments (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  charge_id uuid not null references public.student_fee_charges(id) on delete restrict,
  amount_paisa bigint not null check (amount_paisa > 0),
  method text not null,
  request_id uuid,
  recorded_by uuid references auth.users(id) on delete set null,
  recorded_at timestamptz not null default now(),
  unique (institution_id, request_id)
);

create table if not exists public.examinations (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  title text not null,
  program text not null,
  subject text not null,
  exam_date date not null,
  maximum_marks integer not null check (maximum_marks > 0),
  published_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (institution_id, id)
);

create table if not exists public.examination_marks (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  examination_id uuid not null references public.examinations(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  marks numeric(7,2) not null check (marks >= 0),
  recorded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (examination_id, student_id)
);

create table if not exists public.timetable_events (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  program text not null,
  subject text not null,
  event_date date not null,
  starts_at time without time zone not null,
  ends_at time without time zone not null,
  room text,
  teacher text,
  event_type text not null check (event_type in ('class', 'lab', 'exam', 'break', 'meeting')),
  created_at timestamptz not null default now()
);

-- 5. ERP Phase 3-10 Tables
create table if not exists public.academic_sessions (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  academic_year_id uuid not null,
  name text not null,
  session_type text not null default 'semester',
  starts_on date not null,
  ends_on date not null,
  is_current boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.student_enrollments (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  academic_year_id uuid not null,
  program_id uuid,
  class_id uuid,
  section_id uuid,
  stream_name text,
  batch_label text,
  roll_number text,
  status text not null default 'active',
  enrolled_on date not null default current_date,
  completed_on date,
  remarks text,
  created_at timestamptz not null default now()
);

create table if not exists public.student_notes_records (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  record_type text not null,
  title text not null,
  details text,
  recorded_on date not null default current_date,
  created_at timestamptz not null default now()
);

create table if not exists public.admission_campaigns (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  title text not null,
  program_name text not null,
  class_name text,
  stream_name text,
  starts_on date not null,
  deadline date not null,
  capacity integer not null default 60,
  application_fee_paisa bigint not null default 0,
  eligibility text,
  required_documents text,
  status text not null default 'open' check (status in ('not_started', 'open', 'closed')),
  created_at timestamptz not null default now()
);

create table if not exists public.admission_stage_logs (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  application_id uuid not null references public.admission_applications(id) on delete cascade,
  from_status text not null,
  to_status text not null,
  remarks text,
  changed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.staff_attendance_records (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  staff_id uuid not null references public.institution_staff(id) on delete cascade,
  attendance_date date not null,
  status text not null,
  check_in text,
  check_out text,
  created_at timestamptz not null default now(),
  unique (institution_id, staff_id, attendance_date)
);

create table if not exists public.staff_leaves (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  staff_id uuid not null references public.institution_staff(id) on delete cascade,
  leave_type text not null,
  starts_on date not null,
  ends_on date not null,
  reason text,
  status text not null default 'pending',
  created_at timestamptz not null default now()
);

create table if not exists public.salary_structures (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  staff_id uuid not null references public.institution_staff(id) on delete cascade,
  basic_salary_paisa bigint not null default 0,
  house_allowance_paisa bigint not null default 0,
  transport_allowance_paisa bigint not null default 0,
  teaching_allowance_paisa bigint not null default 0,
  medical_allowance_paisa bigint not null default 0,
  other_allowance_paisa bigint not null default 0,
  pf_rate_bps integer not null default 0,
  ssf_rate_bps integer not null default 0,
  tax_rate_bps integer not null default 0,
  other_deduction_paisa bigint not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.employee_loans_advances (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  staff_id uuid not null references public.institution_staff(id) on delete cascade,
  kind text not null check (kind in ('advance', 'loan')),
  principal_paisa bigint not null,
  monthly_installment_paisa bigint not null,
  remaining_paisa bigint not null,
  status text not null default 'active',
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.payroll_periods (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  period_year integer not null,
  period_month integer not null,
  label text not null,
  status text not null default 'open' check (status in ('open', 'closed')),
  created_at timestamptz not null default now(),
  unique (institution_id, period_year, period_month)
);

create table if not exists public.payroll_items (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  period_id uuid not null references public.payroll_periods(id) on delete cascade,
  staff_id uuid not null references public.institution_staff(id) on delete cascade,
  basic_paisa bigint not null default 0,
  total_allowances_paisa bigint not null default 0,
  gross_paisa bigint not null default 0,
  tax_deduction_paisa bigint not null default 0,
  pf_deduction_paisa bigint not null default 0,
  ssf_deduction_paisa bigint not null default 0,
  loan_deduction_paisa bigint not null default 0,
  total_deductions_paisa bigint not null default 0,
  net_paisa bigint not null default 0,
  paid_paisa bigint not null default 0,
  status text not null default 'pending_approval',
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  unique (institution_id, period_id, staff_id)
);

create table if not exists public.chart_of_accounts (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  code text not null,
  name text not null,
  account_type text not null check (account_type in ('asset', 'liability', 'equity', 'income', 'expense')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (institution_id, code)
);

create table if not exists public.bank_cash_accounts (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  account_name text not null,
  account_type text not null check (account_type in ('cash', 'bank')),
  bank_name text,
  account_number text,
  chart_account_id uuid references public.chart_of_accounts(id) on delete set null,
  opening_balance_paisa bigint not null default 0,
  current_balance_paisa bigint not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.accounting_vouchers (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  voucher_number text not null,
  voucher_type text not null,
  voucher_date date not null default current_date,
  reference text,
  narration text not null,
  status text not null default 'draft' check (status in ('draft', 'posted', 'reversed')),
  total_debit_paisa bigint not null default 0,
  total_credit_paisa bigint not null default 0,
  reversed_voucher_id uuid,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (institution_id, voucher_number)
);

create table if not exists public.journal_lines (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  voucher_id uuid not null references public.accounting_vouchers(id) on delete cascade,
  account_id uuid not null references public.chart_of_accounts(id) on delete restrict,
  debit_paisa bigint not null default 0 check (debit_paisa >= 0),
  credit_paisa bigint not null default 0 check (credit_paisa >= 0),
  description text,
  created_at timestamptz not null default now()
);

create table if not exists public.salary_payments (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  payroll_item_id uuid not null references public.payroll_items(id) on delete restrict,
  amount_paisa bigint not null check (amount_paisa > 0),
  method text not null,
  payment_date date not null default current_date,
  reference_no text,
  voucher_id uuid references public.accounting_vouchers(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.bank_transactions (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  bank_account_id uuid not null references public.bank_cash_accounts(id) on delete restrict,
  txn_date date not null default current_date,
  txn_type text not null,
  amount_paisa bigint not null,
  reference text,
  description text,
  reconciled boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.fee_structures (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  name text not null,
  category text not null,
  frequency text not null,
  amount_paisa bigint not null check (amount_paisa > 0),
  program_id uuid,
  class_id uuid,
  academic_year_id uuid,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.fee_scholarships (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  title text not null,
  scholarship_type text not null,
  discount_kind text not null check (discount_kind in ('percent', 'fixed')),
  discount_value numeric(12,2) not null check (discount_value >= 0),
  status text not null default 'approved',
  approved_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.fee_invoices (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  invoice_number text not null,
  student_id uuid not null references public.students(id) on delete restrict,
  issue_date date not null default current_date,
  due_date date not null,
  subtotal_paisa bigint not null default 0,
  discount_paisa bigint not null default 0,
  fine_paisa bigint not null default 0,
  total_paisa bigint not null default 0,
  paid_paisa bigint not null default 0,
  status text not null default 'unpaid',
  notes text,
  academic_session_id uuid,
  created_at timestamptz not null default now(),
  unique (institution_id, invoice_number)
);

create table if not exists public.fee_invoice_items (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  invoice_id uuid not null references public.fee_invoices(id) on delete cascade,
  description text not null,
  category text not null,
  amount_paisa bigint not null,
  created_at timestamptz not null default now()
);

create table if not exists public.grading_scales (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  scheme_id uuid,
  grade_label text not null,
  min_percentage numeric(5,2) not null,
  max_percentage numeric(5,2) not null,
  grade_point numeric(4,2) not null,
  remarks text,
  created_at timestamptz not null default now()
);

create table if not exists public.notices (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  title text not null,
  body text not null,
  category text not null default 'general',
  priority text not null default 'normal',
  target_audience text not null default 'all',
  status text not null default 'published',
  publish_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.transport_vehicles (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  registration_number text not null,
  vehicle_name text not null,
  driver_name text not null,
  driver_phone text,
  capacity integer not null default 30,
  status text not null default 'active',
  created_at timestamptz not null default now()
);

create table if not exists public.transport_routes (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  vehicle_id uuid references public.transport_vehicles(id) on delete set null,
  route_name text not null,
  stops text not null,
  monthly_fee_paisa bigint not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.transport_assignments (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  route_id uuid not null references public.transport_routes(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  stop_name text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.hostels (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  name text not null,
  hostel_type text not null,
  warden_name text,
  total_floors integer not null default 1,
  created_at timestamptz not null default now()
);

create table if not exists public.hostel_rooms (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  hostel_id uuid not null references public.hostels(id) on delete cascade,
  room_number text not null,
  floor_number integer not null default 1,
  capacity integer not null default 2,
  monthly_fee_paisa bigint not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.hostel_allocations (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  room_id uuid not null references public.hostel_rooms(id) on delete restrict,
  student_id uuid not null references public.students(id) on delete cascade,
  bed_label text,
  checked_in_on date not null default current_date,
  deposit_paisa bigint not null default 0,
  status text not null default 'active',
  created_at timestamptz not null default now()
);

create table if not exists public.institutional_assets (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  asset_code text not null,
  name text not null,
  category text not null,
  vendor_name text,
  purchase_date date,
  purchase_cost_paisa bigint not null default 0,
  quantity integer not null default 1,
  assigned_to text,
  status text not null default 'available',
  created_at timestamptz not null default now(),
  unique (institution_id, asset_code)
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null,
  module_name text not null,
  action_name text not null,
  entity_id text,
  summary text not null,
  created_at timestamptz not null default now()
);

-- 6. Baseline RPCs if missing (safe CREATE OR REPLACE)
create or replace function public.review_admission_application(
  p_application_id uuid,
  p_decision text
) returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_inst uuid;
  v_prev text;
begin
  select institution_id, status into v_inst, v_prev
  from public.admission_applications
  where id = p_application_id
  for update;

  if v_inst is null then
    raise exception using errcode = 'P0002', message = 'Application not found';
  end if;

  if auth.uid() is null or not public.has_institution_role(v_inst, array['admin', 'admission_officer']::text[]) then
    raise exception using errcode = '42501', message = 'Admission review permission required';
  end if;

  if p_decision not in ('approved', 'rejected') then
    raise exception using errcode = '22023', message = 'Invalid decision';
  end if;

  update public.admission_applications
  set status = p_decision,
      reviewed_by = auth.uid(),
      reviewed_at = now()
  where id = p_application_id;

  insert into public.admission_stage_logs(institution_id, application_id, from_status, to_status, remarks, changed_by)
  values (v_inst, p_application_id, v_prev, p_decision, 'Reviewed by authorized officer', auth.uid());
end;
$$;

revoke all on function public.review_admission_application(uuid, text) from public, anon;
grant execute on function public.review_admission_application(uuid, text) to authenticated;

create or replace function public.convert_admission_to_student(
  p_application_id uuid
) returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_app record;
  v_student_id uuid;
  v_adm_no text;
begin
  select * into v_app
  from public.admission_applications
  where id = p_application_id
  for update;

  if v_app is null then
    raise exception using errcode = 'P0002', message = 'Application not found';
  end if;

  if auth.uid() is null or not public.has_institution_role(v_app.institution_id, array['admin', 'admission_officer']::text[]) then
    raise exception using errcode = '42501', message = 'Administrator permission required';
  end if;

  if v_app.status not in ('approved', 'confirmed') then
    raise exception using errcode = '22023', message = 'Application must be approved before conversion';
  end if;

  if exists (select 1 from public.students where admission_application_id = p_application_id) then
    raise exception using errcode = '23505', message = 'Application already converted to student';
  end if;

  v_adm_no := 'HCC-' || to_char(now(), 'YYYY') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 5));

  insert into public.students (
    institution_id, admission_application_id, admission_number, full_name, program,
    stream_name, date_of_birth, gender, email, phone, address, active, enrolled_on
  ) values (
    v_app.institution_id, v_app.id, v_adm_no, v_app.full_name, v_app.desired_program,
    v_app.stream_name, v_app.date_of_birth,
    case when v_app.gender in ('female','male','non_binary','prefer_not_to_say') then v_app.gender else null end,
    v_app.guardian_email, v_app.guardian_phone, v_app.address, true, current_date
  ) returning id into v_student_id;

  update public.admission_applications set status = 'confirmed' where id = p_application_id;

  return v_student_id;
end;
$$;

revoke all on function public.convert_admission_to_student(uuid) from public, anon;
grant execute on function public.convert_admission_to_student(uuid) to authenticated;

create or replace function public.register_library_book(
  p_institution uuid,
  p_title text,
  p_author text,
  p_isbn text,
  p_publisher text,
  p_category text,
  p_edition text,
  p_quantity integer
) returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_book_id uuid;
  v_i integer;
  v_prefix text;
begin
  if auth.uid() is null or not public.has_institution_role(p_institution, array['admin', 'librarian']::text[]) then
    raise exception using errcode = '42501', message = 'Library access required';
  end if;
  if p_quantity is null or p_quantity < 1 or p_quantity > 100 then
    raise exception using errcode = '22023', message = 'Quantity must be between 1 and 100';
  end if;

  insert into public.library_books (institution_id, title, author, isbn, publisher, category, edition)
  values (p_institution, btrim(p_title), btrim(p_author), nullif(btrim(p_isbn), ''), nullif(btrim(p_publisher), ''), nullif(btrim(p_category), ''), nullif(btrim(p_edition), ''))
  returning id into v_book_id;

  v_prefix := 'LIB-' || upper(substr(replace(v_book_id::text, '-', ''), 1, 6));
  for v_i in 1..p_quantity loop
    insert into public.library_book_copies (institution_id, book_id, copy_number)
    values (p_institution, v_book_id, v_prefix || '-' || lpad(v_i::text, 3, '0'));
  end loop;

  return v_book_id;
end;
$$;

revoke all on function public.register_library_book(uuid, text, text, text, text, text, text, integer) from public, anon;
grant execute on function public.register_library_book(uuid, text, text, text, text, text, text, integer) to authenticated;

create or replace function public.issue_library_copy(
  p_institution uuid,
  p_copy uuid,
  p_student uuid,
  p_due date
) returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_issue_id uuid;
begin
  if auth.uid() is null or not public.has_institution_role(p_institution, array['admin', 'librarian']::text[]) then
    raise exception using errcode = '42501', message = 'Library access required';
  end if;

  perform 1 from public.library_book_copies where id = p_copy and institution_id = p_institution for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Book copy not found';
  end if;

  if exists (select 1 from public.library_issues where institution_id = p_institution and copy_id = p_copy and returned_at is null) then
    raise exception using errcode = '23P01', message = 'Book copy is already on loan';
  end if;

  insert into public.library_issues (institution_id, copy_id, student_id, issued_on, due_on)
  values (p_institution, p_copy, p_student, current_date, p_due)
  returning id into v_issue_id;

  return v_issue_id;
end;
$$;

revoke all on function public.issue_library_copy(uuid, uuid, uuid, date) from public, anon;
grant execute on function public.issue_library_copy(uuid, uuid, uuid, date) to authenticated;

create or replace function public.return_library_copy(
  p_issue uuid
) returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_inst uuid;
begin
  select institution_id into v_inst from public.library_issues where id = p_issue and returned_at is null for update;
  if v_inst is null then
    raise exception using errcode = 'P0002', message = 'Active loan not found';
  end if;
  if auth.uid() is null or not public.has_institution_role(v_inst, array['admin', 'librarian']::text[]) then
    raise exception using errcode = '42501', message = 'Library access required';
  end if;

  update public.library_issues set returned_at = now() where id = p_issue;
end;
$$;

revoke all on function public.return_library_copy(uuid) from public, anon;
grant execute on function public.return_library_copy(uuid) to authenticated;

create or replace function public.record_offline_fee_payment(
  p_institution uuid,
  p_charge uuid,
  p_amount bigint,
  p_method text,
  p_request uuid
) returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_charge record;
  v_paid bigint;
  v_payment_id uuid;
begin
  if auth.uid() is null or not public.has_institution_role(p_institution, array['admin', 'accountant']::text[]) then
    raise exception using errcode = '42501', message = 'Accounts administrator access required';
  end if;

  select * into v_charge from public.student_fee_charges where id = p_charge and institution_id = p_institution for update;
  if v_charge is null then
    raise exception using errcode = 'P0002', message = 'Fee charge not found';
  end if;

  select coalesce(sum(amount_paisa), 0) into v_paid from public.student_fee_payments where charge_id = p_charge;
  if p_amount <= 0 or (v_paid + p_amount) > v_charge.amount_paisa then
    raise exception using errcode = '22023', message = 'Invalid payment amount or exceeds remaining balance';
  end if;

  insert into public.student_fee_payments (institution_id, charge_id, amount_paisa, method, request_id, recorded_by)
  values (p_institution, p_charge, p_amount, p_method, p_request, auth.uid())
  returning id into v_payment_id;

  return v_payment_id;
end;
$$;

revoke all on function public.record_offline_fee_payment(uuid, uuid, bigint, text, uuid) from public, anon;
grant execute on function public.record_offline_fee_payment(uuid, uuid, bigint, text, uuid) to authenticated;

create or replace function public.publish_examination(
  p_institution uuid,
  p_exam uuid
) returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.has_institution_role(p_institution, array['admin', 'academic_coordinator']::text[]) then
    raise exception using errcode = '42501', message = 'Academic administrator access required';
  end if;
  if not exists (select 1 from public.examination_marks where institution_id = p_institution and examination_id = p_exam) then
    raise exception using errcode = '22023', message = 'Add at least one mark before publishing';
  end if;
  update public.examinations
  set published_at = now()
  where id = p_exam and institution_id = p_institution;
end;
$$;

revoke all on function public.publish_examination(uuid, uuid) from public, anon;
grant execute on function public.publish_examination(uuid, uuid) to authenticated;

create or replace function public.post_accounting_voucher(
  p_institution uuid,
  p_voucher uuid
) returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_debit bigint;
  v_credit bigint;
begin
  if auth.uid() is null or not public.has_institution_role(p_institution, array['admin', 'accountant']::text[]) then
    raise exception using errcode = '42501', message = 'Accounts administrator access required';
  end if;

  select coalesce(sum(debit_paisa), 0), coalesce(sum(credit_paisa), 0)
  into v_debit, v_credit
  from public.journal_lines
  where institution_id = p_institution and voucher_id = p_voucher;

  if v_debit <= 0 or v_debit <> v_credit then
    raise exception using errcode = '22023', message = 'Voucher debits and credits must be positive and balanced';
  end if;

  update public.accounting_vouchers
  set status = 'posted',
      total_debit_paisa = v_debit,
      total_credit_paisa = v_credit
  where id = p_voucher and institution_id = p_institution and status = 'draft';
end;
$$;

revoke all on function public.post_accounting_voucher(uuid, uuid) from public, anon;
grant execute on function public.post_accounting_voucher(uuid, uuid) to authenticated;

create or replace function public.reverse_accounting_voucher(
  p_institution uuid,
  p_voucher uuid,
  p_reason text
) returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_orig record;
  v_rev_id uuid;
begin
  if auth.uid() is null or not public.has_institution_role(p_institution, array['admin', 'accountant']::text[]) then
    raise exception using errcode = '42501', message = 'Accounts administrator access required';
  end if;

  select * into v_orig from public.accounting_vouchers where id = p_voucher and institution_id = p_institution and status = 'posted' for update;
  if v_orig is null then
    raise exception using errcode = 'P0002', message = 'Posted voucher not found';
  end if;

  insert into public.accounting_vouchers (
    institution_id, voucher_number, voucher_type, voucher_date, reference, narration,
    status, total_debit_paisa, total_credit_paisa, reversed_voucher_id, created_by
  ) values (
    p_institution, 'REV-' || v_orig.voucher_number || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 4)),
    'reversal', current_date, v_orig.voucher_number, coalesce(nullif(btrim(p_reason), ''), 'Reversal of ' || v_orig.voucher_number),
    'posted', v_orig.total_credit_paisa, v_orig.total_debit_paisa, v_orig.id, auth.uid()
  ) returning id into v_rev_id;

  insert into public.journal_lines (institution_id, voucher_id, account_id, debit_paisa, credit_paisa, description)
  select p_institution, v_rev_id, account_id, credit_paisa, debit_paisa, 'Reversal: ' || coalesce(description, '')
  from public.journal_lines
  where voucher_id = p_voucher and institution_id = p_institution;

  update public.accounting_vouchers set status = 'reversed' where id = p_voucher;

  return v_rev_id;
end;
$$;

revoke all on function public.reverse_accounting_voucher(uuid, uuid, text) from public, anon;
grant execute on function public.reverse_accounting_voucher(uuid, uuid, text) to authenticated;

create or replace function public.record_invoice_payment(
  p_institution uuid,
  p_invoice uuid,
  p_amount bigint,
  p_method text,
  p_bank_account uuid,
  p_reference text,
  p_request uuid
) returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_inv record;
  v_new_paid bigint;
begin
  if auth.uid() is null or not public.has_institution_role(p_institution, array['admin', 'accountant']::text[]) then
    raise exception using errcode = '42501', message = 'Accounts administrator access required';
  end if;
  select * into v_inv from public.fee_invoices where id = p_invoice and institution_id = p_institution for update;
  if v_inv is null then
    raise exception using errcode = 'P0002', message = 'Invoice not found';
  end if;
  if p_amount <= 0 or (v_inv.paid_paisa + p_amount) > v_inv.total_paisa then
    raise exception using errcode = '22023', message = 'Payment exceeds remaining invoice balance';
  end if;
  v_new_paid := v_inv.paid_paisa + p_amount;
  update public.fee_invoices
  set paid_paisa = v_new_paid,
      status = case when v_new_paid >= v_inv.total_paisa then 'paid' else 'partially_paid' end
  where id = p_invoice;
  if p_bank_account is not null then
    update public.bank_cash_accounts set current_balance_paisa = current_balance_paisa + p_amount
    where id = p_bank_account and institution_id = p_institution;
    insert into public.bank_transactions (institution_id, bank_account_id, txn_date, txn_type, amount_paisa, reference, description)
    values (p_institution, p_bank_account, current_date, 'deposit', p_amount, coalesce(p_reference, v_inv.invoice_number), 'Fee invoice payment ' || v_inv.invoice_number);
  end if;
end;
$$;

revoke all on function public.record_invoice_payment(uuid, uuid, bigint, text, uuid, text, uuid) from public, anon;
grant execute on function public.record_invoice_payment(uuid, uuid, bigint, text, uuid, text, uuid) to authenticated;

create or replace function public.post_payroll_payment(
  p_institution uuid,
  p_item uuid,
  p_amount bigint,
  p_method text,
  p_bank_account uuid,
  p_reference text
) returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_item record;
  v_new_paid bigint;
  v_pay_id uuid;
begin
  if auth.uid() is null or not public.has_institution_role(p_institution, array['admin', 'accountant', 'hr_manager']::text[]) then
    raise exception using errcode = '42501', message = 'Payroll authorization required';
  end if;
  select * into v_item from public.payroll_items where id = p_item and institution_id = p_institution for update;
  if v_item is null or v_item.status not in ('approved', 'partially_paid') then
    raise exception using errcode = '22023', message = 'Approved payroll item not found';
  end if;
  if p_amount <= 0 or (v_item.paid_paisa + p_amount) > v_item.net_paisa then
    raise exception using errcode = '22023', message = 'Payment exceeds remaining net salary';
  end if;
  v_new_paid := v_item.paid_paisa + p_amount;
  insert into public.salary_payments (institution_id, payroll_item_id, amount_paisa, method, payment_date, reference_no)
  values (p_institution, p_item, p_amount, p_method, current_date, p_reference)
  returning id into v_pay_id;
  update public.payroll_items
  set paid_paisa = v_new_paid,
      status = case when v_new_paid >= v_item.net_paisa then 'paid' else 'partially_paid' end
  where id = p_item;
  if p_bank_account is not null then
    update public.bank_cash_accounts set current_balance_paisa = current_balance_paisa - p_amount
    where id = p_bank_account and institution_id = p_institution;
    insert into public.bank_transactions (institution_id, bank_account_id, txn_date, txn_type, amount_paisa, reference, description)
    values (p_institution, p_bank_account, current_date, 'withdrawal', p_amount, p_reference, 'Salary disbursement');
  end if;
  return v_pay_id;
end;
$$;

revoke all on function public.post_payroll_payment(uuid, uuid, bigint, text, uuid, text) from public, anon;
grant execute on function public.post_payroll_payment(uuid, uuid, bigint, text, uuid, text) to authenticated;

commit;
