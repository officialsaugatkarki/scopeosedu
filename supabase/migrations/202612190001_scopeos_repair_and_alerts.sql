-- Migration 9 (ScopeOS Repair): Settings/Student RLS & column reconciliation, private bucket bootstrap, and guardian concern alerts
-- Safe & idempotent: non-destructive, preserves all existing institutions, users, and records.

begin;

-- ============================================================================
-- 1. ENSURE EXTENDED COLUMNS EXIST ON institution_settings & students
-- ============================================================================

alter table public.institution_settings add column if not exists logo_file_id uuid;
alter table public.institution_settings add column if not exists grading_config jsonb not null default '{"pass_percentage":40,"gpa_scale":4.0,"attendance_weight_pct":5}'::jsonb;
alter table public.institution_settings add column if not exists fee_config jsonb not null default '{"late_fine_per_day_paisa":0,"grace_days":7,"receipt_prefix":"INST-RCP"}'::jsonb;
alter table public.institution_settings add column if not exists notification_config jsonb not null default '{"absence_alert":true,"fee_reminder":true,"exam_publish":true,"assignment_deadline":true}'::jsonb;
alter table public.institution_settings add column if not exists academic_calendar jsonb not null default '[]'::jsonb;

alter table public.students add column if not exists user_id uuid references auth.users(id) on delete set null;
alter table public.students add column if not exists status text not null default 'active';
alter table public.students add column if not exists photo_file_id uuid;
alter table public.students add column if not exists admission_date date not null default current_date;

-- ============================================================================
-- 2. REPAIR RLS FOR institution_settings, institutions, students & guardians
-- ============================================================================

drop policy if exists institutions_admin_update on public.institutions;
create policy institutions_admin_update on public.institutions
  for update to authenticated
  using (public.has_institution_role(id, array['admin', 'super_admin', 'principal']::text[]))
  with check (public.has_institution_role(id, array['admin', 'super_admin', 'principal']::text[]));

drop policy if exists institution_settings_admin_insert on public.institution_settings;
create policy institution_settings_admin_insert on public.institution_settings
  for insert to authenticated
  with check (public.has_institution_role(institution_id, array['admin', 'super_admin', 'principal']::text[]));

drop policy if exists institution_settings_admin_update on public.institution_settings;
create policy institution_settings_admin_update on public.institution_settings
  for update to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'super_admin', 'principal']::text[]))
  with check (public.has_institution_role(institution_id, array['admin', 'super_admin', 'principal']::text[]));

-- Allow academic_coordinator, admission_officer, staff, admin, super_admin, principal to insert/update students
drop policy if exists students_tenant_insert on public.students;
create policy students_tenant_insert on public.students
  for insert to authenticated
  with check (public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'admission_officer', 'staff']::text[]));

drop policy if exists students_tenant_update on public.students;
create policy students_tenant_update on public.students
  for update to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'staff']::text[]))
  with check (public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'staff']::text[]));

-- Allow authorized admissions/student staff to create guardians & link them during registration (recursion-safe)
create or replace function public.is_teacher_for_guardian(p_institution uuid, p_guardian uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.student_guardians sg
    where sg.institution_id = p_institution
      and sg.guardian_id = p_guardian
      and public.is_teacher_for_student(p_institution, sg.student_id)
  );
$$;

create or replace function public.is_verified_guardian_self(p_institution uuid, p_guardian uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.guardians g
    where g.institution_id = p_institution
      and g.id = p_guardian
      and g.user_id = (select auth.uid())
      and g.verified_at is not null
  );
$$;

revoke all on function public.is_teacher_for_guardian(uuid, uuid) from public, anon;
revoke all on function public.is_verified_guardian_self(uuid, uuid) from public, anon;
grant execute on function public.is_teacher_for_guardian(uuid, uuid) to authenticated;
grant execute on function public.is_verified_guardian_self(uuid, uuid) to authenticated;

drop policy if exists guardians_teacher_read on public.guardians;
create policy guardians_teacher_read on public.guardians
  for select to authenticated
  using (
    public.has_institution_role(institution_id, array['teacher']::text[])
    and public.is_teacher_for_guardian(institution_id, id)
  );

