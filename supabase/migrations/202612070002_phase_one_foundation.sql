begin;

create table if not exists public.institution_settings (
  institution_id uuid primary key references public.institutions(id) on delete cascade,
  legal_name text,
  address text,
  phone text,
  email text,
  website text,
  timezone text not null default 'Asia/Kathmandu',
  currency_code text not null default 'NPR',
  academic_year_label text,
  updated_at timestamptz not null default now(),
  constraint institution_settings_contact_lengths check (length(coalesce(legal_name,'')) <= 180 and length(coalesce(address,'')) <= 500 and length(coalesce(phone,'')) <= 40 and length(coalesce(email,'')) <= 254 and length(coalesce(website,'')) <= 240)
);

create table if not exists public.academic_years (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  name text not null,
  starts_on date not null,
  ends_on date not null,
  is_current boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  constraint academic_years_dates check (ends_on > starts_on),
  constraint academic_years_name_length check (length(btrim(name)) between 1 and 80),
  unique (institution_id, name),
  unique (institution_id, id)
);
create unique index if not exists academic_years_one_current on public.academic_years(institution_id) where is_current and archived_at is null;

create table if not exists public.programs (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  code text not null,
  name text not null,
  award text,
  duration_semesters smallint not null default 8,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (institution_id, code),
  unique (institution_id, id),
  constraint programs_duration check (duration_semesters between 1 and 24),
  constraint programs_names check (length(btrim(code)) between 1 and 20 and length(btrim(name)) between 1 and 140 and length(coalesce(award,'')) <= 100)
);

create table if not exists public.semesters (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  program_id uuid not null,
  academic_year_id uuid not null,
  semester_number smallint not null,
  name text not null,
  starts_on date,
  ends_on date,
  created_at timestamptz not null default now(),
  foreign key (institution_id, program_id) references public.programs(institution_id, id) on delete cascade,
  foreign key (institution_id, academic_year_id) references public.academic_years(institution_id, id) on delete restrict,
  unique (institution_id, program_id, academic_year_id, semester_number),
  unique (institution_id, id),
  constraint semesters_number check (semester_number between 1 and 24),
  constraint semesters_dates check (starts_on is null or ends_on is null or ends_on > starts_on),
  constraint semesters_name_length check (length(btrim(name)) between 1 and 80)
);

create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  program_id uuid not null,
  academic_year_id uuid not null,
  semester_id uuid,
  name text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  foreign key (institution_id, program_id) references public.programs(institution_id, id) on delete restrict,
  foreign key (institution_id, academic_year_id) references public.academic_years(institution_id, id) on delete restrict,
  foreign key (institution_id, semester_id) references public.semesters(institution_id, id) on delete set null,
  unique (institution_id, id),
  unique (institution_id, program_id, academic_year_id, name),
  constraint classes_name_length check (length(btrim(name)) between 1 and 80)
);

create table if not exists public.sections (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  class_id uuid not null,
  code text not null,
  capacity integer,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  foreign key (institution_id, class_id) references public.classes(institution_id, id) on delete cascade,
  unique (institution_id, id),
  unique (institution_id, class_id, id),
  unique (institution_id, class_id, code),
  constraint sections_values check (length(btrim(code)) between 1 and 30 and (capacity is null or capacity between 1 and 5000))
);

create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  program_id uuid,
  code text not null,
  name text not null,
  credit_hours numeric(4,1),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  foreign key (institution_id, program_id) references public.programs(institution_id, id) on delete restrict,
  unique (institution_id, id),
  unique (institution_id, program_id, code),
  constraint subjects_values check (length(btrim(code)) between 1 and 24 and length(btrim(name)) between 1 and 140 and (credit_hours is null or credit_hours between 0.5 and 99))
);

