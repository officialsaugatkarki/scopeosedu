-- Migration 8: Production Audit Security, RLS Tightening, Expense Reversal, Payroll GL Reconciliation & Scale Indexes
-- Safe, idempotent, non-destructive migration addressing findings from independent security & financial audit.

begin;

-- ============================================================================
-- 1. TIGHTEN TEACHER-STUDENT SCOPING (do NOT expose unassigned students to all teachers)
-- ============================================================================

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
      and stu.class_id is not null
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
      )
  );
$$;

-- ============================================================================
-- 2. TIGHTEN ASSIGNMENTS, SUBMISSIONS, EVALUATIONS, FILES, MESSAGING & AUDIT RLS
-- ============================================================================

-- Submission immutability for students: students submit new versions; teachers/academic admins update status
drop policy if exists submissions_update on public.assignment_submissions;
create policy submissions_update on public.assignment_submissions
  for update to authenticated
  using (
    public.has_institution_role(institution_id, array['admin', 'academic_coordinator']::text[])
    or (
      public.has_institution_role(institution_id, array['teacher']::text[])
      and public.is_teacher_for_student(institution_id, student_id)
    )
  )
  with check (
    public.has_institution_role(institution_id, array['admin', 'academic_coordinator']::text[])
    or (
      public.has_institution_role(institution_id, array['teacher']::text[])
      and public.is_teacher_for_student(institution_id, student_id)
    )
  );

-- Scope teacher read/write on submission evaluations to their assigned students
drop policy if exists evaluations_read on public.submission_evaluations;
create policy evaluations_read on public.submission_evaluations
  for select to authenticated
  using (
    public.has_institution_role(institution_id, array['admin', 'academic_coordinator']::text[])
    or (
      public.has_institution_role(institution_id, array['teacher']::text[])
      and public.is_teacher_for_student(institution_id, student_id)
    )
    or (
      published_at is not null
      and (public.is_student_self(institution_id, student_id) or public.is_verified_parent_of(institution_id, student_id))
    )
  );

drop policy if exists evaluations_write on public.submission_evaluations;
create policy evaluations_write on public.submission_evaluations
  for all to authenticated
  using (
    public.has_institution_role(institution_id, array['admin', 'academic_coordinator']::text[])
    or (
      public.has_institution_role(institution_id, array['teacher']::text[])
      and public.is_teacher_for_student(institution_id, student_id)
    )
  )
  with check (
    public.has_institution_role(institution_id, array['admin', 'academic_coordinator']::text[])
    or (
      public.has_institution_role(institution_id, array['teacher']::text[])
      and public.is_teacher_for_student(institution_id, student_id)
    )
  );

-- Scope file_attachments read on student submissions & videos strictly to the student, verified parent, or assigned teacher
drop policy if exists file_attachments_read on public.file_attachments;
create policy file_attachments_read on public.file_attachments
  for select to authenticated
  using (
    deleted_at is null
    and (
      owner_user_id = (select auth.uid())
      or public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'staff']::text[])
      or (entity_type in ('assignment_ref', 'notice', 'institution_logo') and public.has_institution_role(institution_id, array['teacher', 'student', 'parent', 'accountant', 'librarian']::text[]))
      or (
        entity_type in ('submission', 'submission_video')
        and (
          (
            public.has_institution_role(institution_id, array['teacher']::text[])
            and (
              (entity_id is not null and exists (
                select 1 from public.assignment_submissions sub
                where sub.id = file_attachments.entity_id
                  and sub.institution_id = file_attachments.institution_id
                  and public.is_teacher_for_student(file_attachments.institution_id, sub.student_id)
              ))
              or exists (
                select 1 from public.students stu
                where stu.institution_id = file_attachments.institution_id
                  and stu.user_id = file_attachments.owner_user_id
                  and public.is_teacher_for_student(file_attachments.institution_id, stu.id)
              )
            )
          )
          or exists (
            select 1 from public.students stu
            where stu.institution_id = file_attachments.institution_id
              and stu.user_id = file_attachments.owner_user_id
              and public.is_verified_parent_of(file_attachments.institution_id, stu.id)
          )
        )
      )
      or (entity_type = 'expense_doc' and public.has_institution_role(institution_id, array['accountant']::text[]))
      or (entity_type = 'group_message' and entity_id is not null and public.is_conversation_participant(institution_id, entity_id))
    )
  );

