-- Migration 10: Relationship Management, Departmental Directory, Scoped Communications, Notice Versioning & Institutional Policies
-- Safe, additive, idempotent migration. Preserves platform Super Admin architecture untouched.

begin;

-- ============================================================================
-- 1. INSTITUTIONAL DEPARTMENTS & STAFF ASSIGNMENTS
-- ============================================================================

create table if not exists public.departments (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  code text not null,
  name text not null,
  department_type text not null default 'academic'
    check (department_type in ('academic', 'accounts', 'admissions', 'hr', 'library', 'administration', 'other')),
  description text,
  head_staff_id uuid,
  contact_email text,
  contact_phone text,
  office_location text,
  is_contactable_by_parents boolean not null default false,
  is_contactable_by_teachers boolean not null default true,
  is_contactable_by_students boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institution_id, code),
  unique (institution_id, id),
  foreign key (institution_id, head_staff_id) references public.institution_staff(institution_id, id) on delete set null,
  constraint departments_lengths check (
    length(btrim(code)) between 1 and 24
    and length(btrim(name)) between 1 and 120
    and length(coalesce(description, '')) <= 400
    and length(coalesce(contact_email, '')) <= 254
    and length(coalesce(contact_phone, '')) <= 40
    and length(coalesce(office_location, '')) <= 120
  )
);

create table if not exists public.staff_department_assignments (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  staff_id uuid not null,
  department_id uuid not null,
  role_title text,
  is_head boolean not null default false,
  is_coordinator boolean not null default false,
  is_primary_contact boolean not null default false,
  responsibilities text,
  active boolean not null default true,
  assigned_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (institution_id, staff_id) references public.institution_staff(institution_id, id) on delete cascade,
  foreign key (institution_id, department_id) references public.departments(institution_id, id) on delete cascade,
  unique (institution_id, staff_id, department_id)
);

-- ============================================================================
-- 2. ACADEMIC & STAFF RELATIONSHIP ENHANCEMENTS
-- ============================================================================

-- Staff directory metadata & controlled contact sharing
alter table public.institution_staff add column if not exists share_contact_phone boolean not null default false;
alter table public.institution_staff add column if not exists availability_status text not null default 'available';
alter table public.institution_staff add column if not exists photo_file_id uuid;
alter table public.institution_staff add column if not exists department_id uuid;

alter table public.institution_staff drop constraint if exists institution_staff_availability_check;
alter table public.institution_staff add constraint institution_staff_availability_check
  check (availability_status in ('available', 'in_class', 'busy', 'on_leave', 'unavailable'));

-- Teacher class/subject assignment lifecycle, class teacher flag & effective dates
alter table public.teacher_class_assignments add column if not exists department_id uuid;
alter table public.teacher_class_assignments add column if not exists program_id uuid;
alter table public.teacher_class_assignments add column if not exists semester_id uuid;
alter table public.teacher_class_assignments add column if not exists is_class_teacher boolean not null default false;
alter table public.teacher_class_assignments add column if not exists effective_from date not null default current_date;
alter table public.teacher_class_assignments add column if not exists effective_to date;
alter table public.teacher_class_assignments add column if not exists active boolean not null default true;
alter table public.teacher_class_assignments add column if not exists updated_at timestamptz not null default now();

alter table public.teacher_subject_assignments add column if not exists department_id uuid;
alter table public.teacher_subject_assignments add column if not exists program_id uuid;
alter table public.teacher_subject_assignments add column if not exists semester_id uuid;
alter table public.teacher_subject_assignments add column if not exists effective_from date not null default current_date;
alter table public.teacher_subject_assignments add column if not exists effective_to date;
alter table public.teacher_subject_assignments add column if not exists active boolean not null default true;
alter table public.teacher_subject_assignments add column if not exists updated_at timestamptz not null default now();

-- Prevent duplicate active assignments when section_id is NULL (standard UNIQUE ignores NULLs)
create unique index if not exists tca_unique_null_section_active
  on public.teacher_class_assignments (institution_id, teacher_id, class_id, academic_year_id)
  where section_id is null and active = true;

create unique index if not exists tsa_unique_null_section_active
  on public.teacher_subject_assignments (institution_id, teacher_id, subject_id, class_id, academic_year_id)
  where section_id is null and active = true;

