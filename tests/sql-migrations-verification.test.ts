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

  for (const f of files) {
    const sql = fs.readFileSync(path.join(migrationsDir, f), 'utf8')
    assert.equal(sql.includes('auth.role()'), false, `${f} must not use deprecated auth.role()`)
  }
})

test('Database migrations: enforces student private messaging block and immutable financial/audit policies', () => {
  const mig4 = fs.readFileSync(path.join(migrationsDir, '202612100004_assignments_rubrics_messaging_files.sql'), 'utf8')
  const mig5 = fs.readFileSync(path.join(migrationsDir, '202612100005_rls_and_indexes.sql'), 'utf8')

  assert.ok(mig4.includes('guard_conversation_participant'))
  assert.ok(mig4.includes('Students cannot participate in private direct conversations'))
  assert.ok(mig5.includes('is_verified_parent_of'))
  assert.ok(mig5.includes('is_student_self'))
  assert.ok(mig5.includes('is_approved_group_member'))
  assert.ok(mig5.includes('audit_logs_admin_read'))
  // Ensure audit_logs has no delete or update policy
  assert.equal(/create policy.*on public\.audit_logs for (delete|update)/i.test(mig5), false)
  // Ensure fee_invoice_payments has no delete policy
  assert.equal(/create policy.*on public\.fee_invoice_payments for delete/i.test(mig5), false)
  // Ensure expenses has no delete policy
  assert.equal(/create policy.*on public\.expenses for delete/i.test(mig5), false)
})
