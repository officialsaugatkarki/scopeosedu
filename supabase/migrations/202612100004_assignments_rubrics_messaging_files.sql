-- Migration 4: File storage metadata, Assignments & Practical Evaluations, Rubrics, Messaging, Notifications & Audit

begin;

-- ============================================================================
-- 1. PRIVATE FILE & MEDIA MANAGEMENT METADATA
-- ============================================================================

create table if not exists public.file_attachments (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  owner_user_id uuid not null references auth.users(id) on delete restrict,
  storage_provider text not null default 'supabase' check (storage_provider in ('supabase', 'cloudflare_r2', 'cloudflare_stream')),
  bucket text not null,
  storage_key text not null,
  original_name text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0),
  entity_type text not null,
  entity_id uuid,
  is_private boolean not null default true,
  scan_status text not null default 'pending' check (scan_status in ('pending', 'clean', 'quarantined', 'skipped')),
  scan_details text,
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (institution_id, storage_key)
);

-- ============================================================================
-- 2. TEACHER-MANAGED STUDY GROUPS & INVITATIONS
-- ============================================================================

create table if not exists public.study_groups (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  name text not null,
  description text,
  avatar_file_id uuid references public.file_attachments(id) on delete set null,
  class_id uuid,
  section_id uuid,
  subject_id uuid,
  created_by uuid not null references auth.users(id) on delete restrict,
  allow_student_posts boolean not null default true,
  allow_attachments boolean not null default true,
  is_closed boolean not null default false,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (institution_id, id)
);

create table if not exists public.group_invitations (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  group_id uuid not null references public.study_groups(id) on delete cascade,
  token text not null unique,
  created_by uuid not null references auth.users(id) on delete restrict,
  expires_at timestamptz,
  revoked_at timestamptz,
  max_uses integer,
  uses_count integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.group_memberships (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  group_id uuid not null references public.study_groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  student_id uuid references public.students(id) on delete cascade,
  member_role text not null default 'student' check (member_role in ('owner', 'moderator', 'student')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'removed')),
  invitation_id uuid references public.group_invitations(id) on delete set null,
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  unique (institution_id, group_id, user_id)
);

-- ============================================================================
-- 3. ASSIGNMENTS, PRACTICAL EXAMINATIONS, RUBRICS & VERSIONED SUBMISSIONS
-- ============================================================================

create table if not exists public.evaluation_rubrics (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  title text not null,
  description text,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);

create table if not exists public.rubric_criteria (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  rubric_id uuid not null references public.evaluation_rubrics(id) on delete cascade,
  criterion_name text not null,
  description text,
  max_score numeric(6,2) not null check (max_score > 0),
  weight_order smallint not null default 1
);

