-- Migration 3: Accounts & Finance (immutable payments, receipts, reversals, expenses), Attendance corrections, Exams & Library v2

begin;

-- ============================================================================
-- 1. ACCOUNTS & FINANCIAL MANAGEMENT
-- ============================================================================

create table if not exists public.fee_categories (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  code text not null,
  name text not null,
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (institution_id, code),
  unique (institution_id, id)
);

create table if not exists public.expense_categories (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  code text not null,
  name text not null,
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (institution_id, code),
  unique (institution_id, id)
);

create table if not exists public.fee_invoice_payments (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  invoice_id uuid not null references public.fee_invoices(id) on delete restrict,
  student_id uuid not null references public.students(id) on delete restrict,
  receipt_number text not null,
  amount_paisa bigint not null check (amount_paisa <> 0),
  method text not null check (method in ('cash', 'bank_transfer', 'cheque', 'qr', 'online', 'digital', 'reversal')),
  bank_account_id uuid references public.bank_cash_accounts(id) on delete set null,
  reference text,
  request_id uuid not null,
  status text not null default 'completed' check (status in ('completed', 'reversed')),
  reversal_of_id uuid references public.fee_invoice_payments(id) on delete restrict,
  reversal_reason text,
  voucher_id uuid references public.accounting_vouchers(id) on delete set null,
  issued_by uuid references auth.users(id) on delete set null,
  notes text,
  recorded_at timestamptz not null default now(),
  unique (institution_id, receipt_number),
  unique (institution_id, request_id)
);

alter table public.student_fee_payments add column if not exists receipt_number text;
alter table public.student_fee_payments add column if not exists status text not null default 'completed';
alter table public.student_fee_payments add column if not exists reversal_of_id uuid;
alter table public.student_fee_payments add column if not exists reversal_reason text;
alter table public.student_fee_payments add column if not exists reference text;

create table if not exists public.fee_adjustments (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete restrict,
  invoice_id uuid references public.fee_invoices(id) on delete restrict,
  charge_id uuid references public.student_fee_charges(id) on delete restrict,
  adjustment_type text not null check (adjustment_type in ('fine', 'discount', 'scholarship', 'waiver', 'adjustment')),
  amount_paisa bigint not null check (amount_paisa <> 0),
  reason text not null,
  approved_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  expense_number text not null,
  category_id uuid references public.expense_categories(id) on delete restrict,
  category_name text not null,
  expense_date date not null default current_date,
  amount_paisa bigint not null check (amount_paisa > 0),
  payment_method text not null check (payment_method in ('cash', 'bank_transfer', 'cheque', 'digital')),
  bank_account_id uuid references public.bank_cash_accounts(id) on delete set null,
  vendor_name text,
  reference text,
  description text not null,
  supporting_file_id uuid,
  voucher_id uuid references public.accounting_vouchers(id) on delete set null,
  status text not null default 'posted' check (status in ('posted', 'reversed')),
  reversed_by_expense_id uuid references public.expenses(id) on delete restrict,
  reversal_reason text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (institution_id, expense_number)
);

-- Seed default fee & expense categories for existing institutions if empty
do $$
declare
  inst record;