alter table public.institution_staff add column if not exists user_id uuid references auth.users(id) on delete set null;
alter table public.institution_staff add constraint institution_staff_institution_id_id_key unique (institution_id, id);
alter table public.students add constraint students_institution_id_id_key unique (institution_id, id);
create unique index if not exists institution_staff_user_unique on public.institution_staff(institution_id, user_id) where user_id is not null;
alter table public.students add column if not exists date_of_birth date;
alter table public.students add column if not exists gender text;
alter table public.students add column if not exists email text;
alter table public.students add column if not exists phone text;
alter table public.students add column if not exists address text;
alter table public.students add column if not exists enrolled_on date not null default current_date;
alter table public.students add column if not exists archived_at timestamptz;
alter table public.students add column if not exists program_id uuid;
alter table public.students add column if not exists academic_year_id uuid;
alter table public.students add column if not exists class_id uuid;
alter table public.students add column if not exists section_id uuid;
alter table public.students add constraint students_program_tenant_fk foreign key (institution_id, program_id) references public.programs(institution_id, id) on delete restrict;
alter table public.students add constraint students_year_tenant_fk foreign key (institution_id, academic_year_id) references public.academic_years(institution_id, id) on delete restrict;
alter table public.students add constraint students_class_tenant_fk foreign key (institution_id, class_id) references public.classes(institution_id, id) on delete restrict;
alter table public.students add constraint students_section_class_tenant_fk foreign key (institution_id, class_id, section_id) references public.sections(institution_id, class_id, id) on delete restrict;
alter table public.students add constraint students_section_requires_class check (section_id is null or class_id is not null);
alter table public.students add constraint students_gender_check check (gender is null or gender in ('female','male','non_binary','prefer_not_to_say'));
alter table public.students add constraint students_profile_lengths check (length(coalesce(email,'')) <= 254 and length(coalesce(phone,'')) <= 40 and length(coalesce(address,'')) <= 500);

create table if not exists public.guardians (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  full_name text not null,
  email text,
  phone text,
  relationship text,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  unique (institution_id, id),
  constraint guardians_values check (length(btrim(full_name)) between 1 and 150 and length(coalesce(email,'')) <= 254 and length(coalesce(phone,'')) <= 40 and length(coalesce(relationship,'')) <= 60)
);
create unique index if not exists guardians_user_unique on public.guardians(institution_id, user_id) where user_id is not null;

create table if not exists public.student_guardians (
  institution_id uuid not null references public.institutions(id) on delete cascade,
  student_id uuid not null,
  guardian_id uuid not null,
  relationship text not null,
  is_primary boolean not null default false,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (institution_id, student_id, guardian_id),
  foreign key (institution_id, student_id) references public.students(institution_id, id) on delete cascade,
  foreign key (institution_id, guardian_id) references public.guardians(institution_id, id) on delete cascade,
  constraint student_guardians_relationship check (length(btrim(relationship)) between 1 and 60)
);
create unique index if not exists student_guardians_one_primary on public.student_guardians(institution_id, student_id) where is_primary;

create table if not exists public.teacher_class_assignments (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  teacher_id uuid not null,
  class_id uuid not null,
  academic_year_id uuid not null,
  section_id uuid,
  created_at timestamptz not null default now(),
  foreign key (institution_id, teacher_id) references public.institution_staff(institution_id, id) on delete cascade,
  foreign key (institution_id, class_id) references public.classes(institution_id, id) on delete cascade,
  foreign key (institution_id, academic_year_id) references public.academic_years(institution_id, id) on delete restrict,
  foreign key (institution_id, class_id, section_id) references public.sections(institution_id, class_id, id) on delete cascade,
  unique (institution_id, teacher_id, class_id, academic_year_id, section_id)
);

