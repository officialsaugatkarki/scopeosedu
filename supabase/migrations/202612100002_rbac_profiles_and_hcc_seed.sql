-- Migration 2: Complete RBAC roles, user profiles, student account linkage, HCC seed, and timetable conflict upgrades

begin;

-- 1. Expand institutional membership roles (including student & super_admin)
alter table public.institution_memberships drop constraint if exists institution_memberships_role_check;
alter table public.institution_memberships add constraint institution_memberships_role_check
  check (role in (
    'super_admin',
    'admin',
    'principal',
    'academic_coordinator',
    'accountant',
    'hr_manager',
    'admission_officer',
    'staff',
    'librarian',
    'teacher',
    'receptionist',
    'parent',
    'student'
  ));

-- 2. User profiles & account lifecycle metadata (no secrets/tokens stored)
create table if not exists public.user_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  institution_id uuid references public.institutions(id) on delete set null,
  full_name text,
  email text,
  phone text,
  avatar_file_id uuid,
  account_status text not null default 'active' check (account_status in ('active', 'deactivated', 'suspended', 'pending')),
  mfa_enabled boolean not null default false,
  last_login_at timestamptz,
  last_login_ip text,
  password_changed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_profiles_lengths check (
    length(coalesce(full_name, '')) <= 150
    and length(coalesce(email, '')) <= 254
    and length(coalesce(phone, '')) <= 40
  )
);

-- 3. Extend students table for controlled onboarding, photographs, and status
alter table public.students add column if not exists user_id uuid references auth.users(id) on delete set null;
alter table public.students add column if not exists status text not null default 'active';
alter table public.students add column if not exists photo_file_id uuid;
alter table public.students add column if not exists admission_date date not null default current_date;

alter table public.students drop constraint if exists students_status_check;
alter table public.students add constraint students_status_check
  check (status in ('active', 'inactive', 'graduated', 'transferred', 'withdrawn', 'archived'));

create unique index if not exists students_institution_user_unique
  on public.students(institution_id, user_id)
  where user_id is not null;

-- 4. Extend institution_settings for logo, grading, fee, calendar, notification configs
alter table public.institution_settings add column if not exists logo_file_id uuid;
alter table public.institution_settings add column if not exists grading_config jsonb not null default '{"pass_percentage":40,"gpa_scale":4.0,"attendance_weight_pct":5}'::jsonb;
alter table public.institution_settings add column if not exists fee_config jsonb not null default '{"late_fine_per_day_paisa":0,"grace_days":7,"receipt_prefix":"HCC-RCP"}'::jsonb;
alter table public.institution_settings add column if not exists notification_config jsonb not null default '{"absence_alert":true,"fee_reminder":true,"exam_publish":true,"assignment_deadline":true}'::jsonb;
alter table public.institution_settings add column if not exists academic_calendar jsonb not null default '[]'::jsonb;

-- 5. Extend timetable_events with normalized class, section, subject, teacher references
alter table public.timetable_events add column if not exists class_id uuid;
alter table public.timetable_events add column if not exists section_id uuid;
alter table public.timetable_events add column if not exists subject_id uuid;
alter table public.timetable_events add column if not exists teacher_id uuid;
alter table public.timetable_events add column if not exists notes text;