begin
  for inst in select id from public.institutions loop
    if not exists (select 1 from public.fee_categories where institution_id = inst.id) then
      insert into public.fee_categories (institution_id, code, name, description) values
        (inst.id, 'ADMISSION', 'Admission Fee', 'One-time enrollment and registration fee'),
        (inst.id, 'TUITION', 'Tuition Fee', 'Monthly or semester academic tuition fee'),
        (inst.id, 'EXAM', 'Examination Fee', 'Term and board examination fee'),
        (inst.id, 'LIBRARY', 'Library Fee', 'Annual library access and circulation fee'),
        (inst.id, 'TRANSPORT', 'Transportation Fee', 'College bus route service fee'),
        (inst.id, 'PRACTICAL', 'Practical & Lab Fee', 'Laboratory and practical assessment fee'),
        (inst.id, 'MISC', 'Miscellaneous Fee', 'Identity cards, certificates, and sundry fees')
      on conflict (institution_id, code) do nothing;
    end if;

    if not exists (select 1 from public.expense_categories where institution_id = inst.id) then
      insert into public.expense_categories (institution_id, code, name, description) values
        (inst.id, 'UTILITIES', 'Utilities & Internet', 'Electricity, water, campus Wi-Fi and telecom'),
        (inst.id, 'MAINT', 'Campus Maintenance', 'Building repair, cleaning, and electrical work'),
        (inst.id, 'SUPPLIES', 'Academic & Lab Supplies', 'Stationery, lab consumables, and teaching aids'),
        (inst.id, 'EVENTS', 'Academic & Student Events', 'Seminars, workshops, and sports events'),
        (inst.id, 'TRANSPORT', 'Fleet Fuel & Repair', 'College bus fuel, servicing, and permits'),
        (inst.id, 'ADMIN', 'Administrative Expenses', 'Printing, hospitality, and office operations')
      on conflict (institution_id, code) do nothing;
    end if;
  end loop;
end $$;