create table if not exists public.teacher_subject_assignments (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  teacher_id uuid not null,
  subject_id uuid not null,
  class_id uuid not null,
  academic_year_id uuid not null,
  section_id uuid,
  created_at timestamptz not null default now(),
  foreign key (institution_id, teacher_id) references public.institution_staff(institution_id, id) on delete cascade,
  foreign key (institution_id, subject_id) references public.subjects(institution_id, id) on delete restrict,
  foreign key (institution_id, class_id) references public.classes(institution_id, id) on delete cascade,
  foreign key (institution_id, academic_year_id) references public.academic_years(institution_id, id) on delete restrict,
  foreign key (institution_id, class_id, section_id) references public.sections(institution_id, class_id, id) on delete cascade,
  unique (institution_id, teacher_id, subject_id, class_id, academic_year_id, section_id)
);

alter table public.institution_memberships drop constraint if exists institution_memberships_role_check;
alter table public.institution_memberships add constraint institution_memberships_role_check check (role in ('admin','staff','librarian','teacher','parent'));

-- Catalogs are visible to authorized institutional roles; only admins mutate configuration.
do $$
declare t text;
begin
  foreach t in array array['institution_settings','academic_years','programs','semesters','classes','sections','subjects'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.has_institution_role(institution_id, array[''admin'',''staff'',''teacher'',''librarian'']::text[]))', t || '_tenant_read', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.has_institution_role(institution_id, array[''admin'']::text[]))', t || '_admin_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.has_institution_role(institution_id, array[''admin'']::text[])) with check (public.has_institution_role(institution_id, array[''admin'']::text[]))', t || '_admin_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.has_institution_role(institution_id, array[''admin'']::text[]))', t || '_admin_delete', t);
  end loop;
end $$;

alter table public.guardians enable row level security;
grant select, insert, update, delete on public.guardians to authenticated;
create policy guardians_staff_read on public.guardians for select to authenticated using (public.has_institution_role(institution_id, array['admin','staff']::text[]));
create policy guardians_self_read on public.guardians for select to authenticated using (user_id = auth.uid() and verified_at is not null);
create policy guardians_admin_insert on public.guardians for insert to authenticated with check (public.has_institution_role(institution_id, array['admin']::text[]));
create policy guardians_admin_update on public.guardians for update to authenticated using (public.has_institution_role(institution_id, array['admin']::text[])) with check (public.has_institution_role(institution_id, array['admin']::text[]));
create policy guardians_admin_delete on public.guardians for delete to authenticated using (public.has_institution_role(institution_id, array['admin']::text[]));

alter table public.student_guardians enable row level security;
grant select, insert, update, delete on public.student_guardians to authenticated;
create policy student_guardians_staff_read on public.student_guardians for select to authenticated using (public.has_institution_role(institution_id, array['admin','staff']::text[]));
create policy student_guardians_verified_parent_read on public.student_guardians for select to authenticated using (verified_at is not null and exists (select 1 from public.guardians g where g.id = guardian_id and g.institution_id = student_guardians.institution_id and g.user_id = auth.uid() and g.verified_at is not null));
create policy student_guardians_admin_insert on public.student_guardians for insert to authenticated with check (public.has_institution_role(institution_id, array['admin']::text[]));
create policy student_guardians_admin_update on public.student_guardians for update to authenticated using (public.has_institution_role(institution_id, array['admin']::text[])) with check (public.has_institution_role(institution_id, array['admin']::text[]));
create policy student_guardians_admin_delete on public.student_guardians for delete to authenticated using (public.has_institution_role(institution_id, array['admin']::text[]));

