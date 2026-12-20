import test from 'node:test'
import assert from 'node:assert/strict'
import {
  calculateContractFinalPriceMinor,
  computeCommercialMetrics,
  determineReminderStage,
  normalizeToMonthlyMinor,
} from '../lib/platform-commercial.ts'
import {
  PERMISSION_MODULES,
  ROLE_TEMPLATES,
  expandTemplatePermissions,
  slugifyRoleName,
  validateCustomRoleGrantSafety,
} from '../lib/permissions-builder.ts'
import {
  computeMergedDurationSeconds,
  summarizeLiveAttendance,
} from '../lib/live/attendance.ts'

test('Platform commercial: discount calculation, MRR/ARR, and overdue receivables reconcile cleanly', () => {
  const pct = calculateContractFinalPriceMinor({ basePriceMinor: 1500000, discountType: 'percent', discountValue: 10 })
  assert.equal(pct.discountMinor, 150000)
  assert.equal(pct.finalMinor, 1350000)

  const fixed = calculateContractFinalPriceMinor({ basePriceMinor: 3500000, discountType: 'fixed', discountValue: 500000 })
  assert.equal(fixed.finalMinor, 3000000)

  assert.equal(normalizeToMonthlyMinor(1200000, 'annual'), 100000)
  assert.equal(normalizeToMonthlyMinor(300000, 'quarterly'), 100000)

  const metrics = computeCommercialMetrics({
    subscriptions: [
      { institution_id: 'i1', billing_cycle: 'monthly', base_price_minor: 1500000, final_price_minor: 1350000, status: 'active', expires_at: '2027-01-05' },
      { institution_id: 'i2', billing_cycle: 'annual', base_price_minor: 12000000, final_price_minor: 12000000, status: 'active', expires_at: '2027-11-01' },
      { institution_id: 'i3', billing_cycle: 'monthly', base_price_minor: 1000000, final_price_minor: 1000000, status: 'trial' },
    ],
    invoices: [
      { institution_id: 'i1', total_amount_minor: 1350000, paid_amount_minor: 1350000, discount_amount_minor: 150000, status: 'paid', due_date: '2026-12-01' },
      { institution_id: 'i2', total_amount_minor: 1000000, paid_amount_minor: 400000, discount_amount_minor: 0, status: 'partially_paid', due_date: '2026-12-10' },
    ],
    payments: [
      { amount_minor: 1350000, verification_status: 'verified', recorded_at: '2026-12-02T00:00:00Z' },
      { amount_minor: 400000, verification_status: 'verified', recorded_at: '2026-12-05T00:00:00Z' },
      { amount_minor: 999999, verification_status: 'pending_verification', recorded_at: '2026-12-06T00:00:00Z' },
    ],
    todayIso: '2026-12-20',
  })

  assert.equal(metrics.activeSubscriptions, 2)
  assert.equal(metrics.mrrMinor, 2350000)
  assert.equal(metrics.arrMinor, 28200000)
  assert.equal(metrics.collectedInPeriodMinor, 1750000)
  assert.equal(metrics.outstandingReceivablesMinor, 600000)
  assert.equal(metrics.overdueInvoiceCount, 1)
  assert.equal(metrics.expiringSoonCount, 1)
  assert.equal(metrics.discountsGrantedMinor, 150000)
})

test('Platform commercial: automated payment reminder stages fire on schedule', () => {
  assert.equal(determineReminderStage('2026-12-27', '2026-12-20'), 'upcoming_7d')
  assert.equal(determineReminderStage('2026-12-20', '2026-12-20'), 'due_today')
  assert.equal(determineReminderStage('2026-12-17', '2026-12-20'), 'overdue_3d')
  assert.equal(determineReminderStage('2026-12-12', '2026-12-20'), 'overdue_7d')
  assert.equal(determineReminderStage('2026-12-05', '2026-12-20'), 'overdue_14d')
  assert.equal(determineReminderStage('2026-11-10', '2026-12-20'), 'escalation')
})

test('Custom roles & permission builder: templates cover 23 modules and block self-escalation', () => {
  assert.equal(PERMISSION_MODULES.length, 23)
  assert.ok(ROLE_TEMPLATES.length >= 10)
  assert.equal(slugifyRoleName('Examination Controller!'), 'examination_controller')

  const examPerms = expandTemplatePermissions('examination_controller')
  assert.equal(examPerms.find(p => p.module_key === 'examinations')?.can_manage, true)
  assert.equal(examPerms.find(p => p.module_key === 'results')?.can_publish, true)
  assert.equal(examPerms.find(p => p.module_key === 'payroll')?.can_view, false)
  assert.equal(examPerms.find(p => p.module_key === 'accounting')?.can_view, false)
  assert.equal(examPerms.find(p => p.module_key === 'hr')?.can_view, false)

  // Block non-admin and self-escalation
  assert.equal(
    validateCustomRoleGrantSafety({ actorRole: 'teacher', actorUserId: 'u1', permissions: examPerms }).safe,
    false
  )
  assert.equal(
    validateCustomRoleGrantSafety({ actorRole: 'admin', actorUserId: 'u1', targetUserId: 'u1', permissions: examPerms }).safe,
    false
  )
  assert.equal(
    validateCustomRoleGrantSafety({
      actorRole: 'admin',
      actorUserId: 'u1',
      targetUserId: 'u2',
      permissions: examPerms.map(p => (p.module_key === 'users' ? { ...p, can_delete: true } : p)),
    }).safe,
    false
  )
  assert.equal(
    validateCustomRoleGrantSafety({ actorRole: 'admin', actorUserId: 'u1', targetUserId: 'u2', permissions: examPerms }).safe,
    true
  )
})

test('ScopeOS Live attendance: merges overlapping rejoin intervals without double-counting', () => {
  const mergedSec = computeMergedDurationSeconds(
    [
      { joined_at: '2026-12-20T10:00:00Z', left_at: '2026-12-20T10:30:00Z' },
      { joined_at: '2026-12-20T10:20:00Z', left_at: '2026-12-20T10:50:00Z' }, // 10 min overlap
    ],
    '2026-12-20T11:00:00Z'
  )
  assert.equal(mergedSec, 3000) // 50 min, NOT 60 min

  const summary = summarizeLiveAttendance({
    sessions: [
      { user_id: 'u-present', student_id: 's1', joined_at: '2026-12-20T10:00:00Z', left_at: '2026-12-20T10:48:00Z' },
      { user_id: 'u-late', student_id: 's2', joined_at: '2026-12-20T10:00:00Z', left_at: '2026-12-20T10:25:00Z' },
      { user_id: 'u-bounce', student_id: 's3', joined_at: '2026-12-20T10:00:00Z', left_at: '2026-12-20T10:02:00Z' },
    ],
    scheduledDurationMinutes: 60,
    minAttendancePct: 70,
    classEndIso: '2026-12-20T11:00:00Z',
  })

  assert.equal(summary.find(s => s.userId === 'u-present')?.status, 'present')
  assert.equal(summary.find(s => s.userId === 'u-late')?.status, 'late')
  assert.equal(summary.find(s => s.userId === 'u-bounce')?.status, 'absent')
})