-- Update legacy timetable RPC to support expanded roles and class conflict checks
create or replace function public.create_timetable_event_guarded(
  p_institution uuid,
  p_program text,
  p_subject text,
  p_event_date date,
  p_starts_at time without time zone,
  p_ends_at time without time zone,
  p_room text,
  p_teacher text,
  p_event_type text
) returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  created_id uuid;
begin
  if auth.uid() is null or not public.has_institution_role(p_institution, array['admin', 'academic_coordinator', 'staff', 'teacher']::text[]) then
    raise exception using errcode = '42501', message = 'Authorized academic staff access is required';
  end if;
  if p_event_date is null or p_starts_at is null or p_ends_at is null or p_ends_at <= p_starts_at
    or nullif(btrim(p_program), '') is null or length(p_program) > 120
    or nullif(btrim(p_subject), '') is null or length(p_subject) > 120
    or (p_room is not null and length(p_room) > 80)
    or (p_teacher is not null and length(p_teacher) > 120)
    or p_event_type not in ('class', 'lab', 'exam', 'break', 'meeting') then
    raise exception using errcode = '22023', message = 'Invalid timetable event';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_institution::text), pg_catalog.hashtext(p_event_date::text));

  if exists (
    select 1 from public.timetable_events existing
    where existing.institution_id = p_institution
      and existing.event_date = p_event_date
      and existing.starts_at < p_ends_at
      and existing.ends_at > p_starts_at
      and (
        (nullif(btrim(p_teacher), '') is not null and lower(btrim(existing.teacher)) = lower(btrim(p_teacher)))
        or (nullif(btrim(p_room), '') is not null and lower(btrim(existing.room)) = lower(btrim(p_room)))
        or (p_event_type <> 'break' and lower(btrim(existing.program)) = lower(btrim(p_program)))
      )
  ) then
    raise exception using errcode = '23P01', message = 'Teacher, room, or class cohort already has an overlapping event';
  end if;

  insert into public.timetable_events (institution_id, program, subject, event_date, starts_at, ends_at, room, teacher, event_type)
  values (p_institution, btrim(p_program), btrim(p_subject), p_event_date, p_starts_at, p_ends_at, nullif(btrim(p_room), ''), nullif(btrim(p_teacher), ''), p_event_type)
  returning id into created_id;

  return created_id;
end;
$$;

-- Normalized v2 timetable creator with class_id, section_id, subject_id, teacher_id conflict detection
create or replace function public.create_timetable_event_v2(
  p_institution uuid,
  p_program text,
  p_subject text,
  p_event_date date,
  p_starts_at time without time zone,
  p_ends_at time without time zone,
  p_room text,
  p_teacher text,
  p_event_type text,
  p_class_id uuid default null,
  p_section_id uuid default null,
  p_subject_id uuid default null,
  p_teacher_id uuid default null,
  p_notes text default null
) returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  created_id uuid;
begin
  if auth.uid() is null or not public.has_institution_role(p_institution, array['admin', 'academic_coordinator', 'staff', 'teacher']::text[]) then
    raise exception using errcode = '42501', message = 'Authorized academic staff access is required';
  end if;
  if p_event_date is null or p_starts_at is null or p_ends_at is null or p_ends_at <= p_starts_at
    or nullif(btrim(p_program), '') is null or length(p_program) > 120
    or nullif(btrim(p_subject), '') is null or length(p_subject) > 120
    or (p_room is not null and length(p_room) > 80)
    or (p_teacher is not null and length(p_teacher) > 120)
    or p_event_type not in ('class', 'lab', 'exam', 'break', 'meeting') then
    raise exception using errcode = '22023', message = 'Invalid timetable event';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_institution::text), pg_catalog.hashtext(p_event_date::text));

  if exists (
    select 1 from public.timetable_events existing
    where existing.institution_id = p_institution
      and existing.event_date = p_event_date
      and existing.starts_at < p_ends_at
      and existing.ends_at > p_starts_at
      and (
        (p_teacher_id is not null and existing.teacher_id = p_teacher_id)
        or (nullif(btrim(p_teacher), '') is not null and lower(btrim(existing.teacher)) = lower(btrim(p_teacher)))
        or (nullif(btrim(p_room), '') is not null and lower(btrim(existing.room)) = lower(btrim(p_room)))
        or (
          p_class_id is not null
          and existing.class_id = p_class_id
          and (
            p_section_id is null
            or existing.section_id is null
            or existing.section_id = p_section_id
          )
        )
      )
  ) then
    raise exception using errcode = '23P01', message = 'Teacher, classroom, or class/section already has an overlapping schedule';
  end if;

  insert into public.timetable_events (
    institution_id, program, subject, event_date, starts_at, ends_at,
    room, teacher, event_type, class_id, section_id, subject_id, teacher_id, notes
  ) values (
    p_institution, btrim(p_program), btrim(p_subject), p_event_date, p_starts_at, p_ends_at,
    nullif(btrim(p_room), ''), nullif(btrim(p_teacher), ''), p_event_type,
    p_class_id, p_section_id, p_subject_id, p_teacher_id, nullif(btrim(p_notes), '')
  ) returning id into created_id;

  return created_id;
