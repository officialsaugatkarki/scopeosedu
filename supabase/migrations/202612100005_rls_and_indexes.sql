-- Migration 5: Comprehensive Row Level Security (RLS), Private Storage Policies, and Performance Indexes

begin;

-- ============================================================================
-- 1. SECURITY HELPER FUNCTIONS (SECURITY DEFINER, search_path='')
-- ============================================================================

create or replace function public.is_student_self(p_institution uuid, p_student uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.students s
    where s.id = p_student
      and s.institution_id = p_institution
      and s.user_id = (select auth.uid())
      and s.archived_at is null
  );
$$;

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
      and g.verified_at is not null
      and g.user_id = (select auth.uid())
  );
$$;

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
      and (
        exists (
          select 1 from public.teacher_class_assignments tca
          where tca.institution_id = p_institution
            and tca.teacher_id = stf.id
            and tca.class_id = stu.class_id
            and (tca.section_id is null or tca.section_id = stu.section_id)
        )
        or exists (
          select 1 from public.teacher_subject_assignments tsa
          where tsa.institution_id = p_institution
            and tsa.teacher_id = stf.id
            and tsa.class_id = stu.class_id
            and (tsa.section_id is null or tsa.section_id = stu.section_id)
        )
        or stu.class_id is null
      )
  );
$$;

create or replace function public.is_approved_group_member(p_institution uuid, p_group uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.study_groups g
    where g.id = p_group
      and g.institution_id = p_institution
      and g.created_by = (select auth.uid())
  )
  or exists (
    select 1
    from public.group_memberships gm
    where gm.institution_id = p_institution
      and gm.group_id = p_group
      and gm.user_id = (select auth.uid())
      and gm.status = 'approved'
  );
$$;

create or replace function public.is_conversation_participant(p_institution uuid, p_conversation uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.conversation_participants cp
    where cp.institution_id = p_institution
      and cp.conversation_id = p_conversation
      and cp.user_id = (select auth.uid())
  )
  or exists (
    select 1
    from public.conversations c
    where c.id = p_conversation
      and c.institution_id = p_institution
      and c.conversation_type = 'group'
      and c.group_id is not null
      and public.is_approved_group_member(p_institution, c.group_id)
  );
$$;

revoke all on function public.is_student_self(uuid, uuid) from public;
revoke all on function public.is_verified_parent_of(uuid, uuid) from public;
revoke all on function public.is_teacher_for_student(uuid, uuid) from public;
revoke all on function public.is_approved_group_member(uuid, uuid) from public;
revoke all on function public.is_conversation_participant(uuid, uuid) from public;

grant execute on function public.is_student_self(uuid, uuid) to authenticated;
grant execute on function public.is_verified_parent_of(uuid, uuid) to authenticated;
grant execute on function public.is_teacher_for_student(uuid, uuid) to authenticated;
grant execute on function public.is_approved_group_member(uuid, uuid) to authenticated;
grant execute on function public.is_conversation_participant(uuid, uuid) to authenticated;

-- ============================================================================
-- 2. ENABLE RLS & GRANTS ON ALL EXPOSED TABLES
-- ============================================================================

do $$
declare
  t text;
  all_tables text[] := array[
    'institutions', 'institution_memberships', 'user_profiles', 'institution_staff',
    'students', 'admission_applications', 'admission_campaigns', 'admission_stage_logs',
    'library_categories', 'library_books', 'library_book_copies', 'library_issues',
    'attendance_records', 'attendance_correction_logs',
    'student_fee_charges', 'student_fee_payments', 'fee_categories', 'fee_structures',
    'fee_scholarships', 'fee_invoices', 'fee_invoice_items', 'fee_invoice_payments', 'fee_adjustments',
    'expense_categories', 'expenses',
    'chart_of_accounts', 'bank_cash_accounts', 'accounting_vouchers', 'journal_lines', 'bank_transactions',
    'staff_attendance_records', 'staff_leaves', 'salary_structures', 'employee_loans_advances',
    'payroll_periods', 'payroll_items', 'salary_payments',
    'examinations', 'examination_marks', 'grading_scales', 'timetable_events',
    'academic_sessions', 'student_enrollments', 'student_notes_records',
    'notices', 'notice_reads', 'notifications',
    'transport_vehicles', 'transport_routes', 'transport_assignments',
    'hostels', 'hostel_rooms', 'hostel_allocations', 'institutional_assets',
    'file_attachments', 'study_groups', 'group_invitations', 'group_memberships',
    'evaluation_rubrics', 'rubric_criteria', 'assignments', 'assignment_submissions',
    'submission_evaluations', 'scholarship_evaluation_configs',
    'conversations', 'conversation_participants', 'messages', 'message_edits', 'message_reads',
    'audit_logs'
  ];
begin
  foreach t in array all_tables loop
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- ============================================================================
-- 3. CORE IDENTITY & PROFILES RLS
-- ============================================================================

