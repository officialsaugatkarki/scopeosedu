import test from 'node:test'
import assert from 'node:assert/strict'
import {
  hasPermission,
  isAdminLikeRole,
  isInstitutionRole,
  INSTITUTION_ROLES,
  getRoleLabel,
} from '../lib/rbac-shared.ts'

test('RBAC: validates known and unknown institutional roles', () => {
  for (const r of INSTITUTION_ROLES) {
    assert.equal(isInstitutionRole(r), true)
    assert.ok(getRoleLabel(r).length > 0)
  }
  assert.equal(isInstitutionRole('hacker'), false)
  assert.equal(isInstitutionRole(null), false)
  assert.equal(isInstitutionRole(undefined), false)
})

test('RBAC: super_admin and admin privileges', () => {
  assert.equal(isAdminLikeRole('super_admin'), true)
  assert.equal(isAdminLikeRole('admin'), true)
  assert.equal(isAdminLikeRole('principal'), true)
  assert.equal(isAdminLikeRole('teacher'), false)

  assert.equal(hasPermission('super_admin', 'platform.institutions.manage'), true)
  assert.equal(hasPermission('super_admin', 'platform.monitoring.view'), true)
  assert.equal(hasPermission('super_admin', 'platform.settings.manage'), true)
  assert.equal(hasPermission('super_admin', 'system.health.view'), true)
  assert.equal(hasPermission('super_admin', 'audit.view'), true)
  assert.equal(hasPermission('super_admin', 'roles.manage'), true)
  assert.equal(hasPermission('admin', 'users.manage'), true)
  assert.equal(hasPermission('admin', 'platform.institutions.manage'), false)
  assert.equal(hasPermission('principal', 'reports.institutional'), true)
  assert.equal(hasPermission('principal', 'finance.payments.record'), false)
  assert.equal(hasPermission('principal', 'payroll.manage'), false)
  assert.equal(hasPermission('principal', 'platform.institutions.manage'), false)
})

test('RBAC: accounts administrator isolation from academic & private student comms', () => {
  assert.equal(hasPermission('accountant', 'finance.fees.manage'), true)
  assert.equal(hasPermission('accountant', 'finance.payments.record'), true)
  assert.equal(hasPermission('accountant', 'finance.payments.reverse'), true)
  assert.equal(hasPermission('accountant', 'finance.expenses.manage'), true)
  assert.equal(hasPermission('accountant', 'finance.reports'), true)
  assert.equal(hasPermission('accountant', 'messaging.teacher_parent'), false)
  assert.equal(hasPermission('accountant', 'groups.manage'), false)
  assert.equal(hasPermission('accountant', 'assignments.manage'), false)
  assert.equal(hasPermission('accountant', 'exams.publish'), false)
})

test('RBAC: teacher permissions and boundaries', () => {
  assert.equal(hasPermission('teacher', 'attendance.mark'), true)
  assert.equal(hasPermission('teacher', 'exams.marks.enter'), true)
  assert.equal(hasPermission('teacher', 'assignments.manage'), true)
  assert.equal(hasPermission('teacher', 'evaluations.grade'), true)
  assert.equal(hasPermission('teacher', 'groups.manage'), true)
  assert.equal(hasPermission('teacher', 'messaging.teacher_parent'), true)

  assert.equal(hasPermission('teacher', 'finance.fees.manage'), false)
  assert.equal(hasPermission('teacher', 'users.manage'), false)
  assert.equal(hasPermission('teacher', 'roles.manage'), false)
  assert.equal(hasPermission('teacher', 'exams.publish'), false)
})

test('RBAC: student permissions & private messaging restriction', () => {
  assert.equal(hasPermission('student', 'portal.student'), true)
  assert.equal(hasPermission('student', 'assignments.submit'), true)
  assert.equal(hasPermission('student', 'groups.join'), true)
  assert.equal(hasPermission('student', 'messaging.group_post'), true)

  // Must never have private direct messaging or admin rights
  assert.equal(hasPermission('student', 'messaging.teacher_parent'), false)
  assert.equal(hasPermission('student', 'students.write'), false)
  assert.equal(hasPermission('student', 'attendance.mark'), false)
  assert.equal(hasPermission('student', 'finance.payments.record'), false)
  assert.equal(hasPermission('student', 'users.manage'), false)
  assert.equal(hasPermission('student', 'audit.view'), false)
})

test('RBAC: parent and librarian boundaries', () => {
  assert.equal(hasPermission('parent', 'portal.parent'), true)
  assert.equal(hasPermission('parent', 'messaging.teacher_parent'), true)
  assert.equal(hasPermission('parent', 'students.write'), false)
  assert.equal(hasPermission('parent', 'exams.marks.enter'), false)
  assert.equal(hasPermission('parent', 'finance.fees.manage'), false)

  assert.equal(hasPermission('librarian', 'library.read'), true)
  assert.equal(hasPermission('librarian', 'library.manage'), true)
  assert.equal(hasPermission('librarian', 'finance.fees.manage'), false)
  assert.equal(hasPermission('librarian', 'users.manage'), false)
})