-- Explicit Student -> Subject enrollments (supplements class/program level subjects)
create table if not exists public.student_subject_enrollments (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  student_id uuid not null,
  subject_id uuid not null,
  class_id uuid,
  section_id uuid,
  academic_year_id uuid not null,
  semester_id uuid,
  status text not null default 'active' check (status in ('active', 'completed', 'dropped')),
  enrolled_on date not null default current_date,
  created_at timestamptz not null default now(),
  foreign key (institution_id, student_id) references public.students(institution_id, id) on delete cascade,
  foreign key (institution_id, subject_id) references public.subjects(institution_id, id) on delete restrict,
  foreign key (institution_id, academic_year_id) references public.academic_years(institution_id, id) on delete restrict,
  unique (institution_id, student_id, subject_id, academic_year_id)
);

-- Guardian relationship revocation & granular access scope + verification history
alter table public.student_guardians add column if not exists access_scope jsonb not null
  default '{"academics":true,"attendance":true,"fees":true,"messages":true,"notices":true}'::jsonb;
alter table public.student_guardians add column if not exists verified_by uuid references auth.users(id) on delete set null;
alter table public.student_guardians add column if not exists revoked_at timestamptz;
alter table public.student_guardians add column if not exists revoked_by uuid references auth.users(id) on delete set null;
alter table public.student_guardians add column if not exists revoke_reason text;
alter table public.student_guardians add column if not exists updated_at timestamptz not null default now();

create table if not exists public.guardian_verification_logs (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  student_id uuid not null,
  guardian_id uuid not null,
  action text not null check (action in ('linked', 'verified', 'primary_changed', 'scope_updated', 'revoked', 'restored')),
  actor_user_id uuid references auth.users(id) on delete set null,
  notes text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  foreign key (institution_id, student_id) references public.students(institution_id, id) on delete cascade,
  foreign key (institution_id, guardian_id) references public.guardians(institution_id, id) on delete cascade
);

-- ============================================================================
-- 3. CONFIGURABLE INSTITUTIONAL POLICIES (COMM, NOTICES, ATTENDANCE, EXAMS, GROUPS)
-- ============================================================================

alter table public.institution_settings add column if not exists communication_config jsonb not null
  default '{
    "parents_can_message_assigned_teachers": true,
    "teachers_can_message_verified_parents": true,
    "parents_can_message_coordinators": true,
    "parents_can_message_accounts": true,
    "parents_can_message_admissions": true,
    "parents_can_message_admin": true,
    "teachers_can_message_peers": true,
    "teachers_can_message_accounts": true,
    "teachers_can_message_hr": true,
    "teachers_can_message_admin": true,
    "students_can_access_approved_groups": true,
    "students_private_dm_disabled": true
  }'::jsonb;

alter table public.institution_settings add column if not exists notice_config jsonb not null
  default '{
    "official_publishers": ["admin"],
    "principal_can_publish": true,
    "require_approval": false,
    "allow_teacher_class_announcements": true,
    "show_expired_to_admins": true
  }'::jsonb;

alter table public.institution_settings add column if not exists attendance_config jsonb not null
  default '{
    "min_attendance_pct": 75,
    "late_grace_minutes": 10,
    "auto_alert_below_pct": 75,
    "allow_teacher_backdate_days": 2
  }'::jsonb;

alter table public.institution_settings add column if not exists exam_config jsonb not null
  default '{
    "require_principal_publish": false,
    "show_gpa": true,
    "show_rank": false,
    "allow_recheck_requests": true
  }'::jsonb;

alter table public.institution_settings add column if not exists group_config jsonb not null
  default '{
    "require_teacher_approval": true,
    "allow_student_attachments": true,
    "allow_student_posts": true,
    "default_invite_expiry_hours": 72
  }'::jsonb;

-- ============================================================================
-- 4. RELATIONSHIP-BASED AUTHORIZATION HELPER FUNCTIONS (SECURITY DEFINER)
-- ============================================================================

-- Update is_verified_parent_of to IMMEDIATELY block revoked relationships
create or replace function public.is_verified_parent_of(p_institution uuid, p_student uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.student_guardians sg
    join public.guardians g on g.id = sg.guardian_id and g.institution_id = sg.institution_id
    where sg.institution_id = p_institution
      and sg.student_id = p_student
      and sg.verified_at is not null
      and sg.revoked_at is null
      and g.verified_at is not null
      and g.user_id = (select auth.uid())
  );