drop policy if exists institutions_member_read on public.institutions;
create policy institutions_member_read on public.institutions
  for select to authenticated
  using (exists (
    select 1 from public.institution_memberships m
    where m.institution_id = institutions.id and m.user_id = (select auth.uid()) and m.active = true
  ));

drop policy if exists institution_memberships_self_read on public.institution_memberships;
create policy institution_memberships_self_read on public.institution_memberships
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists user_profiles_self_read on public.user_profiles;
create policy user_profiles_self_read on public.user_profiles
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (institution_id is not null and public.has_institution_role(institution_id, array['admin', 'staff', 'academic_coordinator', 'hr_manager', 'teacher']::text[]))
  );

drop policy if exists user_profiles_self_upsert on public.user_profiles;
create policy user_profiles_self_upsert on public.user_profiles
  for insert to authenticated
  with check (user_id = (select auth.uid()) or (institution_id is not null and public.has_institution_role(institution_id, array['admin']::text[])));

drop policy if exists user_profiles_self_update on public.user_profiles;
create policy user_profiles_self_update on public.user_profiles
  for update to authenticated
  using (user_id = (select auth.uid()) or (institution_id is not null and public.has_institution_role(institution_id, array['admin']::text[])))
  with check (user_id = (select auth.uid()) or (institution_id is not null and public.has_institution_role(institution_id, array['admin']::text[])));

-- ============================================================================
-- 4. INSTITUTION CATALOGS (Allow students & parents to read non-sensitive catalogs)
-- ============================================================================

do $$
declare t text;
begin
  foreach t in array array['institution_settings','academic_years','programs','semesters','classes','sections','subjects'] loop
    execute format('drop policy if exists %I on public.%I', t || '_tenant_read', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.has_institution_role(institution_id, array[''admin'',''staff'',''academic_coordinator'',''accountant'',''hr_manager'',''admission_officer'',''teacher'',''librarian'',''receptionist'',''parent'',''student'']::text[]))', t || '_tenant_read', t);
  end loop;
end $$;

-- ============================================================================
-- 5. STUDENTS, STAFF, GUARDIANS, ADMISSIONS
-- ============================================================================

drop policy if exists students_tenant_read on public.students;
create policy students_tenant_read on public.students
  for select to authenticated
  using (
    public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'admission_officer', 'staff', 'accountant', 'librarian']::text[])
    or (public.has_institution_role(institution_id, array['teacher']::text[]) and public.is_teacher_for_student(institution_id, id))
    or public.is_student_self(institution_id, id)
    or public.is_verified_parent_of(institution_id, id)
  );

drop policy if exists students_tenant_insert on public.students;
create policy students_tenant_insert on public.students
  for insert to authenticated
  with check (public.has_institution_role(institution_id, array['admin', 'admission_officer', 'staff']::text[]));

drop policy if exists students_tenant_update on public.students;
create policy students_tenant_update on public.students
  for update to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'staff']::text[]))
  with check (public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'staff']::text[]));

drop policy if exists students_tenant_delete on public.students;
create policy students_tenant_delete on public.students
  for delete to authenticated
  using (public.has_institution_role(institution_id, array['super_admin']::text[]));

drop policy if exists institution_staff_read on public.institution_staff;
create policy institution_staff_read on public.institution_staff
  for select to authenticated
  using (
    public.has_institution_role(institution_id, array['admin', 'hr_manager', 'accountant', 'academic_coordinator', 'staff', 'librarian', 'teacher', 'parent', 'student']::text[])
  );

drop policy if exists institution_staff_write on public.institution_staff;
create policy institution_staff_write on public.institution_staff
  for all to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'hr_manager']::text[]))
  with check (public.has_institution_role(institution_id, array['admin', 'hr_manager']::text[]));

-- Guardians: teachers can read guardians of their assigned students for parent communication
drop policy if exists guardians_teacher_read on public.guardians;
create policy guardians_teacher_read on public.guardians
  for select to authenticated
  using (
    public.has_institution_role(institution_id, array['teacher']::text[])
    and exists (
      select 1 from public.student_guardians sg
      where sg.institution_id = guardians.institution_id
        and sg.guardian_id = guardians.id
        and public.is_teacher_for_student(guardians.institution_id, sg.student_id)
    )
  );

drop policy if exists student_guardians_teacher_read on public.student_guardians;
create policy student_guardians_teacher_read on public.student_guardians
  for select to authenticated
  using (
    public.has_institution_role(institution_id, array['teacher']::text[])
    and public.is_teacher_for_student(institution_id, student_id)
  );

-- Admissions
drop policy if exists admission_applications_rw on public.admission_applications;
create policy admission_applications_rw on public.admission_applications
  for all to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'admission_officer', 'staff']::text[]))
  with check (public.has_institution_role(institution_id, array['admin', 'admission_officer', 'staff']::text[]));