end;
$$;

revoke all on function public.create_timetable_event_v2(uuid, text, text, date, time without time zone, time without time zone, text, text, text, uuid, uuid, uuid, uuid, text) from public, anon;
grant execute on function public.create_timetable_event_v2(uuid, text, text, date, time without time zone, time without time zone, text, text, text, uuid, uuid, uuid, uuid, text) to authenticated;

-- 6. Seed Hetauda City College (HCC) idempotently when no HCC record exists
do $$
declare
  v_hcc_id uuid;
begin
  select id into v_hcc_id from public.institutions where slug = 'hcc' limit 1;
  if v_hcc_id is null then
    select id into v_hcc_id from public.institutions order by created_at asc limit 1;
  end if;

  if v_hcc_id is null then
    insert into public.institutions (name, slug, active)
    values ('Hetauda City College', 'hcc', true)
    returning id into v_hcc_id;
  end if;

  insert into public.institution_settings (
    institution_id, legal_name, address, phone, email, website, timezone, currency_code, academic_year_label
  ) values (
    v_hcc_id,
    'Hetauda City College',
    'Hetauda, Makwanpur, Bagmati Province, Nepal',
    '+977-57-520000',
    'info@hcc.edu.np',
    'https://hcc.edu.np',
    'Asia/Kathmandu',
    'NPR',
    '2082/2083 BS (2026)'
  ) on conflict (institution_id) do nothing;

  -- Seed Nepal NEB/TU style grading scale if none exists for HCC
  if not exists (select 1 from public.grading_scales where institution_id = v_hcc_id) then
    insert into public.grading_scales (institution_id, grade_label, min_percentage, max_percentage, grade_point, remarks) values
      (v_hcc_id, 'A+', 90.00, 100.00, 4.00, 'Outstanding'),
      (v_hcc_id, 'A',  80.00, 89.99,  3.60, 'Excellent'),
      (v_hcc_id, 'B+', 70.00, 79.99,  3.20, 'Very Good'),
      (v_hcc_id, 'B',  60.00, 69.99,  2.80, 'Good'),
      (v_hcc_id, 'C+', 50.00, 59.99,  2.40, 'Satisfactory'),
      (v_hcc_id, 'C',  40.00, 49.99,  2.00, 'Acceptable'),
      (v_hcc_id, 'D',  35.00, 39.99,  1.60, 'Basic'),
      (v_hcc_id, 'NG', 0.00,  34.99,  0.00, 'Not Graded');
  end if;

  -- Seed baseline Chart of Accounts for HCC if empty
  if not exists (select 1 from public.chart_of_accounts where institution_id = v_hcc_id) then
    insert into public.chart_of_accounts (institution_id, code, name, account_type) values
      (v_hcc_id, '1001', 'Cash in Hand', 'asset'),
      (v_hcc_id, '1002', 'Bank Account - Operations', 'asset'),
      (v_hcc_id, '1200', 'Student Fees Receivable', 'asset'),
      (v_hcc_id, '2001', 'Accounts Payable', 'liability'),
      (v_hcc_id, '3001', 'Institutional Reserve', 'equity'),
      (v_hcc_id, '4001', 'Tuition & Academic Fees', 'income'),
      (v_hcc_id, '4002', 'Admission & Examination Fees', 'income'),
      (v_hcc_id, '4003', 'Library, Lab & Transport Fees', 'income'),
      (v_hcc_id, '5001', 'Faculty & Staff Salaries', 'expense'),
      (v_hcc_id, '5002', 'Campus Utilities & Maintenance', 'expense'),
      (v_hcc_id, '5003', 'Academic & Lab Supplies', 'expense')
    on conflict (institution_id, code) do nothing;
  end if;

  if not exists (select 1 from public.bank_cash_accounts where institution_id = v_hcc_id) then
    insert into public.bank_cash_accounts (institution_id, account_name, account_type, opening_balance_paisa, current_balance_paisa)
    values (v_hcc_id, 'HCC Main Cash Counter', 'cash', 0, 0);
  end if;
end $$;

commit;