$$;

-- Update is_teacher_for_student to respect active status & effective dates
create or replace function public.is_teacher_for_student(p_institution uuid, p_student uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.students stu
    join public.institution_staff stf
      on stf.institution_id = stu.institution_id
     and stf.user_id = (select auth.uid())
     and stf.employee_type = 'teacher'
     and stf.employment_status = 'active'
    where stu.id = p_student
      and stu.institution_id = p_institution
      and stu.archived_at is null
      and stu.class_id is not null
      and (
        exists (
          select 1 from public.teacher_class_assignments tca
          where tca.institution_id = p_institution
            and tca.teacher_id = stf.id
            and tca.class_id = stu.class_id
            and tca.active = true
            and (tca.effective_to is null or tca.effective_to >= current_date)
            and (tca.section_id is null or tca.section_id = stu.section_id)
        )
        or exists (
          select 1 from public.teacher_subject_assignments tsa
          where tsa.institution_id = p_institution
            and tsa.teacher_id = stf.id
            and tsa.class_id = stu.class_id
            and tsa.active = true
            and (tsa.effective_to is null or tsa.effective_to >= current_date)
            and (tsa.section_id is null or tsa.section_id = stu.section_id)
        )
      )
  );
$$;

-- Check if a specific user (teacher) is actively assigned to a student's class/section/subjects
create or replace function public.is_user_teacher_assigned_to_student(
  p_institution uuid,
  p_teacher_user uuid,
  p_student uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.students stu
    join public.institution_staff stf
      on stf.institution_id = stu.institution_id
     and stf.user_id = p_teacher_user
     and stf.employee_type = 'teacher'
     and stf.employment_status = 'active'
    where stu.id = p_student
      and stu.institution_id = p_institution
      and stu.archived_at is null
      and stu.class_id is not null
      and (
        exists (
          select 1 from public.teacher_class_assignments tca
          where tca.institution_id = p_institution
            and tca.teacher_id = stf.id
            and tca.class_id = stu.class_id
            and tca.active = true
            and (tca.effective_to is null or tca.effective_to >= current_date)
            and (tca.section_id is null or tca.section_id = stu.section_id)
        )
        or exists (
          select 1 from public.teacher_subject_assignments tsa
          where tsa.institution_id = p_institution
            and tsa.teacher_id = stf.id
            and tsa.class_id = stu.class_id
            and tsa.active = true
            and (tsa.effective_to is null or tsa.effective_to >= current_date)
            and (tsa.section_id is null or tsa.section_id = stu.section_id)
        )
      )
  );
$$;

-- Check if caller can publish official institutional notices per institution_settings.notice_config
create or replace function public.can_publish_official_notice(p_institution uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.institution_memberships m
    left join public.institution_settings s on s.institution_id = m.institution_id
    where m.institution_id = p_institution
      and m.user_id = (select auth.uid())
      and m.active = true
      and (
        m.role in ('super_admin', 'admin')
        or (
          m.role = 'principal'
          and coalesce((s.notice_config->>'principal_can_publish')::boolean, true) = true
        )
        or (
          s.notice_config->'official_publishers' is not null
          and (s.notice_config->'official_publishers') ? m.role
        )
      )
  );
$$;

revoke all on function public.is_user_teacher_assigned_to_student(uuid, uuid, uuid) from public, anon;
revoke all on function public.can_publish_official_notice(uuid) from public, anon;
grant execute on function public.is_user_teacher_assigned_to_student(uuid, uuid, uuid) to authenticated;
grant execute on function public.can_publish_official_notice(uuid) to authenticated;

-- ============================================================================
-- 5. CONVERSATIONS EXTENSIONS (DEPARTMENT & DIRECT STAFF CHANNELS)
-- ============================================================================

alter table public.conversations add column if not exists department_id uuid references public.departments(id) on delete set null;
alter table public.conversations add column if not exists channel_key text;
alter table public.conversations add column if not exists context_label text;

alter table public.conversations drop constraint if exists conversations_conversation_type_check;
alter table public.conversations add constraint conversations_conversation_type_check
  check (conversation_type in ('group', 'teacher_parent', 'department', 'direct_staff'));

alter table public.conversations drop constraint if exists conversations_group_check;
alter table public.conversations add constraint conversations_group_check check (
  (conversation_type = 'group' and group_id is not null)
  or (conversation_type in ('teacher_parent', 'department', 'direct_staff') and group_id is null)
);