drop policy if exists admission_campaigns_read on public.admission_campaigns;
create policy admission_campaigns_read on public.admission_campaigns
  for select to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'admission_officer', 'staff']::text[]));

drop policy if exists admission_campaigns_write on public.admission_campaigns;
create policy admission_campaigns_write on public.admission_campaigns
  for all to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'admission_officer']::text[]))
  with check (public.has_institution_role(institution_id, array['admin', 'admission_officer']::text[]));

drop policy if exists admission_stage_logs_rw on public.admission_stage_logs;
create policy admission_stage_logs_rw on public.admission_stage_logs
  for all to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'admission_officer', 'staff']::text[]))
  with check (public.has_institution_role(institution_id, array['admin', 'admission_officer', 'staff']::text[]));

-- ============================================================================
-- 6. ATTENDANCE, ACADEMICS, EXAMS & TIMETABLE RLS
-- ============================================================================

drop policy if exists attendance_read on public.attendance_records;
create policy attendance_read on public.attendance_records
  for select to authenticated
  using (
    public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'staff']::text[])
    or (public.has_institution_role(institution_id, array['teacher']::text[]) and public.is_teacher_for_student(institution_id, student_id))
    or public.is_student_self(institution_id, student_id)
    or public.is_verified_parent_of(institution_id, student_id)
  );

drop policy if exists attendance_write on public.attendance_records;
create policy attendance_write on public.attendance_records
  for insert to authenticated
  with check (
    public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'staff']::text[])
    or (public.has_institution_role(institution_id, array['teacher']::text[]) and public.is_teacher_for_student(institution_id, student_id))
  );

drop policy if exists attendance_update on public.attendance_records;
create policy attendance_update on public.attendance_records
  for update to authenticated
  using (
    public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'staff']::text[])
    or (public.has_institution_role(institution_id, array['teacher']::text[]) and public.is_teacher_for_student(institution_id, student_id))
  )
  with check (
    public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'staff']::text[])
    or (public.has_institution_role(institution_id, array['teacher']::text[]) and public.is_teacher_for_student(institution_id, student_id))
  );

drop policy if exists attendance_corrections_read on public.attendance_correction_logs;
create policy attendance_corrections_read on public.attendance_correction_logs
  for select to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'staff', 'teacher']::text[]));

drop policy if exists attendance_corrections_insert on public.attendance_correction_logs;
create policy attendance_corrections_insert on public.attendance_correction_logs
  for insert to authenticated
  with check (public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'staff', 'teacher']::text[]));

-- Examinations: Unpublished exams/marks are hidden from students & parents!
drop policy if exists examinations_read on public.examinations;
create policy examinations_read on public.examinations
  for select to authenticated
  using (
    public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'teacher', 'staff']::text[])
    or (published_at is not null and public.has_institution_role(institution_id, array['student', 'parent']::text[]))
  );

drop policy if exists examinations_write on public.examinations;
create policy examinations_write on public.examinations
  for all to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'academic_coordinator']::text[]))
  with check (public.has_institution_role(institution_id, array['admin', 'academic_coordinator']::text[]));

drop policy if exists examination_marks_read on public.examination_marks;
create policy examination_marks_read on public.examination_marks
  for select to authenticated
  using (
    public.has_institution_role(institution_id, array['admin', 'academic_coordinator']::text[])
    or (public.has_institution_role(institution_id, array['teacher']::text[]) and public.is_teacher_for_student(institution_id, student_id))
    or (
      exists (select 1 from public.examinations e where e.id = examination_id and e.institution_id = examination_marks.institution_id and e.published_at is not null)
      and (public.is_student_self(institution_id, student_id) or public.is_verified_parent_of(institution_id, student_id))
    )
  );

drop policy if exists examination_marks_write on public.examination_marks;
create policy examination_marks_write on public.examination_marks
  for all to authenticated
  using (
    public.has_institution_role(institution_id, array['admin', 'academic_coordinator']::text[])
    or (public.has_institution_role(institution_id, array['teacher']::text[]) and public.is_teacher_for_student(institution_id, student_id))
  )
  with check (
    public.has_institution_role(institution_id, array['admin', 'academic_coordinator']::text[])
    or (public.has_institution_role(institution_id, array['teacher']::text[]) and public.is_teacher_for_student(institution_id, student_id))
  );

drop policy if exists grading_scales_read on public.grading_scales;
create policy grading_scales_read on public.grading_scales
  for select to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'teacher', 'staff', 'student', 'parent']::text[]));

drop policy if exists grading_scales_write on public.grading_scales;
create policy grading_scales_write on public.grading_scales
  for all to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'academic_coordinator']::text[]))
  with check (public.has_institution_role(institution_id, array['admin', 'academic_coordinator']::text[]));

drop policy if exists timetable_read on public.timetable_events;
create policy timetable_read on public.timetable_events
  for select to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'staff', 'teacher', 'student', 'parent']::text[]));