drop policy if exists student_guardians_verified_parent_read on public.student_guardians;
create policy student_guardians_verified_parent_read on public.student_guardians
  for select to authenticated
  using (
    verified_at is not null
    and public.is_verified_guardian_self(institution_id, guardian_id)
  );

drop policy if exists guardians_admin_insert on public.guardians;
create policy guardians_admin_insert on public.guardians
  for insert to authenticated
  with check (public.has_institution_role(institution_id, array['admin', 'admission_officer', 'staff']::text[]));

drop policy if exists guardians_admin_delete on public.guardians;
create policy guardians_admin_delete on public.guardians
  for delete to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'admission_officer', 'staff']::text[]));

drop policy if exists student_guardians_admin_insert on public.student_guardians;
create policy student_guardians_admin_insert on public.student_guardians
  for insert to authenticated
  with check (public.has_institution_role(institution_id, array['admin', 'admission_officer', 'staff']::text[]));

-- Ensure student_enrollments allows admission_officer during conversion & registration
drop policy if exists student_enrollments_write on public.student_enrollments;
create policy student_enrollments_write on public.student_enrollments
  for all to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'admission_officer', 'staff']::text[]))
  with check (public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'admission_officer', 'staff']::text[]));

-- ============================================================================
-- 3. UNIQUE ROLL NUMBER GUARD (scoped by institution, class, section, year)
-- ============================================================================

create unique index if not exists students_unique_roll_per_cohort
  on public.students (
    institution_id,
    academic_year_id,
    class_id,
    coalesce(section_id, '00000000-0000-0000-0000-000000000000'::uuid),
    lower(btrim(roll_number))
  )
  where archived_at is null
    and academic_year_id is not null
    and class_id is not null
    and roll_number is not null
    and btrim(roll_number) <> '';

-- ============================================================================
-- 4. TEACHER-TO-PARENT STUDENT CONCERN ALERTS & FOLLOW-UPS
-- ============================================================================

create table if not exists public.student_concerns (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete set null,
  created_by uuid not null references auth.users(id) on delete restrict,
  concern_type text not null,
  severity text not null default 'normal' check (severity in ('low', 'normal', 'high', 'urgent')),
  message text not null,
  status text not null default 'open' check (status in ('open', 'acknowledged', 'in_progress', 'resolved')),
  acknowledged_by uuid references auth.users(id) on delete set null,
  acknowledged_at timestamptz,
  follow_up_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.student_concerns enable row level security;
grant select, insert, update on public.student_concerns to authenticated;

drop policy if exists student_concerns_read on public.student_concerns;
create policy student_concerns_read on public.student_concerns
  for select to authenticated
  using (
    public.has_institution_role(institution_id, array['admin', 'academic_coordinator']::text[])
    or (public.has_institution_role(institution_id, array['teacher']::text[]) and public.is_teacher_for_student(institution_id, student_id))
    or public.is_verified_parent_of(institution_id, student_id)
  );

drop policy if exists student_concerns_insert on public.student_concerns;
create policy student_concerns_insert on public.student_concerns
  for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and (
      public.has_institution_role(institution_id, array['admin', 'academic_coordinator']::text[])
      or (public.has_institution_role(institution_id, array['teacher']::text[]) and public.is_teacher_for_student(institution_id, student_id))
    )
  );

drop policy if exists student_concerns_update on public.student_concerns;
create policy student_concerns_update on public.student_concerns
  for update to authenticated
  using (
    public.has_institution_role(institution_id, array['admin', 'academic_coordinator']::text[])
    or (public.has_institution_role(institution_id, array['teacher']::text[]) and public.is_teacher_for_student(institution_id, student_id))
    or public.is_verified_parent_of(institution_id, student_id)
  )
  with check (
    public.has_institution_role(institution_id, array['admin', 'academic_coordinator']::text[])
    or (public.has_institution_role(institution_id, array['teacher']::text[]) and public.is_teacher_for_student(institution_id, student_id))
    or public.is_verified_parent_of(institution_id, student_id)
  );

create index if not exists idx_student_concerns_student on public.student_concerns(institution_id, student_id, created_at desc);

-- ============================================================================
-- 5. ENSURE PRIVATE STORAGE BUCKET EXISTS (non-destructive)
-- ============================================================================

do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public)
    values ('yetaos-private', 'yetaos-private', false)
    on conflict (id) do nothing;
  end if;
end $$;

commit;