-- Update DB-level guard to allow departmental & staff direct channels while keeping students strictly blocked from DMs
create or replace function public.guard_conversation_participant()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_conv_type text;
  v_role text;
begin
  select conversation_type into v_conv_type from public.conversations where id = new.conversation_id;
  select role into v_role
  from public.institution_memberships
  where institution_id = new.institution_id and user_id = new.user_id and active = true
  limit 1;

  if v_role is null then
    raise exception using errcode = '42501', message = 'User must be an active member of this institution';
  end if;

  -- Unconditional DB invariant: students cannot participate in ANY private direct channel
  if v_conv_type in ('teacher_parent', 'direct_staff', 'department') and v_role = 'student' then
    raise exception using errcode = '42501', message = 'Students cannot participate in private direct conversations';
  end if;

  if v_conv_type = 'teacher_parent' and v_role not in ('teacher', 'parent', 'admin', 'super_admin', 'principal', 'academic_coordinator') then
    raise exception using errcode = '42501', message = 'Only teachers, verified parents, and academic admins may participate in teacher-parent messaging';
  end if;

  if v_conv_type = 'direct_staff' and v_role = 'parent' then
    raise exception using errcode = '42501', message = 'Parents may only use authorized teacher-parent or departmental channels';
  end if;

  return new;
end;
$$;

drop policy if exists conversations_insert on public.conversations;
create policy conversations_insert on public.conversations for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and public.has_institution_role(
      institution_id,
      array['admin', 'principal', 'academic_coordinator', 'teacher', 'parent', 'accountant', 'hr_manager', 'admission_officer', 'librarian', 'staff', 'receptionist']::text[]
    )
    and (
      conversation_type = 'group'
      or not public.has_institution_role(institution_id, array['student']::text[])
    )
  );

drop policy if exists conversation_participants_insert on public.conversation_participants;
create policy conversation_participants_insert on public.conversation_participants for insert to authenticated
  with check (
    public.has_institution_role(institution_id, array['admin', 'principal', 'academic_coordinator']::text[])
    or (
      public.has_institution_role(
        institution_id,
        array['teacher', 'parent', 'accountant', 'hr_manager', 'admission_officer', 'librarian', 'staff', 'receptionist']::text[]
      )
      and exists (
        select 1 from public.conversations c
        where c.id = conversation_id
          and c.institution_id = conversation_participants.institution_id
          and c.created_by = (select auth.uid())
      )
    )
  );

-- Allow participants to update last_message_at on their own conversations
drop policy if exists conversations_update on public.conversations;
create policy conversations_update on public.conversations for update to authenticated
  using (public.is_conversation_participant(institution_id, id))
  with check (public.is_conversation_participant(institution_id, id));

-- Allow participants to see message read receipts in their conversations
drop policy if exists message_reads_rw on public.message_reads;
create policy message_reads_read on public.message_reads for select to authenticated
  using (
    user_id = (select auth.uid())
    or exists (
      select 1 from public.messages m
      where m.id = message_id
        and public.is_conversation_participant(institution_id, m.conversation_id)
    )
  );
create policy message_reads_insert on public.message_reads for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy message_reads_update on public.message_reads for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ============================================================================
-- 6. NOTICES ENHANCEMENTS, VERSIONING, APPROVALS & ACKNOWLEDGEMENTS
-- ============================================================================

alter table public.notices add column if not exists notice_kind text not null default 'official';
alter table public.notices add column if not exists department_id uuid references public.departments(id) on delete set null;
alter table public.notices add column if not exists academic_year_id uuid;
alter table public.notices add column if not exists semester_id uuid;
alter table public.notices add column if not exists effective_at timestamptz;
alter table public.notices add column if not exists target_audiences text[] not null default '{}'::text[];
alter table public.notices add column if not exists require_acknowledgement boolean not null default false;
alter table public.notices add column if not exists approved_by uuid references auth.users(id) on delete set null;
alter table public.notices add column if not exists approved_at timestamptz;
alter table public.notices add column if not exists archived_by uuid references auth.users(id) on delete set null;
alter table public.notices add column if not exists archived_at timestamptz;
alter table public.notices add column if not exists updated_by uuid references auth.users(id) on delete set null;
alter table public.notices add column if not exists updated_at timestamptz not null default now();
alter table public.notices add column if not exists version_number integer not null default 1;