drop policy if exists timetable_write on public.timetable_events;
create policy timetable_write on public.timetable_events
  for all to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'staff', 'teacher']::text[]))
  with check (public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'staff', 'teacher']::text[]));

drop policy if exists academic_sessions_read on public.academic_sessions;
create policy academic_sessions_read on public.academic_sessions
  for select to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'staff', 'teacher', 'student', 'parent', 'accountant']::text[]));

drop policy if exists academic_sessions_write on public.academic_sessions;
create policy academic_sessions_write on public.academic_sessions
  for all to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'academic_coordinator']::text[]))
  with check (public.has_institution_role(institution_id, array['admin', 'academic_coordinator']::text[]));

drop policy if exists student_enrollments_read on public.student_enrollments;
create policy student_enrollments_read on public.student_enrollments
  for select to authenticated
  using (
    public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'staff', 'teacher']::text[])
    or public.is_student_self(institution_id, student_id)
    or public.is_verified_parent_of(institution_id, student_id)
  );

drop policy if exists student_enrollments_write on public.student_enrollments;
create policy student_enrollments_write on public.student_enrollments
  for all to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'staff']::text[]))
  with check (public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'staff']::text[]));

drop policy if exists student_notes_rw on public.student_notes_records;
create policy student_notes_rw on public.student_notes_records
  for all to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'staff']::text[]))
  with check (public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'staff']::text[]));

-- ============================================================================
-- 7. FINANCE, IMMUTABLE PAYMENTS, EXPENSES & PAYROLL RLS
-- ============================================================================

-- Students & parents can read their own fee charges, invoices, and payment receipts
drop policy if exists fee_charges_read on public.student_fee_charges;
create policy fee_charges_read on public.student_fee_charges
  for select to authenticated
  using (
    public.has_institution_role(institution_id, array['admin', 'accountant']::text[])
    or public.is_student_self(institution_id, student_id)
    or public.is_verified_parent_of(institution_id, student_id)
  );

drop policy if exists fee_charges_write on public.student_fee_charges;
create policy fee_charges_write on public.student_fee_charges
  for insert to authenticated
  with check (public.has_institution_role(institution_id, array['admin', 'accountant']::text[]));

-- Immutable payments: SELECT + INSERT only (NO DELETE!)
drop policy if exists fee_payments_read on public.student_fee_payments;
create policy fee_payments_read on public.student_fee_payments
  for select to authenticated
  using (
    public.has_institution_role(institution_id, array['admin', 'accountant']::text[])
    or exists (
      select 1 from public.student_fee_charges c
      where c.id = charge_id and (public.is_student_self(institution_id, c.student_id) or public.is_verified_parent_of(institution_id, c.student_id))
    )
  );

drop policy if exists fee_payments_insert on public.student_fee_payments;
create policy fee_payments_insert on public.student_fee_payments
  for insert to authenticated
  with check (public.has_institution_role(institution_id, array['admin', 'accountant']::text[]));

drop policy if exists fee_invoices_read on public.fee_invoices;
create policy fee_invoices_read on public.fee_invoices
  for select to authenticated
  using (
    public.has_institution_role(institution_id, array['admin', 'accountant']::text[])
    or public.is_student_self(institution_id, student_id)
    or public.is_verified_parent_of(institution_id, student_id)
  );

drop policy if exists fee_invoices_write on public.fee_invoices;
create policy fee_invoices_write on public.fee_invoices
  for insert to authenticated
  with check (public.has_institution_role(institution_id, array['admin', 'accountant']::text[]));

drop policy if exists fee_invoices_update on public.fee_invoices;
create policy fee_invoices_update on public.fee_invoices
  for update to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'accountant']::text[]))
  with check (public.has_institution_role(institution_id, array['admin', 'accountant']::text[]));

drop policy if exists fee_invoice_items_read on public.fee_invoice_items;
create policy fee_invoice_items_read on public.fee_invoice_items
  for select to authenticated
  using (
    public.has_institution_role(institution_id, array['admin', 'accountant']::text[])
    or exists (
      select 1 from public.fee_invoices fi
      where fi.id = invoice_id and (public.is_student_self(institution_id, fi.student_id) or public.is_verified_parent_of(institution_id, fi.student_id))
    )
  );

drop policy if exists fee_invoice_items_insert on public.fee_invoice_items;
create policy fee_invoice_items_insert on public.fee_invoice_items
  for insert to authenticated
  with check (public.has_institution_role(institution_id, array['admin', 'accountant']::text[]));

-- Immutable fee_invoice_payments: NO DELETE! Update only for reversal status flag
drop policy if exists fee_invoice_payments_read on public.fee_invoice_payments;
create policy fee_invoice_payments_read on public.fee_invoice_payments
  for select to authenticated
  using (
    public.has_institution_role(institution_id, array['admin', 'accountant']::text[])
    or public.is_student_self(institution_id, student_id)
    or public.is_verified_parent_of(institution_id, student_id)
  );