-- Restrict conversation participant insertion so callers cannot inject themselves into arbitrary existing conversations
drop policy if exists conversation_participants_insert on public.conversation_participants;
create policy conversation_participants_insert on public.conversation_participants
  for insert to authenticated
  with check (
    public.has_institution_role(institution_id, array['admin', 'academic_coordinator']::text[])
    or (
      public.has_institution_role(institution_id, array['teacher', 'parent']::text[])
      and exists (
        select 1 from public.conversations c
        where c.id = conversation_id
          and c.institution_id = conversation_participants.institution_id
          and c.created_by = (select auth.uid())
      )
    )
  );

-- Require authenticated actor_user_id = auth.uid() for direct RLS inserts on audit_logs
drop policy if exists audit_logs_member_insert on public.audit_logs;
create policy audit_logs_member_insert on public.audit_logs
  for insert to authenticated
  with check (
    actor_user_id = (select auth.uid())
    and public.has_institution_role(institution_id, array['admin', 'academic_coordinator', 'accountant', 'hr_manager', 'admission_officer', 'staff', 'librarian', 'teacher', 'receptionist', 'parent', 'student']::text[])
  );

-- Private storage.objects RLS for bucket 'yetaos-private'
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'objects') then
    execute 'drop policy if exists yetaos_private_objects_select on storage.objects';
    execute $pol$
      create policy yetaos_private_objects_select on storage.objects
        for select to authenticated
        using (
          bucket_id = 'yetaos-private'
          and exists (
            select 1 from public.file_attachments fa
            where fa.bucket = 'yetaos-private'
              and fa.storage_key = name
              and fa.deleted_at is null
          )
        )
    $pol$;

    execute 'drop policy if exists yetaos_private_objects_insert on storage.objects';
    execute $pol$
      create policy yetaos_private_objects_insert on storage.objects
        for insert to authenticated
        with check (
          bucket_id = 'yetaos-private'
          and exists (
            select 1 from public.institution_memberships m
            where m.user_id = (select auth.uid())
              and m.active = true
              and name like m.institution_id::text || '/%'
          )
        )
    $pol$;

    execute 'drop policy if exists yetaos_private_objects_delete on storage.objects';
    execute $pol$
      create policy yetaos_private_objects_delete on storage.objects
        for delete to authenticated
        using (
          bucket_id = 'yetaos-private'
          and exists (
            select 1 from public.file_attachments fa
            where fa.bucket = 'yetaos-private'
              and fa.storage_key = name
              and (
                fa.owner_user_id = (select auth.uid())
                or public.has_institution_role(fa.institution_id, array['admin']::text[])
              )
          )
        )
    $pol$;
  end if;
end $$;

-- ============================================================================
-- 3. IMMUTABLE FINANCIAL REVERSAL FOR EXPENSES + PAYROLL GL POSTING
-- ============================================================================

create or replace function public.reverse_institutional_expense(
  p_institution uuid,
  p_expense_id uuid,
  p_reason text
) returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_orig record;
  v_rev_voucher uuid;
begin
  if auth.uid() is null or not public.has_institution_role(p_institution, array['admin', 'accountant']::text[]) then
    raise exception using errcode = '42501', message = 'Accounts administrator access required';
  end if;
  if nullif(btrim(p_reason), '') is null then
    raise exception using errcode = '22023', message = 'Reversal reason is required';
  end if;

  select * into v_orig
  from public.expenses
  where id = p_expense_id and institution_id = p_institution and status = 'posted'
  for update;

  if v_orig is null then
    raise exception using errcode = 'P0002', message = 'Posted expense not found or already reversed';
  end if;

  if v_orig.voucher_id is not null then
    v_rev_voucher := public.reverse_accounting_voucher(p_institution, v_orig.voucher_id, 'Expense reversal: ' || btrim(p_reason));
  end if;

  update public.expenses
  set status = 'reversed',
      reversal_reason = btrim(p_reason)
  where id = v_orig.id;

  if v_orig.bank_account_id is not null then
    update public.bank_cash_accounts
    set current_balance_paisa = current_balance_paisa + v_orig.amount_paisa
    where id = v_orig.bank_account_id and institution_id = p_institution;

    insert into public.bank_transactions (institution_id, bank_account_id, txn_date, txn_type, amount_paisa, reference, description)
    values (p_institution, v_orig.bank_account_id, current_date, 'deposit', v_orig.amount_paisa, 'REV-' || v_orig.expense_number, 'Reversal of expense ' || v_orig.expense_number);
  end if;

  return coalesce(v_rev_voucher, v_orig.id);