alter table public.notices drop constraint if exists notices_notice_kind_check;
alter table public.notices add constraint notices_notice_kind_check
  check (notice_kind in ('official', 'class_announcement'));

alter table public.notices drop constraint if exists notices_status_check;
alter table public.notices add constraint notices_status_check
  check (status in ('draft', 'in_review', 'published', 'expired', 'archived'));

create table if not exists public.notice_versions (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  notice_id uuid not null references public.notices(id) on delete cascade,
  version_number integer not null,
  title text not null,
  body text not null,
  category text not null,
  priority text not null,
  target_audience text not null,
  target_audiences text[] not null default '{}'::text[],
  status text not null,
  attachment_file_ids uuid[] not null default '{}'::uuid[],
  edited_by uuid references auth.users(id) on delete set null,
  change_summary text,
  created_at timestamptz not null default now(),
  unique (notice_id, version_number)
);

-- Separate opening/reading a notice vs explicit acknowledgement
alter table public.notice_reads add column if not exists acknowledged_at timestamptz;

-- Tightened Notices RLS: Official notices ONLY by authorized publishers (admin, principal per policy).
-- Teachers/coordinators can only publish class_announcement notices.
drop policy if exists notices_read on public.notices;
create policy notices_read on public.notices for select to authenticated
  using (
    public.can_publish_official_notice(institution_id)
    or created_by = (select auth.uid())
    or (
      status = 'published'
      and publish_at <= now()
      and (expires_at is null or expires_at > now())
      and public.has_institution_role(
        institution_id,
        array['admin', 'principal', 'academic_coordinator', 'teacher', 'librarian', 'accountant', 'hr_manager', 'admission_officer', 'receptionist', 'staff', 'student', 'parent']::text[]
      )
    )
  );

drop policy if exists notices_write on public.notices;
drop policy if exists notices_official_insert on public.notices;
drop policy if exists notices_official_update on public.notices;
drop policy if exists notices_official_delete on public.notices;
drop policy if exists notices_class_announce_insert on public.notices;
drop policy if exists notices_class_announce_update on public.notices;

create policy notices_official_insert on public.notices for insert to authenticated
  with check (
    notice_kind = 'official'
    and created_by = (select auth.uid())
    and public.can_publish_official_notice(institution_id)
  );

create policy notices_official_update on public.notices for update to authenticated
  using (
    notice_kind = 'official'
    and public.can_publish_official_notice(institution_id)
  )
  with check (
    notice_kind = 'official'
    and public.can_publish_official_notice(institution_id)
  );

create policy notices_official_delete on public.notices for delete to authenticated
  using (
    notice_kind = 'official'
    and status = 'draft'
    and public.has_institution_role(institution_id, array['admin', 'super_admin']::text[])
  );

create policy notices_class_announce_insert on public.notices for insert to authenticated
  with check (
    notice_kind = 'class_announcement'
    and created_by = (select auth.uid())
    and public.has_institution_role(institution_id, array['admin', 'principal', 'academic_coordinator', 'teacher']::text[])
  );

create policy notices_class_announce_update on public.notices for update to authenticated
  using (
    notice_kind = 'class_announcement'
    and (
      created_by = (select auth.uid())
      or public.has_institution_role(institution_id, array['admin', 'principal', 'academic_coordinator']::text[])
    )
  )
  with check (
    notice_kind = 'class_announcement'
    and (
      created_by = (select auth.uid())
      or public.has_institution_role(institution_id, array['admin', 'principal', 'academic_coordinator']::text[])
    )
  );

-- Update notice_reads RLS so admins/principals/authors can see acknowledgement statistics
drop policy if exists notice_reads_rw on public.notice_reads;
drop policy if exists notice_reads_select on public.notice_reads;
drop policy if exists notice_reads_insert on public.notice_reads;
drop policy if exists notice_reads_update on public.notice_reads;

create policy notice_reads_select on public.notice_reads for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.can_publish_official_notice(institution_id)
    or exists (
      select 1 from public.notices n
      where n.id = notice_id
        and n.institution_id = notice_reads.institution_id
        and n.created_by = (select auth.uid())
    )
  );