-- Transactional Invoice Payment v2 (creates immutable payment + unique receipt + ledger posting)
create or replace function public.record_invoice_payment_v2(
  p_institution uuid,
  p_invoice uuid,
  p_amount bigint,
  p_method text,
  p_bank_account uuid,
  p_reference text,
  p_request uuid,
  p_notes text default null
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_inv record;
  v_new_paid bigint;
  v_receipt text;
  v_payment_id uuid;
  v_voucher_id uuid;
  v_cash_acc uuid;
  v_income_acc uuid;
begin
  if auth.uid() is null or not public.has_institution_role(p_institution, array['admin', 'accountant']::text[]) then
    raise exception using errcode = '42501', message = 'Accounts administrator access required';
  end if;

  if p_method not in ('cash', 'bank_transfer', 'cheque', 'qr', 'online', 'digital') then
    raise exception using errcode = '22023', message = 'Invalid payment method';
  end if;

  -- Idempotency check: prevent duplicate payment processing
  select id, receipt_number into v_payment_id, v_receipt
  from public.fee_invoice_payments
  where institution_id = p_institution and request_id = p_request;
  if v_payment_id is not null then
    return jsonb_build_object('payment_id', v_payment_id, 'receipt_number', v_receipt, 'duplicate', true);
  end if;

  select * into v_inv
  from public.fee_invoices
  where id = p_invoice and institution_id = p_institution
  for update;

  if v_inv is null then
    raise exception using errcode = 'P0002', message = 'Invoice not found';
  end if;

  if p_amount <= 0 or (v_inv.paid_paisa + p_amount) > v_inv.total_paisa then
    raise exception using errcode = '22023', message = 'Payment amount must be positive and not exceed remaining balance';
  end if;

  v_receipt := 'RCP-' || to_char(now(), 'YYYY') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
  v_new_paid := v_inv.paid_paisa + p_amount;

  -- Optional double-entry auto-posting when COA exists
  select id into v_cash_acc from public.chart_of_accounts where institution_id = p_institution and code = case when p_method = 'cash' then '1001' else '1002' end and active limit 1;
  select id into v_income_acc from public.chart_of_accounts where institution_id = p_institution and account_type = 'income' and active order by code asc limit 1;

  if v_cash_acc is not null and v_income_acc is not null then
    insert into public.accounting_vouchers (
      institution_id, voucher_number, voucher_type, voucher_date, reference, narration,
      status, total_debit_paisa, total_credit_paisa, created_by
    ) values (
      p_institution, 'RV-' || v_receipt, 'receipt', current_date, v_receipt,
      'Fee receipt ' || v_receipt || ' for invoice ' || v_inv.invoice_number,
      'posted', p_amount, p_amount, auth.uid()
    ) returning id into v_voucher_id;

    insert into public.journal_lines (institution_id, voucher_id, account_id, debit_paisa, credit_paisa, description) values
      (p_institution, v_voucher_id, v_cash_acc, p_amount, 0, 'Receipt ' || v_receipt),
      (p_institution, v_voucher_id, v_income_acc, 0, p_amount, 'Fee settlement ' || v_inv.invoice_number);
  end if;

  insert into public.fee_invoice_payments (
    institution_id, invoice_id, student_id, receipt_number, amount_paisa, method,
    bank_account_id, reference, request_id, status, voucher_id, issued_by, notes
  ) values (
    p_institution, p_invoice, v_inv.student_id, v_receipt, p_amount, p_method,
    p_bank_account, nullif(btrim(p_reference), ''), p_request, 'completed', v_voucher_id, auth.uid(), nullif(btrim(p_notes), '')
  ) returning id into v_payment_id;

  update public.fee_invoices
  set paid_paisa = v_new_paid,
      status = case when v_new_paid >= v_inv.total_paisa then 'paid' else 'partially_paid' end
  where id = p_invoice;

  if p_bank_account is not null then
    update public.bank_cash_accounts
    set current_balance_paisa = current_balance_paisa + p_amount
    where id = p_bank_account and institution_id = p_institution;

    insert into public.bank_transactions (institution_id, bank_account_id, txn_date, txn_type, amount_paisa, reference, description)
    values (p_institution, p_bank_account, current_date, 'deposit', p_amount, coalesce(nullif(btrim(p_reference), ''), v_receipt), 'Fee receipt ' || v_receipt);
  end if;

  return jsonb_build_object('payment_id', v_payment_id, 'receipt_number', v_receipt, 'duplicate', false);
end;
$$;

revoke all on function public.record_invoice_payment_v2(uuid, uuid, bigint, text, uuid, text, uuid, text) from public, anon;
grant execute on function public.record_invoice_payment_v2(uuid, uuid, bigint, text, uuid, text, uuid, text) to authenticated;

-- Controlled payment reversal (never deletes original payment; appends negative reversal + reverses voucher)
create or replace function public.reverse_invoice_payment(
  p_institution uuid,
  p_payment_id uuid,
  p_reason text
) returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_orig record;
  v_inv record;
  v_rev_id uuid;
  v_rev_voucher uuid;
  v_new_paid bigint;
  v_receipt text;
begin
  if auth.uid() is null or not public.has_institution_role(p_institution, array['admin', 'accountant']::text[]) then
    raise exception using errcode = '42501', message = 'Accounts administrator access required';
  end if;
  if nullif(btrim(p_reason), '') is null then
    raise exception using errcode = '22023', message = 'Reversal reason is required';
  end if;

  select * into v_orig
  from public.fee_invoice_payments
  where id = p_payment_id and institution_id = p_institution and status = 'completed' and amount_paisa > 0
  for update;

  if v_orig is null then
    raise exception using errcode = 'P0002', message = 'Completed payment not found or already reversed';
  end if;

  select * into v_inv from public.fee_invoices where id = v_orig.invoice_id for update;

  if v_orig.voucher_id is not null then
    v_rev_voucher := public.reverse_accounting_voucher(p_institution, v_orig.voucher_id, 'Payment reversal: ' || btrim(p_reason));
  end if;

  v_receipt := 'REV-' || v_orig.receipt_number;
  insert into public.fee_invoice_payments (
    institution_id, invoice_id, student_id, receipt_number, amount_paisa, method,
    bank_account_id, reference, request_id, status, reversal_of_id, reversal_reason, voucher_id, issued_by, notes
  ) values (
    p_institution, v_orig.invoice_id, v_orig.student_id, v_receipt, -v_orig.amount_paisa, 'reversal',
    v_orig.bank_account_id, v_orig.receipt_number, gen_random_uuid(), 'completed', v_orig.id, btrim(p_reason), v_rev_voucher, auth.uid(), 'Reversal of ' || v_orig.receipt_number
  ) returning id into v_rev_id;

  update public.fee_invoice_payments set status = 'reversed', reversal_reason = btrim(p_reason) where id = v_orig.id;

  v_new_paid := greatest(0, v_inv.paid_paisa - v_orig.amount_paisa);
  update public.fee_invoices
  set paid_paisa = v_new_paid,
      status = case when v_new_paid = 0 then 'unpaid' when v_new_paid >= v_inv.total_paisa then 'paid' else 'partially_paid' end
  where id = v_inv.id;

  if v_orig.bank_account_id is not null then
    update public.bank_cash_accounts
    set current_balance_paisa = current_balance_paisa - v_orig.amount_paisa
    where id = v_orig.bank_account_id and institution_id = p_institution;
    insert into public.bank_transactions (institution_id, bank_account_id, txn_date, txn_type, amount_paisa, reference, description)
    values (p_institution, v_orig.bank_account_id, current_date, 'withdrawal', v_orig.amount_paisa, v_receipt, 'Reversal of fee receipt ' || v_orig.receipt_number);
  end if;

  return v_rev_id;
end;
$$;

revoke all on function public.reverse_invoice_payment(uuid, uuid, text) from public, anon;
grant execute on function public.reverse_invoice_payment(uuid, uuid, text) to authenticated;

-- Bulk assign class fee invoices atomically
create or replace function public.bulk_assign_class_fees(
  p_institution uuid,
  p_class_id uuid,
  p_section_id uuid,
  p_description text,
  p_category text,
  p_amount bigint,
  p_due_date date
) returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_stu record;
  v_count integer := 0;
  v_inv_id uuid;
  v_inv_no text;
begin
  if auth.uid() is null or not public.has_institution_role(p_institution, array['admin', 'accountant']::text[]) then
    raise exception using errcode = '42501', message = 'Accounts administrator access required';
  end if;
  if p_amount is null or p_amount <= 0 or p_due_date is null then
    raise exception using errcode = '22023', message = 'Valid amount and due date are required';
  end if;

  for v_stu in
    select id from public.students
    where institution_id = p_institution
      and active = true
      and archived_at is null
      and class_id = p_class_id
      and (p_section_id is null or section_id = p_section_id)
  loop
    v_inv_no := 'INV-' || to_char(now(), 'YYYY') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
    insert into public.fee_invoices (
      institution_id, invoice_number, student_id, due_date, subtotal_paisa, discount_paisa, total_paisa, status
    ) values (
      p_institution, v_inv_no, v_stu.id, p_due_date, p_amount, 0, p_amount, 'unpaid'
    ) returning id into v_inv_id;

    insert into public.fee_invoice_items (institution_id, invoice_id, description, category, amount_paisa)
    values (p_institution, v_inv_id, btrim(p_description), btrim(p_category), p_amount);

    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

revoke all on function public.bulk_assign_class_fees(uuid, uuid, uuid, text, text, bigint, date) from public, anon;
grant execute on function public.bulk_assign_class_fees(uuid, uuid, uuid, text, text, bigint, date) to authenticated;

-- Transactional institutional expense recording
create or replace function public.record_institutional_expense(
  p_institution uuid,
  p_category_id uuid,
  p_category_name text,
  p_expense_date date,
  p_amount bigint,
  p_method text,
  p_bank_account uuid,
  p_vendor text,
  p_reference text,
  p_description text,
  p_supporting_file_id uuid default null
) returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_exp_no text;
  v_exp_id uuid;
  v_voucher_id uuid;
  v_exp_acc uuid;
  v_cash_acc uuid;
begin
  if auth.uid() is null or not public.has_institution_role(p_institution, array['admin', 'accountant']::text[]) then
    raise exception using errcode = '42501', message = 'Accounts administrator access required';
  end if;
  if p_amount is null or p_amount <= 0 or nullif(btrim(p_description), '') is null then
    raise exception using errcode = '22023', message = 'Valid amount and description required';
  end if;

  v_exp_no := 'EXP-' || to_char(coalesce(p_expense_date, current_date), 'YYYYMM') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 5));

  select id into v_exp_acc from public.chart_of_accounts where institution_id = p_institution and account_type = 'expense' and active order by code asc limit 1;
  select id into v_cash_acc from public.chart_of_accounts where institution_id = p_institution and code = case when p_method = 'cash' then '1001' else '1002' end and active limit 1;

  if v_exp_acc is not null and v_cash_acc is not null then
    insert into public.accounting_vouchers (
      institution_id, voucher_number, voucher_type, voucher_date, reference, narration,
      status, total_debit_paisa, total_credit_paisa, created_by
    ) values (
      p_institution, 'EV-' || v_exp_no, 'payment', coalesce(p_expense_date, current_date), coalesce(nullif(btrim(p_reference), ''), v_exp_no),
      btrim(p_description), 'posted', p_amount, p_amount, auth.uid()
    ) returning id into v_voucher_id;

    insert into public.journal_lines (institution_id, voucher_id, account_id, debit_paisa, credit_paisa, description) values
      (p_institution, v_voucher_id, v_exp_acc, p_amount, 0, btrim(p_description)),
      (p_institution, v_voucher_id, v_cash_acc, 0, p_amount, 'Expense ' || v_exp_no);
  end if;

  insert into public.expenses (
    institution_id, expense_number, category_id, category_name, expense_date, amount_paisa,
    payment_method, bank_account_id, vendor_name, reference, description, supporting_file_id, voucher_id, created_by
  ) values (
    p_institution, v_exp_no, p_category_id, btrim(p_category_name), coalesce(p_expense_date, current_date), p_amount,
    p_method, p_bank_account, nullif(btrim(p_vendor), ''), nullif(btrim(p_reference), ''), btrim(p_description),
    p_supporting_file_id, v_voucher_id, auth.uid()
  ) returning id into v_exp_id;

  if p_bank_account is not null then
    update public.bank_cash_accounts
    set current_balance_paisa = current_balance_paisa - p_amount
    where id = p_bank_account and institution_id = p_institution;

    insert into public.bank_transactions (institution_id, bank_account_id, txn_date, txn_type, amount_paisa, reference, description)
    values (p_institution, p_bank_account, coalesce(p_expense_date, current_date), 'withdrawal', p_amount, v_exp_no, btrim(p_description));
  end if;

  return v_exp_id;
