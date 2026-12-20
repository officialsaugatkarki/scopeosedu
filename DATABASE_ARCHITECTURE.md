# ScopeOS — Database Architecture

ScopeOS uses **Supabase PostgreSQL** with strict relational integrity, multi-tenant `institution_id` scoping (with Hetauda City College configured as the initial institution), and Row Level Security (RLS) on every exposed table.

## Versioned Migrations (`supabase/migrations/`)

1. `202612070001_prevent_timetable_conflicts.sql` — Advisory-locked timetable conflict prevention RPC.
2. `202612070002_phase_one_foundation.sql` — Normalized academic foundation (`institution_settings`, `academic_years`, `programs`, `semesters`, `classes`, `sections`, `subjects`, `guardians`, `student_guardians`, `teacher_class_assignments`, `teacher_subject_assignments`).
3. `202612100001_core_erp_baseline_reconcile.sql` — Idempotent reconciliation of core ERP tables (`institutions`, `institution_memberships`, `institution_staff`, `students`, `admission_applications`, `library_*`, `attendance_records`, `student_fee_*`, `examinations`, `examination_marks`, `timetable_events`, `payroll_*`, `chart_of_accounts`, `accounting_vouchers`, `journal_lines`, `fee_invoices`, `notices`, `transport_*`, `hostel*`, `institutional_assets`, `audit_logs`) and transactional RPCs.
4. `202612100002_rbac_profiles_and_hcc_seed.sql` — Full RBAC roles (including `super_admin`, `student`), `user_profiles`, `students.user_id` & `status` & `photo_file_id`, `create_timetable_event_v2` (teacher + room + class/section conflict check), and idempotent HCC seed (institution, `Asia/Kathmandu` settings, Nepal grading scale, Chart of Accounts, Cash counter).
5. `202612100003_accounts_attendance_academics_library.sql` — `fee_categories`, `fee_invoice_payments` (immutable receipts), `fee_adjustments`, `expense_categories`, `expenses`, `record_invoice_payment_v2`, `reverse_invoice_payment`, `bulk_assign_class_fees`, `record_institutional_expense`, `attendance_correction_logs`, practical/internal exam mark extensions, `library_categories`, `issue_library_copy_v2`, `return_library_copy_v2`.
6. `202612100004_assignments_rubrics_messaging_files.sql` — `file_attachments`, `study_groups`, `group_invitations`, `group_memberships`, `evaluation_rubrics`, `rubric_criteria`, `assignments`, `assignment_submissions` (versioned with `is_latest`), `submission_evaluations`, `scholarship_evaluation_configs`, `conversations`, `conversation_participants`, `guard_conversation_participant` trigger (blocks student private messaging), `messages`, `message_edits`, `message_reads`, `notifications` (with `dedup_key` unique index), `notice_reads`.
7. `202612100005_rls_and_indexes.sql` — Comprehensive RLS helper functions, per-role table policies, immutable audit/financial policies, private storage bucket `yetaos-private`, and institutional-scale composite indexes.

## Key Integrity & Transactional Rules

- **Immutable Financial Ledger**: Completed payments (`fee_invoice_payments`, `student_fee_payments`), posted `expenses`, and posted `accounting_vouchers` have no `DELETE` policy. Corrections append reversal entries via `reverse_invoice_payment` and `reverse_accounting_voucher`.
- **Immutable Versioned Submissions**: `assignment_submissions` stores `(assignment_id, student_id, version_number)` with a partial unique index ensuring one `is_latest = true` row per student/assignment without overwriting previous attempts.
- **Transactional Concurrency**:
  - `issue_library_copy_v2` acquires `FOR UPDATE` row locks on `library_book_copies`.
  - `create_timetable_event_v2` acquires a transaction-scoped advisory lock (`pg_advisory_xact_lock`) on `(institution_id, event_date)` to prevent simultaneous teacher, room, or class/section double-booking.
  - `record_invoice_payment_v2` enforces idempotency via `unique (institution_id, request_id)` and row locks `fee_invoices` before updating balances.