end;
$$;

revoke all on function public.reverse_institutional_expense(uuid, uuid, text) from public, anon;
grant execute on function public.reverse_institutional_expense(uuid, uuid, text) to authenticated;

-- Upgrade post_payroll_payment to post a balanced double-entry GL voucher when COA exists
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
  v_exp_acc uuid;
  v_cash_acc uuid;
  v_voucher_id uuid;
  v_vno text;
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

  -- Post balanced GL voucher when COA exists
  select id into v_exp_acc from public.chart_of_accounts where institution_id = p_institution and account_type = 'expense' and active order by code asc limit 1;
  select id into v_cash_acc from public.chart_of_accounts where institution_id = p_institution and code = case when p_method = 'cash' then '1001' else '1002' end and active limit 1;

  if v_exp_acc is not null and v_cash_acc is not null then
    v_vno := 'PV-' || to_char(now(), 'YYYYMM') || '-' || upper(substr(replace(v_pay_id::text, '-', ''), 1, 6));
    insert into public.accounting_vouchers (
      institution_id, voucher_number, voucher_type, voucher_date, reference, narration,
      status, total_debit_paisa, total_credit_paisa, created_by
    ) values (
      p_institution, v_vno, 'payment', current_date, coalesce(nullif(btrim(p_reference), ''), v_vno),
      'Payroll salary disbursement #' || v_vno, 'posted', p_amount, p_amount, auth.uid()
    ) returning id into v_voucher_id;

    insert into public.journal_lines (institution_id, voucher_id, account_id, debit_paisa, credit_paisa, description) values
      (p_institution, v_voucher_id, v_exp_acc, p_amount, 0, 'Payroll disbursement ' || v_vno),
      (p_institution, v_voucher_id, v_cash_acc, 0, p_amount, 'Bank/Cash settlement ' || v_vno);
  end if;

  return v_pay_id;
end;
$$;

-- ============================================================================
-- 4. ADDITIONAL FOREIGN KEY & HIGH-VOLUME QUERY INDEXES (1,000-2,000 USERS)
-- ============================================================================

create index if not exists idx_students_user_id on public.students(user_id) where user_id is not null;
create index if not exists idx_staff_user_id on public.institution_staff(user_id) where user_id is not null;
create index if not exists idx_guardians_user_id on public.guardians(user_id) where user_id is not null;
create index if not exists idx_student_guardians_stu on public.student_guardians(institution_id, student_id) where verified_at is not null;
create index if not exists idx_student_guardians_gua on public.student_guardians(institution_id, guardian_id) where verified_at is not null;
create index if not exists idx_fee_invoice_payments_inv on public.fee_invoice_payments(invoice_id);
create index if not exists idx_fee_invoice_payments_stu on public.fee_invoice_payments(institution_id, student_id);
create index if not exists idx_journal_lines_voucher on public.journal_lines(voucher_id);
create index if not exists idx_journal_lines_account on public.journal_lines(institution_id, account_id);
create index if not exists idx_library_issues_student on public.library_issues(institution_id, student_id) where returned_at is null;
create index if not exists idx_submissions_student_eval on public.assignment_submissions(institution_id, student_id, status);
create index if not exists idx_evaluations_student_pub on public.submission_evaluations(institution_id, student_id) where published_at is not null;
create index if not exists idx_file_attachments_entity on public.file_attachments(institution_id, entity_type, entity_id) where deleted_at is null;

commit;