create table if not exists public.assignments (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  title text not null,
  assessment_type text not null default 'assignment' check (assessment_type in ('assignment', 'project', 'practical_exam', 'presentation', 'internal_assessment')),
  instructions text not null,
  class_id uuid,
  section_id uuid,
  subject_id uuid,
  group_id uuid references public.study_groups(id) on delete set null,
  rubric_id uuid references public.evaluation_rubrics(id) on delete set null,
  reference_file_ids uuid[] not null default '{}',
  allowed_formats text[] not null default array['pdf','document','image','video','text']::text[],
  max_marks numeric(7,2) not null default 100 check (max_marks > 0),
  due_at timestamptz not null,
  allow_late boolean not null default true,
  allow_resubmission boolean not null default true,
  status text not null default 'draft' check (status in ('draft', 'published', 'closed')),
  results_published_at timestamptz,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Immutable versioned submissions: resubmissions append version N+1 instead of overwriting
create table if not exists public.assignment_submissions (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  submitted_by uuid not null references auth.users(id) on delete restrict,
  version_number integer not null default 1 check (version_number >= 1),
  is_latest boolean not null default true,
  written_response text,
  file_ids uuid[] not null default '{}',
  video_file_id uuid references public.file_attachments(id) on delete set null,
  status text not null default 'submitted' check (status in ('submitted', 'late', 'under_review', 'evaluated', 'returned_for_correction')),
  submitted_at timestamptz not null default now(),
  unique (institution_id, assignment_id, student_id, version_number)
);

create unique index if not exists assignment_submissions_one_latest
  on public.assignment_submissions(institution_id, assignment_id, student_id)
  where is_latest = true;

create table if not exists public.submission_evaluations (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  submission_id uuid not null references public.assignment_submissions(id) on delete cascade,
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  evaluator_user_id uuid not null references auth.users(id) on delete restrict,
  total_marks numeric(7,2) not null check (total_marks >= 0),
  rubric_scores jsonb not null default '[]'::jsonb,
  feedback text,
  evaluation_status text not null default 'evaluated' check (evaluation_status in ('under_review', 'evaluated', 'returned_for_correction')),
  published_at timestamptz,
  evaluated_at timestamptz not null default now(),
  unique (submission_id)
);

create table if not exists public.scholarship_evaluation_configs (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  name text not null,
  academic_year_id uuid,
  exam_weight_pct numeric(5,2) not null default 45,
  practical_weight_pct numeric(5,2) not null default 25,
  assignment_weight_pct numeric(5,2) not null default 15,
  attendance_weight_pct numeric(5,2) not null default 15,
  min_attendance_pct numeric(5,2) not null default 75,
  min_score_pct numeric(5,2) not null default 70,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- 4. MESSAGING (TEACHER-MANAGED GROUPS & TEACHER-PARENT DIRECT ONLY)
-- ============================================================================

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  conversation_type text not null check (conversation_type in ('group', 'teacher_parent')),
  group_id uuid references public.study_groups(id) on delete cascade,
  student_id uuid references public.students(id) on delete set null,
  title text,
  created_by uuid not null references auth.users(id) on delete restrict,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint conversations_group_check check (
    (conversation_type = 'group' and group_id is not null)
    or (conversation_type = 'teacher_parent' and group_id is null)
  )
);

create table if not exists public.conversation_participants (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  participant_role text not null,
  joined_at timestamptz not null default now(),
  unique (conversation_id, user_id)
);

-- DB-LEVEL GUARD: Prevent student-to-student private messaging unconditionally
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
  select role into v_role from public.institution_memberships where institution_id = new.institution_id and user_id = new.user_id and active = true limit 1;

  if v_conv_type = 'teacher_parent' and v_role = 'student' then
    raise exception using errcode = '42501', message = 'Students cannot participate in private direct conversations';
  end if;

  if v_conv_type = 'teacher_parent' and v_role not in ('teacher', 'parent', 'admin', 'super_admin', 'principal', 'academic_coordinator') then
    raise exception using errcode = '42501', message = 'Only teachers, parents, and academic admins may participate in teacher-parent messaging';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_conversation_participant on public.conversation_participants;
create trigger trg_guard_conversation_participant
  before insert or update on public.conversation_participants
  for each row execute function public.guard_conversation_participant();

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_user_id uuid not null references auth.users(id) on delete restrict,
  body text not null,
  attachment_file_ids uuid[] not null default '{}',
  is_announcement boolean not null default false,
  edited_at timestamptz,
  deleted_at timestamptz,
  deleted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.message_edits (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  message_id uuid not null references public.messages(id) on delete cascade,
  previous_body text not null,
  edited_by uuid not null references auth.users(id) on delete restrict,
  edited_at timestamptz not null default now()
);

create table if not exists public.message_reads (
  institution_id uuid not null references public.institutions(id) on delete cascade,
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

-- ============================================================================
-- 5. NOTICES ENHANCEMENTS & IN-APP NOTIFICATIONS
-- ============================================================================

alter table public.notices add column if not exists target_class_id uuid;
alter table public.notices add column if not exists target_section_id uuid;
alter table public.notices add column if not exists target_group_id uuid references public.study_groups(id) on delete set null;
alter table public.notices add column if not exists expires_at timestamptz;
alter table public.notices add column if not exists attachment_file_ids uuid[] not null default '{}';

create table if not exists public.notice_reads (
  institution_id uuid not null references public.institutions(id) on delete cascade,
  notice_id uuid not null references public.notices(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (notice_id, user_id)
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  recipient_user_id uuid not null references auth.users(id) on delete cascade,
  event_type text not null,
  title text not null,
  body text not null,
  link_module text,
  link_entity_id text,
  dedup_key text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create unique index if not exists notifications_dedup_unique
  on public.notifications(institution_id, recipient_user_id, dedup_key)
  where dedup_key is not null;

-- ============================================================================
-- 6. AUDIT LOGS EXTENSIONS
-- ============================================================================

alter table public.audit_logs add column if not exists resource_type text;
alter table public.audit_logs add column if not exists resource_id text;
alter table public.audit_logs add column if not exists ip_address text;
alter table public.audit_logs add column if not exists metadata jsonb not null default '{}'::jsonb;

commit;
