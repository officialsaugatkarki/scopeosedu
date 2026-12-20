import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

const migrationsDir = path.join(process.cwd(), 'supabase', 'migrations')

test('Database migrations: all 5 new migrations exist and avoid deprecated auth.role()', () => {
  const files = fs.readdirSync(migrationsDir).sort()
  assert.ok(files.includes('202612100001_core_erp_baseline_reconcile.sql'))
  assert.ok(files.includes('202612100002_rbac_profiles_and_hcc_seed.sql'))
  assert.ok(files.includes('202612100003_accounts_attendance_academics_library.sql'))
  assert.ok(files.includes('202612100004_assignments_rubrics_messaging_files.sql'))
  assert.ok(files.includes('202612100005_rls_and_indexes.sql'))
  assert.ok(files.includes('202612130001_audit_security_and_reconciliation_fixes.sql'))
  assert.ok(files.includes('202612190001_scopeos_repair_and_alerts.sql'))
  assert.ok(files.includes('202612200001_relationships_comms_notices_config.sql'))
  assert.ok(files.includes('202612200002_scopeos_platform_roles_live.sql'))

  for (const f of files) {
    const sql = fs.readFileSync(path.join(migrationsDir, f), 'utf8')
    assert.equal(sql.includes('auth.role()'), false, `${f} must not use deprecated auth.role()`)
  }
})

test('Database migrations: enforces student private messaging block, storage RLS, and immutable financial/audit policies', () => {
  const mig4 = fs.readFileSync(path.join(migrationsDir, '202612100004_assignments_rubrics_messaging_files.sql'), 'utf8')
  const mig5 = fs.readFileSync(path.join(migrationsDir, '202612100005_rls_and_indexes.sql'), 'utf8')
  const mig8 = fs.readFileSync(path.join(migrationsDir, '202612130001_audit_security_and_reconciliation_fixes.sql'), 'utf8')

  assert.ok(mig4.includes('guard_conversation_participant'))
  assert.ok(mig4.includes('Students cannot participate in private direct conversations'))
  assert.ok(mig5.includes('is_verified_parent_of'))
  assert.ok(mig5.includes('is_student_self'))
  assert.ok(mig5.includes('is_approved_group_member'))
  assert.ok(mig5.includes('audit_logs_admin_read'))
  assert.ok(mig8.includes('stu.class_id is not null'))
  assert.ok(mig8.includes('yetaos_private_objects_select'))
  assert.ok(mig8.includes('reverse_institutional_expense'))
  assert.ok(mig8.includes('post_payroll_payment'))
  // Ensure audit_logs has no delete or update policy
  assert.equal(/create policy.*on public\.audit_logs for (delete|update)/i.test(mig5), false)
  assert.equal(/create policy.*on public\.audit_logs for (delete|update)/i.test(mig8), false)
  // Ensure fee_invoice_payments has no delete policy
  assert.equal(/create policy.*on public\.fee_invoice_payments for delete/i.test(mig5), false)
  // Ensure expenses has no delete policy
  assert.equal(/create policy.*on public\.expenses for delete/i.test(mig5), false)

  const mig9 = fs.readFileSync(path.join(migrationsDir, '202612190001_scopeos_repair_and_alerts.sql'), 'utf8')
  assert.ok(mig9.includes('institution_settings_admin_update'))
  assert.ok(mig9.includes('institutions_admin_update'))
  assert.ok(mig9.includes('student_concerns_read'))
  assert.ok(mig9.includes('students_unique_roll_per_cohort'))

  const mig10 = fs.readFileSync(path.join(migrationsDir, '202612200001_relationships_comms_notices_config.sql'), 'utf8')
  assert.ok(mig10.includes('create table if not exists public.departments'))
  assert.ok(mig10.includes('create table if not exists public.staff_department_assignments'))
  assert.ok(mig10.includes('create table if not exists public.guardian_verification_logs'))
  assert.ok(mig10.includes('create table if not exists public.notice_versions'))
  assert.ok(mig10.includes('sg.revoked_at is null'))
  assert.ok(mig10.includes('can_publish_official_notice'))
  assert.ok(mig10.includes('notices_official_insert'))
  assert.ok(mig10.includes('notices_class_announce_insert'))
  assert.ok(mig10.includes('acknowledged_at'))
  assert.ok(mig10.includes('Students cannot participate in private direct conversations'))
  // Ensure guardian_verification_logs and notice_versions are immutable (no delete/update policy)
  assert.equal(/create policy.*on public\.guardian_verification_logs for (delete|update)/i.test(mig10), false)
  assert.equal(/create policy.*on public\.notice_versions for (delete|update)/i.test(mig10), false)

  const mig11 = fs.readFileSync(path.join(migrationsDir, '202612200002_scopeos_platform_roles_live.sql'), 'utf8')
  assert.ok(mig11.includes('create table if not exists public.subscription_plans'))
  assert.ok(mig11.includes('create table if not exists public.institution_subscriptions'))
  assert.ok(mig11.includes('create table if not exists public.platform_invoices'))
  assert.ok(mig11.includes('create table if not exists public.platform_payments'))
  assert.ok(mig11.includes('create table if not exists public.institution_roles'))
  assert.ok(mig11.includes('create table if not exists public.institution_role_permissions'))
  assert.ok(mig11.includes('create table if not exists public.live_classes'))
  assert.ok(mig11.includes('create table if not exists public.live_class_attendance_sessions'))
  assert.ok(mig11.includes('create table if not exists public.notification_delivery_logs'))
  assert.equal(/create policy.*on public\.platform_payments for delete/i.test(mig11), false)
  assert.equal(/create policy.*on public\.platform_discounts for delete/i.test(mig11), false)
  assert.equal(/create policy.*on public\.live_class_attendance_sessions for delete/i.test(mig11), false)
  assert.equal(/create policy.*on public\.notification_delivery_logs for (delete|update)/i.test(mig11), false)
})