create policy notice_reads_insert on public.notice_reads for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy notice_reads_update on public.notice_reads for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ============================================================================
-- 7. RLS & GRANTS FOR NEW TABLES
-- ============================================================================

do $$
declare t text;
begin
  foreach t in array array[
    'departments',
    'staff_department_assignments',
    'student_subject_enrollments',
    'guardian_verification_logs',
    'notice_versions'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- Departments: readable by all active institutional members (directory), editable only by admins
drop policy if exists departments_read on public.departments;
create policy departments_read on public.departments for select to authenticated
  using (public.has_institution_role(institution_id, array['admin','principal','academic_coordinator','accountant','hr_manager','admission_officer','staff','librarian','teacher','receptionist','parent','student']::text[]));

drop policy if exists departments_write on public.departments;
create policy departments_write on public.departments for all to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'super_admin']::text[]))
  with check (public.has_institution_role(institution_id, array['admin', 'super_admin']::text[]));

-- Staff department assignments: readable by members (routing), editable by admin/HR
drop policy if exists staff_dept_read on public.staff_department_assignments;
create policy staff_dept_read on public.staff_department_assignments for select to authenticated
  using (public.has_institution_role(institution_id, array['admin','principal','academic_coordinator','accountant','hr_manager','admission_officer','staff','librarian','teacher','receptionist','parent']::text[]));

drop policy if exists staff_dept_write on public.staff_department_assignments;
create policy staff_dept_write on public.staff_department_assignments for all to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'super_admin', 'hr_manager']::text[]))
  with check (public.has_institution_role(institution_id, array['admin', 'super_admin', 'hr_manager']::text[]));

-- Student subject enrollments
drop policy if exists student_subject_enroll_read on public.student_subject_enrollments;
create policy student_subject_enroll_read on public.student_subject_enrollments for select to authenticated
  using (
    public.has_institution_role(institution_id, array['admin', 'principal', 'academic_coordinator', 'staff']::text[])
    or (public.has_institution_role(institution_id, array['teacher']::text[]) and public.is_teacher_for_student(institution_id, student_id))
    or public.is_student_self(institution_id, student_id)
    or public.is_verified_parent_of(institution_id, student_id)
  );

drop policy if exists student_subject_enroll_write on public.student_subject_enrollments;
create policy student_subject_enroll_write on public.student_subject_enrollments for all to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'staff']::text[]))
  with check (public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'staff']::text[]));

-- Guardian verification logs: immutable audit history (select + insert only)
drop policy if exists guardian_verif_logs_read on public.guardian_verification_logs;
create policy guardian_verif_logs_read on public.guardian_verification_logs for select to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'principal', 'super_admin']::text[]));

drop policy if exists guardian_verif_logs_insert on public.guardian_verification_logs;
create policy guardian_verif_logs_insert on public.guardian_verification_logs for insert to authenticated
  with check (
    actor_user_id = (select auth.uid())
    and public.has_institution_role(institution_id, array['admin', 'admission_officer', 'staff']::text[])
  );

-- Notice versions: immutable history (select + insert only)
drop policy if exists notice_versions_read on public.notice_versions;
create policy notice_versions_read on public.notice_versions for select to authenticated
  using (
    public.can_publish_official_notice(institution_id)
    or exists (
      select 1 from public.notices n
      where n.id = notice_id
        and n.institution_id = notice_versions.institution_id
        and n.status = 'published'
    )
  );

drop policy if exists notice_versions_insert on public.notice_versions;
create policy notice_versions_insert on public.notice_versions for insert to authenticated
  with check (
    edited_by = (select auth.uid())
    and (
      public.can_publish_official_notice(institution_id)
      or public.has_institution_role(institution_id, array['academic_coordinator', 'teacher']::text[])
    )
  );

-- Allow parents & students to read teacher_class_assignments & teacher_subject_assignments for their OWN child/self
drop policy if exists teacher_class_assignments_parent_student_read on public.teacher_class_assignments;
create policy teacher_class_assignments_parent_student_read on public.teacher_class_assignments for select to authenticated
  using (
    active = true
    and (
      exists (
        select 1 from public.students s
        where s.institution_id = teacher_class_assignments.institution_id
          and s.class_id = teacher_class_assignments.class_id
          and s.archived_at is null
          and (teacher_class_assignments.section_id is null or teacher_class_assignments.section_id = s.section_id)
          and (public.is_student_self(s.institution_id, s.id) or public.is_verified_parent_of(s.institution_id, s.id))
      )
    )
  );