drop policy if exists fee_invoice_payments_insert on public.fee_invoice_payments;
create policy fee_invoice_payments_insert on public.fee_invoice_payments
  for insert to authenticated
  with check (public.has_institution_role(institution_id, array['admin', 'accountant']::text[]));

drop policy if exists fee_invoice_payments_update on public.fee_invoice_payments;
create policy fee_invoice_payments_update on public.fee_invoice_payments
  for update to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'accountant']::text[]))
  with check (public.has_institution_role(institution_id, array['admin', 'accountant']::text[]));

-- Fee categories, structures, scholarships, adjustments, expenses, accounting, payroll
do $$
declare t text;
begin
  foreach t in array array[
    'fee_categories', 'fee_structures', 'fee_scholarships', 'fee_adjustments',
    'expense_categories', 'chart_of_accounts', 'bank_cash_accounts', 'bank_transactions'
  ] loop
    execute format('drop policy if exists %I on public.%I', t || '_acct_rw', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.has_institution_role(institution_id, array[''admin'',''accountant'']::text[])) with check (public.has_institution_role(institution_id, array[''admin'',''accountant'']::text[]))', t || '_acct_rw', t);
  end loop;
end $$;

-- Immutable expenses & accounting vouchers (NO DELETE!)
drop policy if exists expenses_acct_read on public.expenses;
create policy expenses_acct_read on public.expenses for select to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'accountant']::text[]));
drop policy if exists expenses_acct_insert on public.expenses;
create policy expenses_acct_insert on public.expenses for insert to authenticated
  with check (public.has_institution_role(institution_id, array['admin', 'accountant']::text[]));
drop policy if exists expenses_acct_update on public.expenses;
create policy expenses_acct_update on public.expenses for update to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'accountant']::text[]))
  with check (public.has_institution_role(institution_id, array['admin', 'accountant']::text[]));

drop policy if exists vouchers_acct_read on public.accounting_vouchers;
create policy vouchers_acct_read on public.accounting_vouchers for select to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'accountant']::text[]));
drop policy if exists vouchers_acct_insert on public.accounting_vouchers;
create policy vouchers_acct_insert on public.accounting_vouchers for insert to authenticated
  with check (public.has_institution_role(institution_id, array['admin', 'accountant']::text[]));
drop policy if exists vouchers_acct_update on public.accounting_vouchers;
create policy vouchers_acct_update on public.accounting_vouchers for update to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'accountant']::text[]))
  with check (public.has_institution_role(institution_id, array['admin', 'accountant']::text[]));

drop policy if exists journal_lines_acct_read on public.journal_lines;
create policy journal_lines_acct_read on public.journal_lines for select to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'accountant']::text[]));
drop policy if exists journal_lines_acct_insert on public.journal_lines;
create policy journal_lines_acct_insert on public.journal_lines for insert to authenticated
  with check (public.has_institution_role(institution_id, array['admin', 'accountant']::text[]));

do $$
declare t text;
begin
  foreach t in array array[
    'staff_attendance_records', 'staff_leaves', 'salary_structures',
    'employee_loans_advances', 'payroll_periods', 'payroll_items', 'salary_payments'
  ] loop
    execute format('drop policy if exists %I on public.%I', t || '_hr_rw', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.has_institution_role(institution_id, array[''admin'',''hr_manager'',''accountant'']::text[])) with check (public.has_institution_role(institution_id, array[''admin'',''hr_manager'',''accountant'']::text[]))', t || '_hr_rw', t);
  end loop;
end $$;

-- ============================================================================
-- 8. LIBRARY, NOTICES, NOTIFICATIONS, TRANSPORT, HOSTEL, ASSETS
-- ============================================================================

drop policy if exists library_categories_rw on public.library_categories;
create policy library_categories_rw on public.library_categories for all to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'librarian']::text[]))
  with check (public.has_institution_role(institution_id, array['admin', 'librarian']::text[]));

drop policy if exists library_books_read on public.library_books;
create policy library_books_read on public.library_books for select to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'librarian', 'teacher', 'student', 'staff']::text[]));
drop policy if exists library_books_write on public.library_books;
create policy library_books_write on public.library_books for all to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'librarian']::text[]))
  with check (public.has_institution_role(institution_id, array['admin', 'librarian']::text[]));

drop policy if exists library_copies_read on public.library_book_copies;
create policy library_copies_read on public.library_book_copies for select to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'librarian', 'teacher', 'student', 'staff']::text[]));
drop policy if exists library_copies_write on public.library_book_copies;
create policy library_copies_write on public.library_book_copies for all to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'librarian']::text[]))
  with check (public.has_institution_role(institution_id, array['admin', 'librarian']::text[]));

