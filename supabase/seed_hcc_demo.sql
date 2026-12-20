-- ScopeOS / Hetauda City College (HCC) Demo Seed Data (PostgreSQL / Supabase)
-- Safe & idempotent: run AFTER applying all migrations (202612070001 through 202612130001)
-- AND AFTER creating the 8 demo auth users listed in DEMO_ACCOUNTS.md.
-- All monetary columns are in PAISA (NPR 1.00 = 100 paisa).

begin;

do $$
declare
  v_inst uuid;
  v_ay uuid;
  v_prog_csit uuid;
  v_prog_bbs uuid;
  v_cls_csit uuid;
  v_cls_bbs uuid;
  v_sec_a uuid;
  v_sec_b uuid;
  v_sub_db uuid;
  v_sub_acc uuid;

  -- Demo user IDs (populated if auth users exist in auth.users by email)
  v_u_super uuid;
  v_u_principal uuid;
  v_u_admin uuid;
  v_u_acct uuid;
  v_u_teacher uuid;
  v_u_student uuid;
  v_u_parent uuid;
  v_u_librarian uuid;
  v_actor uuid;

  v_staff_teacher uuid;
  v_stu_1 uuid;
  v_stu_2 uuid;
  v_stu_3 uuid;
  v_guardian_1 uuid;
  v_bank_nmb uuid;
  v_cash_acc uuid;
  v_inv_20k uuid;
  v_pay_2 uuid;
  v_exam_mid uuid;
  v_exam_unpub uuid;
  v_book_1 uuid;
  v_copy_1 uuid;
  v_rubric_1 uuid;
  v_assign_1 uuid;
  v_grp_1 uuid;
  v_conv_grp uuid;
  v_conv_tp uuid;