drop policy if exists teacher_subject_assignments_parent_student_read on public.teacher_subject_assignments;
create policy teacher_subject_assignments_parent_student_read on public.teacher_subject_assignments for select to authenticated
  using (
    active = true
    and (
      exists (
        select 1 from public.students s
        where s.institution_id = teacher_subject_assignments.institution_id
          and s.class_id = teacher_subject_assignments.class_id
          and s.archived_at is null
          and (teacher_subject_assignments.section_id is null or teacher_subject_assignments.section_id = s.section_id)
          and (public.is_student_self(s.institution_id, s.id) or public.is_verified_parent_of(s.institution_id, s.id))
      )
    )
  );

-- Allow coordinators/principal to read assignments as well
drop policy if exists teacher_class_assignments_coord_read on public.teacher_class_assignments;
create policy teacher_class_assignments_coord_read on public.teacher_class_assignments for select to authenticated
  using (public.has_institution_role(institution_id, array['principal', 'academic_coordinator']::text[]));

drop policy if exists teacher_subject_assignments_coord_read on public.teacher_subject_assignments;
create policy teacher_subject_assignments_coord_read on public.teacher_subject_assignments for select to authenticated
  using (public.has_institution_role(institution_id, array['principal', 'academic_coordinator']::text[]));

-- Allow principal to read/write audit notes on policies; ensure all department roles can upload/read their own message attachments
drop policy if exists file_attachments_insert on public.file_attachments;
create policy file_attachments_insert on public.file_attachments for insert to authenticated
  with check (
    owner_user_id = (select auth.uid())
    and public.has_institution_role(
      institution_id,
      array['admin', 'principal', 'academic_coordinator', 'staff', 'teacher', 'student', 'parent', 'accountant', 'hr_manager', 'admission_officer', 'librarian', 'receptionist']::text[]
    )
  );

-- ============================================================================
-- 8. ALLOW PARENT/TEACHER DIRECTORY READ ON guardians (non-revoked only)
-- ============================================================================

drop policy if exists guardians_teacher_read on public.guardians;
create policy guardians_teacher_read on public.guardians
  for select to authenticated
  using (
    public.has_institution_role(institution_id, array['teacher']::text[])
    and exists (
      select 1 from public.student_guardians sg
      where sg.institution_id = guardians.institution_id
        and sg.guardian_id = guardians.id
        and sg.revoked_at is null
        and public.is_teacher_for_student(guardians.institution_id, sg.student_id)
    )
  );

drop policy if exists student_guardians_verified_parent_read on public.student_guardians;
create policy student_guardians_verified_parent_read on public.student_guardians
  for select to authenticated
  using (
    verified_at is not null
    and revoked_at is null
    and public.is_verified_guardian_self(institution_id, guardian_id)
  );

-- ============================================================================
-- 9. PERFORMANCE INDEXES
-- ============================================================================

create index if not exists idx_departments_inst_type on public.departments(institution_id, department_type) where active = true;
create index if not exists idx_staff_dept_assign_dept on public.staff_department_assignments(institution_id, department_id) where active = true;
create index if not exists idx_staff_dept_assign_staff on public.staff_department_assignments(institution_id, staff_id) where active = true;
create index if not exists idx_tca_inst_class_active on public.teacher_class_assignments(institution_id, class_id, section_id) where active = true;
create index if not exists idx_tsa_inst_class_active on public.teacher_subject_assignments(institution_id, class_id, section_id) where active = true;
create index if not exists idx_student_subject_enroll_stu on public.student_subject_enrollments(institution_id, student_id) where status = 'active';
create index if not exists idx_guardian_verif_logs_stu on public.guardian_verification_logs(institution_id, student_id, created_at desc);
create index if not exists idx_notices_inst_status_pub on public.notices(institution_id, status, publish_at desc);
create index if not exists idx_notices_inst_kind on public.notices(institution_id, notice_kind, publish_at desc);
create index if not exists idx_notice_versions_notice on public.notice_versions(notice_id, version_number desc);
create index if not exists idx_notice_reads_ack on public.notice_reads(institution_id, notice_id) where acknowledged_at is not null;
create index if not exists idx_conversations_dept on public.conversations(institution_id, department_id) where department_id is not null;

commit;