drop policy if exists library_issues_read on public.library_issues;
create policy library_issues_read on public.library_issues for select to authenticated
  using (
    public.has_institution_role(institution_id, array['admin', 'librarian']::text[])
    or (student_id is not null and public.is_student_self(institution_id, student_id))
  );
drop policy if exists library_issues_write on public.library_issues;
create policy library_issues_write on public.library_issues for all to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'librarian']::text[]))
  with check (public.has_institution_role(institution_id, array['admin', 'librarian']::text[]));

drop policy if exists notices_read on public.notices;
create policy notices_read on public.notices for select to authenticated
  using (
    public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'staff']::text[])
    or (
      status = 'published'
      and publish_at <= now()
      and (expires_at is null or expires_at > now())
      and public.has_institution_role(institution_id, array['teacher', 'librarian', 'accountant', 'hr_manager', 'admission_officer', 'receptionist', 'student', 'parent']::text[])
    )
  );
drop policy if exists notices_write on public.notices;
create policy notices_write on public.notices for all to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'staff']::text[]))
  with check (public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'staff']::text[]));

drop policy if exists notice_reads_rw on public.notice_reads;
create policy notice_reads_rw on public.notice_reads for all to authenticated
  using (user_id = (select auth.uid()) or public.has_institution_role(institution_id, array['admin']::text[]))
  with check (user_id = (select auth.uid()));

drop policy if exists notifications_self_read on public.notifications;
create policy notifications_self_read on public.notifications for select to authenticated
  using (recipient_user_id = (select auth.uid()));
drop policy if exists notifications_self_update on public.notifications;
create policy notifications_self_update on public.notifications for update to authenticated
  using (recipient_user_id = (select auth.uid()))
  with check (recipient_user_id = (select auth.uid()));
drop policy if exists notifications_staff_insert on public.notifications;
create policy notifications_staff_insert on public.notifications for insert to authenticated
  with check (public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'staff', 'teacher', 'accountant', 'librarian']::text[]));

do $$
declare t text;
begin
  foreach t in array array['transport_vehicles', 'transport_routes', 'transport_assignments', 'hostels', 'hostel_rooms', 'hostel_allocations', 'institutional_assets'] loop
    execute format('drop policy if exists %I on public.%I', t || '_ops_rw', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.has_institution_role(institution_id, array[''admin'',''staff'']::text[])) with check (public.has_institution_role(institution_id, array[''admin'',''staff'']::text[]))', t || '_ops_rw', t);
  end loop;
end $$;

-- ============================================================================
-- 9. FILES, ASSIGNMENTS, EVALUATIONS, GROUPS & MESSAGING RLS
-- ============================================================================

drop policy if exists file_attachments_read on public.file_attachments;
create policy file_attachments_read on public.file_attachments for select to authenticated
  using (
    deleted_at is null
    and (
      owner_user_id = (select auth.uid())
      or public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'staff']::text[])
      or (entity_type in ('assignment_ref', 'notice', 'institution_logo') and public.has_institution_role(institution_id, array['teacher', 'student', 'parent', 'accountant', 'librarian']::text[]))
      or (entity_type = 'submission' and public.has_institution_role(institution_id, array['teacher']::text[]))
      or (entity_type = 'expense_doc' and public.has_institution_role(institution_id, array['accountant']::text[]))
      or (entity_type = 'group_message' and entity_id is not null and public.is_conversation_participant(institution_id, entity_id))
    )
  );

drop policy if exists file_attachments_insert on public.file_attachments;
create policy file_attachments_insert on public.file_attachments for insert to authenticated
  with check (
    owner_user_id = (select auth.uid())
    and public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'staff', 'teacher', 'student', 'parent', 'accountant', 'librarian']::text[])
  );

drop policy if exists file_attachments_update on public.file_attachments;
create policy file_attachments_update on public.file_attachments for update to authenticated
  using (owner_user_id = (select auth.uid()) or public.has_institution_role(institution_id, array['admin']::text[]))
  with check (owner_user_id = (select auth.uid()) or public.has_institution_role(institution_id, array['admin']::text[]));

drop policy if exists evaluation_rubrics_read on public.evaluation_rubrics;
create policy evaluation_rubrics_read on public.evaluation_rubrics for select to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'teacher', 'student', 'parent']::text[]));
drop policy if exists evaluation_rubrics_write on public.evaluation_rubrics;
create policy evaluation_rubrics_write on public.evaluation_rubrics for all to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'teacher']::text[]))
  with check (public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'teacher']::text[]));

drop policy if exists rubric_criteria_read on public.rubric_criteria;
create policy rubric_criteria_read on public.rubric_criteria for select to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'teacher', 'student', 'parent']::text[]));
drop policy if exists rubric_criteria_write on public.rubric_criteria;
create policy rubric_criteria_write on public.rubric_criteria for all to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'teacher']::text[]))
  with check (public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'teacher']::text[]));