alter table public.teacher_class_assignments enable row level security;
alter table public.teacher_subject_assignments enable row level security;
grant select, insert, update, delete on public.teacher_class_assignments, public.teacher_subject_assignments to authenticated;
create policy teacher_class_assignments_admin_read on public.teacher_class_assignments for select to authenticated using (public.has_institution_role(institution_id, array['admin','staff']::text[]));
create policy teacher_class_assignments_self_read on public.teacher_class_assignments for select to authenticated using (exists (select 1 from public.institution_staff s where s.id = teacher_id and s.institution_id = teacher_class_assignments.institution_id and s.user_id = auth.uid()));
create policy teacher_class_assignments_admin_insert on public.teacher_class_assignments for insert to authenticated with check (public.has_institution_role(institution_id, array['admin']::text[]));
create policy teacher_class_assignments_admin_update on public.teacher_class_assignments for update to authenticated using (public.has_institution_role(institution_id, array['admin']::text[])) with check (public.has_institution_role(institution_id, array['admin']::text[]));
create policy teacher_class_assignments_admin_delete on public.teacher_class_assignments for delete to authenticated using (public.has_institution_role(institution_id, array['admin']::text[]));
create policy teacher_subject_assignments_admin_read on public.teacher_subject_assignments for select to authenticated using (public.has_institution_role(institution_id, array['admin','staff']::text[]));
create policy teacher_subject_assignments_self_read on public.teacher_subject_assignments for select to authenticated using (exists (select 1 from public.institution_staff s where s.id = teacher_id and s.institution_id = teacher_subject_assignments.institution_id and s.user_id = auth.uid()));
create policy teacher_subject_assignments_admin_insert on public.teacher_subject_assignments for insert to authenticated with check (public.has_institution_role(institution_id, array['admin']::text[]));
create policy teacher_subject_assignments_admin_update on public.teacher_subject_assignments for update to authenticated using (public.has_institution_role(institution_id, array['admin']::text[])) with check (public.has_institution_role(institution_id, array['admin']::text[]));
create policy teacher_subject_assignments_admin_delete on public.teacher_subject_assignments for delete to authenticated using (public.has_institution_role(institution_id, array['admin']::text[]));

alter table public.students enable row level security;
grant select, insert, update, delete on public.students to authenticated;
drop policy if exists tenant_read on public.students;
drop policy if exists tenant_insert on public.students;
drop policy if exists tenant_update on public.students;
drop policy if exists tenant_delete on public.students;
create policy students_tenant_read on public.students for select to authenticated using (public.has_institution_role(institution_id, array['admin','staff','librarian']::text[]));
create policy students_tenant_insert on public.students for insert to authenticated with check (public.has_institution_role(institution_id, array['admin']::text[]));
create policy students_tenant_update on public.students for update to authenticated using (public.has_institution_role(institution_id, array['admin']::text[])) with check (public.has_institution_role(institution_id, array['admin']::text[]));
create policy students_tenant_delete on public.students for delete to authenticated using (public.has_institution_role(institution_id, array['admin']::text[]));

-- Membership role assignment is administrator-controlled; account holders can still read their own membership.
grant select, insert, update, delete on public.institution_memberships to authenticated;
create policy institution_memberships_admin_read on public.institution_memberships for select to authenticated using (public.has_institution_role(institution_id, array['admin']::text[]));
create policy institution_memberships_admin_insert on public.institution_memberships for insert to authenticated with check (public.has_institution_role(institution_id, array['admin']::text[]));
create policy institution_memberships_admin_update on public.institution_memberships for update to authenticated using (public.has_institution_role(institution_id, array['admin']::text[])) with check (public.has_institution_role(institution_id, array['admin']::text[]));
create policy institution_memberships_admin_delete on public.institution_memberships for delete to authenticated using (public.has_institution_role(institution_id, array['admin']::text[]));

create or replace function public.set_current_academic_year(p_institution uuid, p_year uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.has_institution_role(p_institution, array['admin']::text[]) then
    raise exception using errcode = '42501', message = 'Institution administrator access is required';
  end if;
  if not exists (select 1 from public.academic_years y where y.id = p_year and y.institution_id = p_institution and y.archived_at is null) then
    raise exception using errcode = '22023', message = 'Academic year is unavailable';
  end if;
  update public.academic_years set is_current = false where institution_id = p_institution and is_current;
  update public.academic_years set is_current = true where institution_id = p_institution and id = p_year;
end;
$$;
revoke all on function public.set_current_academic_year(uuid, uuid) from public, anon;
grant execute on function public.set_current_academic_year(uuid, uuid) to authenticated;

commit;