begin
  select id into v_inst from public.institutions where slug = 'hetauda-city-college' limit 1;
  if v_inst is null then
    insert into public.institutions (name, slug, active)
    values ('Hetauda City College', 'hetauda-city-college', true)
    returning id into v_inst;
  end if;

  -- Lookup auth users created from DEMO_ACCOUNTS.md
  select id into v_u_super from auth.users where email = 'superadmin@hcc.edu.np' limit 1;
  select id into v_u_principal from auth.users where email = 'principal@hcc.edu.np' limit 1;
  select id into v_u_admin from auth.users where email = 'admin@hcc.edu.np' limit 1;
  select id into v_u_acct from auth.users where email = 'accounts@hcc.edu.np' limit 1;
  select id into v_u_teacher from auth.users where email = 'teacher@hcc.edu.np' limit 1;
  select id into v_u_student from auth.users where email = 'student@hcc.edu.np' limit 1;
  select id into v_u_parent from auth.users where email = 'parent@hcc.edu.np' limit 1;
  select id into v_u_librarian from auth.users where email = 'librarian@hcc.edu.np' limit 1;

  v_actor := coalesce(v_u_teacher, v_u_admin, v_u_super, v_u_principal);

  -- Assign RBAC memberships & user profiles for any existing demo auth users
  if v_u_super is not null then
    insert into public.institution_memberships (institution_id, user_id, role, active)
    values (v_inst, v_u_super, 'super_admin', true)
    on conflict (institution_id, user_id) do update set role = 'super_admin', active = true;
    insert into public.user_profiles (user_id, institution_id, full_name, email, status)
    values (v_u_super, v_inst, 'Ramesh Prasad Dhakal (Super Admin)', 'superadmin@hcc.edu.np', 'active')
    on conflict (user_id) do update set institution_id = v_inst, full_name = excluded.full_name, status = 'active';
  end if;

  if v_u_principal is not null then
    insert into public.institution_memberships (institution_id, user_id, role, active)
    values (v_inst, v_u_principal, 'principal', true)
    on conflict (institution_id, user_id) do update set role = 'principal', active = true;
    insert into public.user_profiles (user_id, institution_id, full_name, email, status)
    values (v_u_principal, v_inst, 'Dr. Keshav Raj Gautam (Principal)', 'principal@hcc.edu.np', 'active')
    on conflict (user_id) do update set institution_id = v_inst, full_name = excluded.full_name, status = 'active';
  end if;

  if v_u_admin is not null then
    insert into public.institution_memberships (institution_id, user_id, role, active)
    values (v_inst, v_u_admin, 'admin', true)
    on conflict (institution_id, user_id) do update set role = 'admin', active = true;
    insert into public.user_profiles (user_id, institution_id, full_name, email, status)
    values (v_u_admin, v_inst, 'Sita Kumari Thapa (College Admin)', 'admin@hcc.edu.np', 'active')
    on conflict (user_id) do update set institution_id = v_inst, full_name = excluded.full_name, status = 'active';
  end if;

  if v_u_acct is not null then
    insert into public.institution_memberships (institution_id, user_id, role, active)
    values (v_inst, v_u_acct, 'accountant', true)
    on conflict (institution_id, user_id) do update set role = 'accountant', active = true;
    insert into public.user_profiles (user_id, institution_id, full_name, email, status)
    values (v_u_acct, v_inst, 'Bikash Subedi (Accounts Officer)', 'accounts@hcc.edu.np', 'active')
    on conflict (user_id) do update set institution_id = v_inst, full_name = excluded.full_name, status = 'active';
  end if;

  if v_u_teacher is not null then
    insert into public.institution_memberships (institution_id, user_id, role, active)
    values (v_inst, v_u_teacher, 'teacher', true)
    on conflict (institution_id, user_id) do update set role = 'teacher', active = true;
    insert into public.user_profiles (user_id, institution_id, full_name, email, status)
    values (v_u_teacher, v_inst, 'Prakash Adhikari (Senior Lecturer)', 'teacher@hcc.edu.np', 'active')
    on conflict (user_id) do update set institution_id = v_inst, full_name = excluded.full_name, status = 'active';
  end if;

  if v_u_student is not null then
    insert into public.institution_memberships (institution_id, user_id, role, active)
    values (v_inst, v_u_student, 'student', true)
    on conflict (institution_id, user_id) do update set role = 'student', active = true;
    insert into public.user_profiles (user_id, institution_id, full_name, email, status)
    values (v_u_student, v_inst, 'Aarav Karki (BSc CSIT Student)', 'student@hcc.edu.np', 'active')
    on conflict (user_id) do update set institution_id = v_inst, full_name = excluded.full_name, status = 'active';
  end if;

  if v_u_parent is not null then
    insert into public.institution_memberships (institution_id, user_id, role, active)
    values (v_inst, v_u_parent, 'parent', true)
    on conflict (institution_id, user_id) do update set role = 'parent', active = true;
    insert into public.user_profiles (user_id, institution_id, full_name, email, status)
    values (v_u_parent, v_inst, 'Hari Bahadur Karki (Parent/Guardian)', 'parent@hcc.edu.np', 'active')
    on conflict (user_id) do update set institution_id = v_inst, full_name = excluded.full_name, status = 'active';
  end if;

  if v_u_librarian is not null then
    insert into public.institution_memberships (institution_id, user_id, role, active)
    values (v_inst, v_u_librarian, 'librarian', true)
    on conflict (institution_id, user_id) do update set role = 'librarian', active = true;
    insert into public.user_profiles (user_id, institution_id, full_name, email, status)
    values (v_u_librarian, v_inst, 'Sunita Lama (Head Librarian)', 'librarian@hcc.edu.np', 'active')
    on conflict (user_id) do update set institution_id = v_inst, full_name = excluded.full_name, status = 'active';
  end if;

  -- 1. Academic Year, Programs, Classes, Sections, Subjects
  select id into v_ay from public.academic_years where institution_id = v_inst and is_current = true and archived_at is null limit 1;
  if v_ay is null then
    insert into public.academic_years (institution_id, name, starts_on, ends_on, is_current)
    values (v_inst, '2083 BS (2026-2027)', '2026-04-14', '2027-04-13', true)
    returning id into v_ay;
  end if;

  select id into v_prog_csit from public.programs where institution_id = v_inst and code = 'BSC-CSIT' limit 1;
  if v_prog_csit is null then
    insert into public.programs (institution_id, code, name, award, duration_semesters)
    values (v_inst, 'BSC-CSIT', 'BSc CSIT', 'Bachelor of Science in CSIT', 8)
    returning id into v_prog_csit;
  end if;

  select id into v_prog_bbs from public.programs where institution_id = v_inst and code = 'BBS' limit 1;
  if v_prog_bbs is null then
    insert into public.programs (institution_id, code, name, award, duration_semesters)
    values (v_inst, 'BBS', 'BBS', 'Bachelor of Business Studies', 8)
    returning id into v_prog_bbs;
  end if;

  select id into v_cls_csit from public.classes where institution_id = v_inst and program_id = v_prog_csit and academic_year_id = v_ay and name = 'BSc CSIT Semester I' limit 1;
  if v_cls_csit is null then
    insert into public.classes (institution_id, program_id, academic_year_id, name)
    values (v_inst, v_prog_csit, v_ay, 'BSc CSIT Semester I')
    returning id into v_cls_csit;
  end if;

  select id into v_cls_bbs from public.classes where institution_id = v_inst and program_id = v_prog_bbs and academic_year_id = v_ay and name = 'BBS First Year' limit 1;
  if v_cls_bbs is null then
    insert into public.classes (institution_id, program_id, academic_year_id, name)
    values (v_inst, v_prog_bbs, v_ay, 'BBS First Year')
    returning id into v_cls_bbs;
  end if;

  select id into v_sec_a from public.sections where institution_id = v_inst and class_id = v_cls_csit and code = 'A' limit 1;
  if v_sec_a is null then
    insert into public.sections (institution_id, class_id, code, capacity)
    values (v_inst, v_cls_csit, 'A', 48)
    returning id into v_sec_a;
  end if;

  select id into v_sec_b from public.sections where institution_id = v_inst and class_id = v_cls_bbs and code = 'MORN' limit 1;
  if v_sec_b is null then
    insert into public.sections (institution_id, class_id, code, capacity)
    values (v_inst, v_cls_bbs, 'MORN', 60)
    returning id into v_sec_b;
  end if;

  select id into v_sub_db from public.subjects where institution_id = v_inst and program_id = v_prog_csit and code = 'CSC-109' limit 1;
  if v_sub_db is null then
    insert into public.subjects (institution_id, program_id, code, name, credit_hours)
    values (v_inst, v_prog_csit, 'CSC-109', 'Database Management System', 3.0)
    returning id into v_sub_db;
  end if;

  select id into v_sub_acc from public.subjects where institution_id = v_inst and program_id = v_prog_bbs and code = 'MGT-211' limit 1;
  if v_sub_acc is null then
    insert into public.subjects (institution_id, program_id, code, name, credit_hours)
    values (v_inst, v_prog_bbs, 'MGT-211', 'Financial Accounting & Analysis', 3.0)
    returning id into v_sub_acc;
  end if;

  -- 2. Staff & Teacher Assignment
  select id into v_staff_teacher from public.institution_staff where institution_id = v_inst and employee_number = 'HCC-TCH-001' limit 1;
  if v_staff_teacher is null then
    insert into public.institution_staff (institution_id, user_id, employee_number, full_name, employee_type, department, job_title, email, phone, employment_status)
    values (v_inst, v_u_teacher, 'HCC-TCH-001', 'Prakash Adhikari', 'teacher', 'Computer Science', 'Senior Lecturer', 'teacher@hcc.edu.np', '+977-9855011223', 'active')
    returning id into v_staff_teacher;
  elsif v_u_teacher is not null then
    update public.institution_staff set user_id = v_u_teacher where id = v_staff_teacher and user_id is null;
  end if;

  insert into public.institution_staff (institution_id, user_id, employee_number, full_name, employee_type, department, job_title, email, phone, employment_status)
  values (v_inst, v_u_acct, 'HCC-ACC-001', 'Bikash Subedi', 'staff', 'Accounts & Finance', 'Senior Accounts Officer', 'accounts@hcc.edu.np', '+977-9855022334', 'active')
  on conflict (institution_id, employee_number) do update set user_id = coalesce(excluded.user_id, public.institution_staff.user_id);

  insert into public.teacher_class_assignments (institution_id, teacher_id, class_id, academic_year_id, section_id)
  values (v_inst, v_staff_teacher, v_cls_csit, v_ay, v_sec_a)
  on conflict do nothing;

  insert into public.teacher_subject_assignments (institution_id, teacher_id, subject_id, class_id, academic_year_id, section_id)
  values (v_inst, v_staff_teacher, v_sub_db, v_cls_csit, v_ay, v_sec_a)
  on conflict do nothing;

  -- 3. Demo Students & Verified Guardian Linking
  select id into v_stu_1 from public.students where institution_id = v_inst and admission_number = 'HCC-2083-001' limit 1;
  if v_stu_1 is null then
    insert into public.students (institution_id, user_id, admission_number, full_name, program, program_id, academic_year_id, class_id, section_id, roll_number, email, phone, active, status)
    values (v_inst, v_u_student, 'HCC-2083-001', 'Aarav Karki', 'BSc CSIT', v_prog_csit, v_ay, v_cls_csit, v_sec_a, 'CSIT-01', 'student@hcc.edu.np', '+977-9845099001', true, 'active')
    returning id into v_stu_1;
  elsif v_u_student is not null then
    update public.students set user_id = v_u_student where id = v_stu_1 and user_id is null;
  end if;

  select id into v_stu_2 from public.students where institution_id = v_inst and admission_number = 'HCC-2083-002' limit 1;
  if v_stu_2 is null then
    insert into public.students (institution_id, admission_number, full_name, program, program_id, academic_year_id, class_id, section_id, roll_number, email, phone, active, status)
    values (v_inst, 'HCC-2083-002', 'Prakriti Shrestha', 'BSc CSIT', v_prog_csit, v_ay, v_cls_csit, v_sec_a, 'CSIT-02', 'prakriti.s@student.hcc.edu.np', '+977-9845099002', true, 'active')
    returning id into v_stu_2;
  end if;

  select id into v_stu_3 from public.students where institution_id = v_inst and admission_number = 'HCC-2083-003' limit 1;
  if v_stu_3 is null then
    insert into public.students (institution_id, admission_number, full_name, program, program_id, academic_year_id, class_id, section_id, roll_number, email, phone, active, status)
    values (v_inst, 'HCC-2083-003', 'Dipendra Magar', 'BBS', v_prog_bbs, v_ay, v_cls_bbs, v_sec_b, 'BBS-14', 'dipendra.m@student.hcc.edu.np', '+977-9845099003', true, 'active')
    returning id into v_stu_3;
  end if;

  select id into v_guardian_1 from public.guardians where institution_id = v_inst and email = 'parent@hcc.edu.np' limit 1;
  if v_guardian_1 is null then
    insert into public.guardians (institution_id, user_id, full_name, phone, email, relationship, verified_at)
    values (v_inst, v_u_parent, 'Hari Bahadur Karki', '+977-9845011001', 'parent@hcc.edu.np', 'Father', now())
    returning id into v_guardian_1;
  elsif v_u_parent is not null then
    update public.guardians set user_id = v_u_parent, verified_at = coalesce(verified_at, now()) where id = v_guardian_1;
  end if;

  insert into public.student_guardians (institution_id, student_id, guardian_id, relationship, is_primary, verified_at)
  values (v_inst, v_stu_1, v_guardian_1, 'Father', true, now())
  on conflict (institution_id, student_id, guardian_id) do update set verified_at = coalesce(public.student_guardians.verified_at, now());

  -- 4. Bank & Cash Accounts + NPR 20,000 Fee Invoice Reconciliation Sample
  select id into v_cash_acc from public.bank_cash_accounts where institution_id = v_inst and kind = 'cash' limit 1;
  if v_cash_acc is null then
    insert into public.bank_cash_accounts (institution_id, account_name, kind, account_number, current_balance_paisa)
    values (v_inst, 'HCC Main Cash Counter', 'cash', 'CASH-001', 1500000)
    returning id into v_cash_acc;
  end if;

  select id into v_bank_nmb from public.bank_cash_accounts where institution_id = v_inst and kind = 'bank' limit 1;
  if v_bank_nmb is null then
    insert into public.bank_cash_accounts (institution_id, account_name, bank_name, kind, account_number, current_balance_paisa)
    values (v_inst, 'NMB Bank — Hetauda Branch', 'NMB Bank Ltd.', 'bank', '0190123456789012', 12000000)
    returning id into v_bank_nmb;
  end if;

  select id into v_inv_20k from public.fee_invoices where institution_id = v_inst and invoice_number = 'INV-2083-0001' limit 1;
  if v_inv_20k is null then
    insert into public.fee_invoices (institution_id, invoice_number, student_id, due_date, subtotal_paisa, total_paisa, paid_paisa, status, notes)
    values (v_inst, 'INV-2083-0001', v_stu_1, current_date + 30, 2000000, 2000000, 1300000, 'partially_paid', 'BSc CSIT Semester I Tuition & Practical Fee')
    returning id into v_inv_20k;

    insert into public.fee_invoice_items (institution_id, invoice_id, description, category, amount_paisa)
    values
      (v_inst, v_inv_20k, 'Semester I Tuition Fee', 'tuition', 1500000),
      (v_inst, v_inv_20k, 'Computer Lab & Practical Fee', 'practical', 500000);

    insert into public.fee_invoice_payments (institution_id, invoice_id, student_id, receipt_number, amount_paisa, method, bank_account_id, reference, request_id, status, notes)
    values
      (v_inst, v_inv_20k, v_stu_1, 'RCP-2083-DEMO01', 800000, 'cash', v_cash_acc, 'CASH-01', gen_random_uuid(), 'completed', 'First installment NPR 8,000'),
      (v_inst, v_inv_20k, v_stu_1, 'RCP-2083-DEMO02', 700000, 'bank_transfer', v_bank_nmb, 'NMB-7721', gen_random_uuid(), 'reversed', 'Second installment NPR 7,000 (reversed sample)'),
      (v_inst, v_inv_20k, v_stu_1, 'RCP-2083-DEMO03', 500000, 'qr', v_bank_nmb, 'FONEPAY-998', gen_random_uuid(), 'completed', 'Third installment NPR 5,000');

    select id into v_pay_2 from public.fee_invoice_payments where institution_id = v_inst and receipt_number = 'RCP-2083-DEMO02' limit 1;
    insert into public.fee_invoice_payments (institution_id, invoice_id, student_id, receipt_number, amount_paisa, method, bank_account_id, reference, request_id, status, reversal_of_id, reversal_reason, notes)
    values (v_inst, v_inv_20k, v_stu_1, 'REV-RCP-2083-DEMO02', -700000, 'reversal', v_bank_nmb, 'RCP-2083-DEMO02', gen_random_uuid(), 'completed', v_pay_2, 'Cheque clearing returned unpaid', 'Controlled reversal leaving NPR 7,000 outstanding');
  end if;

  insert into public.fee_invoices (institution_id, invoice_number, student_id, due_date, subtotal_paisa, total_paisa, paid_paisa, status, notes)
  values (v_inst, 'INV-2083-0002', v_stu_2, current_date + 15, 2000000, 2000000, 800000, 'partially_paid', 'BSc CSIT Semester I Fee')
  on conflict (institution_id, invoice_number) do nothing;

  -- 5. Attendance & Examinations (one published, one unpublished to verify student/parent gating)
  insert into public.attendance_records (institution_id, student_id, class_id, section_id, subject_id, attendance_date, status, remarks)
  values
    (v_inst, v_stu_1, v_cls_csit, v_sec_a, v_sub_db, current_date, 'present', 'On time'),
    (v_inst, v_stu_2, v_cls_csit, v_sec_a, v_sub_db, current_date, 'absent', 'Parent alert test')
  on conflict (institution_id, student_id, attendance_date) do nothing;

  select id into v_exam_mid from public.examinations where institution_id = v_inst and title = 'First Terminal Examination 2083' limit 1;
  if v_exam_mid is null then
    insert into public.examinations (institution_id, title, program, subject, subject_id, class_id, exam_date, maximum_marks, pass_marks, published_at)
    values (v_inst, 'First Terminal Examination 2083', 'BSc CSIT', 'Database Management System', v_sub_db, v_cls_csit, current_date - 7, 100, 40, now())
    returning id into v_exam_mid;

    insert into public.examination_marks (institution_id, examination_id, student_id, marks, theory_marks, practical_marks, internal_marks)
    values
      (v_inst, v_exam_mid, v_stu_1, 86, 54, 22, 10),
      (v_inst, v_exam_mid, v_stu_2, 78, 48, 20, 10);
  end if;

  select id into v_exam_unpub from public.examinations where institution_id = v_inst and title = 'Practical Viva Assessment (Draft)' limit 1;
  if v_exam_unpub is null then
    insert into public.examinations (institution_id, title, program, subject, subject_id, class_id, exam_date, maximum_marks, pass_marks, published_at)
    values (v_inst, 'Practical Viva Assessment (Draft)', 'BSc CSIT', 'Database Management System', v_sub_db, v_cls_csit, current_date + 10, 50, 20, null)
    returning id into v_exam_unpub;
  end if;

  -- 6. Assignments & Practical Rubric (created when at least one staff/admin auth user exists)
  if v_actor is not null then
    select id into v_rubric_1 from public.evaluation_rubrics where institution_id = v_inst and title = 'Practical Lab & Viva Rubric' limit 1;
    if v_rubric_1 is null then
      insert into public.evaluation_rubrics (institution_id, title, description, created_by)
      values (v_inst, 'Practical Lab & Viva Rubric', 'Standard HCC grading rubric for lab projects and recorded practical presentations.', v_actor)
      returning id into v_rubric_1;

      insert into public.rubric_criteria (institution_id, rubric_id, criterion_name, max_score, weight_order) values
        (v_inst, v_rubric_1, 'Conceptual Understanding', 25, 1),
        (v_inst, v_rubric_1, 'Practical Execution', 35, 2),
        (v_inst, v_rubric_1, 'Accuracy & Testing', 20, 3),
        (v_inst, v_rubric_1, 'Presentation & Video Demo', 20, 4);
    end if;

    select id into v_assign_1 from public.assignments where institution_id = v_inst and title = 'Relational Schema & Transaction Audit Project' limit 1;
    if v_assign_1 is null then
      insert into public.assignments (institution_id, title, assessment_type, instructions, class_id, section_id, subject_id, rubric_id, max_marks, due_at, allowed_formats, status, created_by)
      values (v_inst, 'Relational Schema & Transaction Audit Project', 'practical_exam', 'Submit an ER diagram PDF and a short recorded walkthrough of your PostgreSQL indexing & RLS verification.', v_cls_csit, v_sec_a, v_sub_db, v_rubric_1, 100, now() + interval '7 days', array['pdf','document','video'], 'published', v_actor)
      returning id into v_assign_1;
    end if;
  end if;

  -- 7. Teacher-Managed Study Group & Conversation
  select id into v_grp_1 from public.study_groups where institution_id = v_inst and name = 'BSc CSIT Sem I — DBMS Lab' limit 1;
  if v_grp_1 is null and v_u_teacher is not null then
    insert into public.study_groups (institution_id, name, description, class_id, section_id, subject_id, created_by, allow_student_posts, allow_attachments)
    values (v_inst, 'BSc CSIT Sem I — DBMS Lab', 'Official teacher-moderated group for DBMS coursework, lab guidelines, and announcements.', v_cls_csit, v_sec_a, v_sub_db, v_u_teacher, true, true)
    returning id into v_grp_1;

    insert into public.group_memberships (institution_id, group_id, user_id, member_role, status, approved_by, approved_at)
    values (v_inst, v_grp_1, v_u_teacher, 'owner', 'approved', v_u_teacher, now())
    on conflict do nothing;

    if v_u_student is not null then
      insert into public.group_memberships (institution_id, group_id, student_id, user_id, member_role, status, approved_by, approved_at)
      values (v_inst, v_grp_1, v_stu_1, v_u_student, 'student', 'approved', v_u_teacher, now())
      on conflict do nothing;
    end if;

    insert into public.conversations (institution_id, conversation_type, group_id, title, created_by)
    values (v_inst, 'group', v_grp_1, 'BSc CSIT Sem I — DBMS Lab', v_u_teacher)
    returning id into v_conv_grp;

    insert into public.conversation_participants (institution_id, conversation_id, user_id, participant_role)
    values (v_inst, v_conv_grp, v_u_teacher, 'teacher')
    on conflict do nothing;

    if v_u_student is not null then
      insert into public.conversation_participants (institution_id, conversation_id, user_id, participant_role)
      values (v_inst, v_conv_grp, v_u_student, 'student')
      on conflict do nothing;
    end if;

    insert into public.messages (institution_id, conversation_id, sender_user_id, body, is_announcement)
    values (v_inst, v_conv_grp, v_u_teacher, 'Welcome to DBMS Lab! Please review the rubric before submitting your PostgreSQL schema assignment.', true);
  end if;

  if v_u_teacher is not null and v_u_parent is not null then
    select id into v_conv_tp from public.conversations where institution_id = v_inst and conversation_type = 'teacher_parent' and student_id = v_stu_1 limit 1;
    if v_conv_tp is null then
      insert into public.conversations (institution_id, conversation_type, student_id, title, created_by)
      values (v_inst, 'teacher_parent', v_stu_1, 'Aarav Karki — Parent/Teacher Channel', v_u_teacher)
      returning id into v_conv_tp;

      insert into public.conversation_participants (institution_id, conversation_id, user_id, participant_role)
      values
        (v_inst, v_conv_tp, v_u_teacher, 'teacher'),
        (v_inst, v_conv_tp, v_u_parent, 'parent')
      on conflict do nothing;

      insert into public.messages (institution_id, conversation_id, sender_user_id, body)
      values (v_inst, v_conv_tp, v_u_teacher, 'Namaste Hari ji, Aarav performed well in First Terminal DBMS (86/100).');
    end if;
  end if;

  -- 8. Library Catalog & Active Copy
  select id into v_book_1 from public.library_books where institution_id = v_inst and isbn = '978-0133970777' limit 1;
  if v_book_1 is null then
    insert into public.library_books (institution_id, title, author, publisher, isbn, category)
    values (v_inst, 'Fundamentals of Database Systems', 'Ramez Elmasri & Shamkant Navathe', 'Pearson', '978-0133970777', 'Computer Science')
    returning id into v_book_1;

    insert into public.library_book_copies (institution_id, book_id, copy_number)
    values (v_inst, v_book_1, 'HCC-LIB-0001')
    returning id into v_copy_1;

    insert into public.library_book_copies (institution_id, book_id, copy_number)
    values
      (v_inst, v_book_1, 'HCC-LIB-0002'),
      (v_inst, v_book_1, 'HCC-LIB-0003');

    insert into public.library_issues (institution_id, copy_id, student_id, due_on)
    values (v_inst, v_copy_1, v_stu_1, current_date + 14);
  end if;

  -- 9. Institutional Notice
  if not exists (
    select 1 from public.notices
    where institution_id = v_inst and title = 'First Terminal Examination Results Published & Fee Clearance Reminder'
  ) then
    insert into public.notices (institution_id, title, body, category, target_audience, status, publish_at)
    values (
      v_inst,
      'First Terminal Examination Results Published & Fee Clearance Reminder',
      'Results for BSc CSIT First Terminal Examination are now visible in Student & Parent portals. Students with remaining balances may settle fees at the Accounts counter.',
      'academic',
      'all',
      'published',
      now() - interval '1 hour'
    );
  end if;

end $$;

commit;