drop policy if exists assignments_read on public.assignments;
create policy assignments_read on public.assignments for select to authenticated
  using (
    public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'teacher']::text[])
    or (
      status in ('published', 'closed')
      and (
        (group_id is null and public.has_institution_role(institution_id, array['student', 'parent']::text[]))
        or (group_id is not null and public.is_approved_group_member(institution_id, group_id))
      )
    )
  );
drop policy if exists assignments_write on public.assignments;
create policy assignments_write on public.assignments for all to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'teacher']::text[]))
  with check (public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'teacher']::text[]));

-- Immutable versioned submissions: students can insert & read own; teachers/admins can read & update status
drop policy if exists submissions_read on public.assignment_submissions;
create policy submissions_read on public.assignment_submissions for select to authenticated
  using (
    public.has_institution_role(institution_id, array['admin', 'academic_coordinator']::text[])
    or (public.has_institution_role(institution_id, array['teacher']::text[]) and public.is_teacher_for_student(institution_id, student_id))
    or public.is_student_self(institution_id, student_id)
    or public.is_verified_parent_of(institution_id, student_id)
  );
drop policy if exists submissions_insert on public.assignment_submissions;
create policy submissions_insert on public.assignment_submissions for insert to authenticated
  with check (
    submitted_by = (select auth.uid())
    and public.is_student_self(institution_id, student_id)
  );
drop policy if exists submissions_update on public.assignment_submissions;
create policy submissions_update on public.assignment_submissions for update to authenticated
  using (
    public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'teacher']::text[])
    or public.is_student_self(institution_id, student_id)
  )
  with check (
    public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'teacher']::text[])
    or public.is_student_self(institution_id, student_id)
  );

drop policy if exists evaluations_read on public.submission_evaluations;
create policy evaluations_read on public.submission_evaluations for select to authenticated
  using (
    public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'teacher']::text[])
    or (
      published_at is not null
      and (public.is_student_self(institution_id, student_id) or public.is_verified_parent_of(institution_id, student_id))
    )
  );
drop policy if exists evaluations_write on public.submission_evaluations;
create policy evaluations_write on public.submission_evaluations for all to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'teacher']::text[]))
  with check (public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'teacher']::text[]));

drop policy if exists scholarship_configs_rw on public.scholarship_evaluation_configs;
create policy scholarship_configs_rw on public.scholarship_evaluation_configs for all to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'academic_coordinator']::text[]))
  with check (public.has_institution_role(institution_id, array['admin', 'academic_coordinator']::text[]));

-- Study Groups & Invitations
drop policy if exists study_groups_read on public.study_groups;
create policy study_groups_read on public.study_groups for select to authenticated
  using (
    public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'teacher']::text[])
    or public.is_approved_group_member(institution_id, id)
    or exists (
      select 1 from public.group_memberships gm
      where gm.group_id = study_groups.id and gm.user_id = (select auth.uid())
    )
  );
drop policy if exists study_groups_write on public.study_groups;
create policy study_groups_write on public.study_groups for all to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'teacher']::text[]))
  with check (public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'teacher']::text[]));

drop policy if exists group_invitations_read on public.group_invitations;
create policy group_invitations_read on public.group_invitations for select to authenticated
  using (
    public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'teacher', 'student']::text[])
  );
drop policy if exists group_invitations_write on public.group_invitations;
create policy group_invitations_write on public.group_invitations for all to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'teacher']::text[]))
  with check (public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'teacher']::text[]));

drop policy if exists group_memberships_read on public.group_memberships;
create policy group_memberships_read on public.group_memberships for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'teacher']::text[])
    or public.is_approved_group_member(institution_id, group_id)
  );
drop policy if exists group_memberships_insert on public.group_memberships;
create policy group_memberships_insert on public.group_memberships for insert to authenticated
  with check (
    public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'teacher']::text[])
    or (
      user_id = (select auth.uid())
      and status = 'pending'
      and member_role = 'student'
      and public.has_institution_role(institution_id, array['student']::text[])
      and exists (select 1 from public.students s where s.id = student_id and s.user_id = (select auth.uid()) and s.active = true and s.archived_at is null)
    )
  );
drop policy if exists group_memberships_update on public.group_memberships;
create policy group_memberships_update on public.group_memberships for update to authenticated
  using (public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'teacher']::text[]))
  with check (public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'teacher']::text[]));

-- Conversations & Messages: strictly scoped to participants (and NEVER unrestricted to accountants!)
drop policy if exists conversations_read on public.conversations;
create policy conversations_read on public.conversations for select to authenticated
  using (
    public.is_conversation_participant(institution_id, id)
    or public.has_institution_role(institution_id, array['super_admin']::text[])
  );
drop policy if exists conversations_insert on public.conversations;
create policy conversations_insert on public.conversations for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'teacher', 'parent']::text[])
  );