end;
$$;

revoke all on function public.record_institutional_expense(uuid, uuid, text, date, bigint, text, uuid, text, text, text, uuid) from public, anon;
grant execute on function public.record_institutional_expense(uuid, uuid, text, date, bigint, text, uuid, text, text, text, uuid) to authenticated;

-- ============================================================================
-- 2. ATTENDANCE CLASS/SECTION/SUBJECT + CORRECTION AUDIT LOGS
-- ============================================================================

alter table public.attendance_records add column if not exists class_id uuid;
alter table public.attendance_records add column if not exists section_id uuid;
alter table public.attendance_records add column if not exists subject_id uuid;
alter table public.attendance_records add column if not exists remarks text;
alter table public.attendance_records add column if not exists updated_by uuid references auth.users(id) on delete set null;

create table if not exists public.attendance_correction_logs (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  attendance_id uuid references public.attendance_records(id) on delete set null,
  student_id uuid not null references public.students(id) on delete cascade,
  attendance_date date not null,
  previous_status text,
  new_status text not null,
  reason text,
  corrected_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- 3. EXAMINATIONS: PRACTICAL, INTERNAL, ASSIGNMENT, ATTENDANCE MARKS & GRADING
-- ============================================================================

alter table public.examinations add column if not exists academic_year_id uuid;
alter table public.examinations add column if not exists academic_session_id uuid;
alter table public.examinations add column if not exists class_id uuid;
alter table public.examinations add column if not exists section_id uuid;
alter table public.examinations add column if not exists subject_id uuid;
alter table public.examinations add column if not exists theory_max_marks numeric(7,2);
alter table public.examinations add column if not exists practical_max_marks numeric(7,2) default 0;
alter table public.examinations add column if not exists internal_max_marks numeric(7,2) default 0;
alter table public.examinations add column if not exists assignment_max_marks numeric(7,2) default 0;
alter table public.examinations add column if not exists attendance_weight_pct numeric(5,2) default 0;
alter table public.examinations add column if not exists pass_marks numeric(7,2) default 40;
alter table public.examinations add column if not exists published_by uuid references auth.users(id) on delete set null;

alter table public.examination_marks add column if not exists theory_marks numeric(7,2) default 0;
alter table public.examination_marks add column if not exists practical_marks numeric(7,2) default 0;
alter table public.examination_marks add column if not exists internal_marks numeric(7,2) default 0;
alter table public.examination_marks add column if not exists assignment_marks numeric(7,2) default 0;
alter table public.examination_marks add column if not exists attendance_marks numeric(7,2) default 0;
alter table public.examination_marks add column if not exists grade_label text;
alter table public.examination_marks add column if not exists grade_point numeric(4,2);
alter table public.examination_marks add column if not exists remarks text;
alter table public.examination_marks add column if not exists updated_at timestamptz not null default now();

create or replace function public.unpublish_examination(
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
  update public.examinations
  set published_at = null, published_by = null
  where id = p_exam and institution_id = p_institution;
end;
$$;

revoke all on function public.unpublish_examination(uuid, uuid) from public, anon;
grant execute on function public.unpublish_examination(uuid, uuid) to authenticated;

-- ============================================================================
-- 4. LIBRARY: CATEGORIES, ARCHIVING, STAFF BORROWING & FINES
-- ============================================================================

create table if not exists public.library_categories (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  name text not null,
  description text,
  created_at timestamptz not null default now(),
  unique (institution_id, name)
);

alter table public.library_books add column if not exists active boolean not null default true;
alter table public.library_books add column if not exists archived_at timestamptz;
alter table public.library_books add column if not exists shelf_location text;
alter table public.library_books add column if not exists description text;

alter table public.library_issues add column if not exists borrower_type text not null default 'student';
alter table public.library_issues add column if not exists staff_id uuid references public.institution_staff(id) on delete restrict;
alter table public.library_issues add column if not exists fine_paisa bigint not null default 0;
alter table public.library_issues add column if not exists fine_paid boolean not null default false;
alter table public.library_issues add column if not exists notes text;
alter table public.library_issues alter column student_id drop not null;

alter table public.library_issues drop constraint if exists library_issues_borrower_check;
alter table public.library_issues add constraint library_issues_borrower_check check (
  (borrower_type = 'student' and student_id is not null and staff_id is null)
  or (borrower_type = 'staff' and staff_id is not null and student_id is null)
);

create or replace function public.issue_library_copy_v2(
  p_institution uuid,
  p_copy uuid,
  p_borrower_type text,
  p_student uuid,
  p_staff uuid,
  p_due date,
  p_notes text default null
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
  if p_borrower_type not in ('student', 'staff') then
    raise exception using errcode = '22023', message = 'Invalid borrower type';
  end if;

  -- Lock copy row to prevent concurrent double-issuing
  perform 1 from public.library_book_copies where id = p_copy and institution_id = p_institution for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Book copy not found';
  end if;

  if exists (select 1 from public.library_issues where institution_id = p_institution and copy_id = p_copy and returned_at is null) then
    raise exception using errcode = '23P01', message = 'Book copy is currently issued to another borrower';
  end if;

  insert into public.library_issues (institution_id, copy_id, borrower_type, student_id, staff_id, issued_on, due_on, notes)
  values (
    p_institution,
    p_copy,
    p_borrower_type,
    case when p_borrower_type = 'student' then p_student else null end,
    case when p_borrower_type = 'staff' then p_staff else null end,
    current_date,
    p_due,
    nullif(btrim(p_notes), '')
  )
  returning id into v_issue_id;

  return v_issue_id;
end;
$$;

revoke all on function public.issue_library_copy_v2(uuid, uuid, text, uuid, uuid, date, text) from public, anon;
grant execute on function public.issue_library_copy_v2(uuid, uuid, text, uuid, uuid, date, text) to authenticated;

create or replace function public.return_library_copy_v2(
  p_issue uuid,
  p_fine_paisa bigint default 0,
  p_fine_paid boolean default false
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

  update public.library_issues
  set returned_at = now(),
      fine_paisa = greatest(0, coalesce(p_fine_paisa, 0)),
      fine_paid = coalesce(p_fine_paid, false)
  where id = p_issue;
end;
$$;

revoke all on function public.return_library_copy_v2(uuid, bigint, boolean) from public, anon;
grant execute on function public.return_library_copy_v2(uuid, bigint, boolean) to authenticated;

commit;