drop policy if exists conversation_participants_read on public.conversation_participants;
create policy conversation_participants_read on public.conversation_participants for select to authenticated
  using (public.is_conversation_participant(institution_id, conversation_id));
drop policy if exists conversation_participants_insert on public.conversation_participants;
create policy conversation_participants_insert on public.conversation_participants for insert to authenticated
  with check (
    public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'teacher', 'parent']::text[])
  );

drop policy if exists messages_read on public.messages;
create policy messages_read on public.messages for select to authenticated
  using (public.is_conversation_participant(institution_id, conversation_id));
drop policy if exists messages_insert on public.messages;
create policy messages_insert on public.messages for insert to authenticated
  with check (
    sender_user_id = (select auth.uid())
    and public.is_conversation_participant(institution_id, conversation_id)
  );
drop policy if exists messages_update on public.messages;
create policy messages_update on public.messages for update to authenticated
  using (
    sender_user_id = (select auth.uid())
    or public.has_institution_role(institution_id, array['admin', 'teacher']::text[])
  )
  with check (
    sender_user_id = (select auth.uid())
    or public.has_institution_role(institution_id, array['admin', 'teacher']::text[])
  );

drop policy if exists message_edits_read on public.message_edits;
create policy message_edits_read on public.message_edits for select to authenticated
  using (
    exists (
      select 1 from public.messages m
      where m.id = message_id and public.is_conversation_participant(institution_id, m.conversation_id)
    )
  );
drop policy if exists message_edits_insert on public.message_edits;
create policy message_edits_insert on public.message_edits for insert to authenticated
  with check (edited_by = (select auth.uid()));

drop policy if exists message_reads_rw on public.message_reads;
create policy message_reads_rw on public.message_reads for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ============================================================================
-- 10. IMMUTABLE AUDIT LOGS RLS (Admin/Super Admin read only; no update/delete)
-- ============================================================================

drop policy if exists audit_logs_admin_read on public.audit_logs;
create policy audit_logs_admin_read on public.audit_logs for select to authenticated
  using (public.has_institution_role(institution_id, array['super_admin', 'admin']::text[]));

drop policy if exists audit_logs_member_insert on public.audit_logs;
create policy audit_logs_member_insert on public.audit_logs for insert to authenticated
  with check (
    (actor_user_id is null or actor_user_id = (select auth.uid()))
    and public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'accountant', 'hr_manager', 'admission_officer', 'staff', 'librarian', 'teacher', 'receptionist', 'parent', 'student']::text[])
  );

-- ============================================================================
-- 11. PRIVATE SUPABASE STORAGE BUCKET & RLS (if storage schema exists)
-- ============================================================================

do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public, file_size_limit)
    values ('yetaos-private', 'yetaos-private', false, 104857600)
    on conflict (id) do update set public = false;
  end if;
end $$;

-- ============================================================================
-- 12. PERFORMANCE INDEXES FOR INSTITUTIONAL SCALE (600-1000+ STUDENTS)
-- ============================================================================

create index if not exists idx_memberships_user_active on public.institution_memberships(user_id, active);
create index if not exists idx_students_inst_class_sec on public.students(institution_id, class_id, section_id) where archived_at is null;
create index if not exists idx_students_inst_program on public.students(institution_id, program) where active = true;
create index if not exists idx_staff_inst_type_status on public.institution_staff(institution_id, employee_type, employment_status);
create index if not exists idx_attendance_inst_date on public.attendance_records(institution_id, attendance_date);
create index if not exists idx_attendance_inst_student on public.attendance_records(institution_id, student_id, attendance_date);
create index if not exists idx_fee_invoices_inst_student on public.fee_invoices(institution_id, student_id, status);
create index if not exists idx_fee_invoice_payments_inst_date on public.fee_invoice_payments(institution_id, recorded_at desc);
create index if not exists idx_expenses_inst_date on public.expenses(institution_id, expense_date desc);
create index if not exists idx_exam_marks_inst_exam on public.examination_marks(institution_id, examination_id);
create index if not exists idx_exam_marks_inst_student on public.examination_marks(institution_id, student_id);
create index if not exists idx_timetable_inst_date on public.timetable_events(institution_id, event_date);
create index if not exists idx_library_issues_open on public.library_issues(institution_id, copy_id) where returned_at is null;
create index if not exists idx_assignments_inst_status on public.assignments(institution_id, status, due_at);
create index if not exists idx_submissions_assignment_latest on public.assignment_submissions(institution_id, assignment_id, student_id) where is_latest = true;
create index if not exists idx_messages_conv_created on public.messages(conversation_id, created_at desc) where deleted_at is null;
create index if not exists idx_notifications_recipient_unread on public.notifications(recipient_user_id, created_at desc) where read_at is null;
create index if not exists idx_audit_logs_inst_created on public.audit_logs(institution_id, created_at desc);

commit;
