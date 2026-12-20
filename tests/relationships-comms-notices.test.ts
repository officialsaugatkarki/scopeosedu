import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildTelHref,
  canCreateClassAnnouncement,
  canPublishOfficialNotice,
  isDepartmentContactableByRole,
  isNoticeVisibleToUser,
  mergeCommunicationConfig,
  mergeNoticeConfig,
  resolveTeachersForStudent,
  resolveVerifiedGuardiansForStudent,
} from '../lib/institutional-policy.ts'
import { hasPermission } from '../lib/rbac-shared.ts'

test('TEST 1: Parent sees ONLY actively assigned teachers for selected child (no unrelated teachers or parents)', () => {
  const student = {
    id: 'stu-1',
    full_name: 'John Karki',
    class_id: 'cls-bca2',
    section_id: 'sec-a',
    program: 'BCA 2nd Semester',
  }
  const staff = [
    { id: 'stf-math', user_id: 'u-math', full_name: 'Teacher A', employee_type: 'teacher', employment_status: 'active', job_title: 'Lecturer', phone: '+977-9800000001', share_contact_phone: true, availability_status: 'available' },
    { id: 'stf-net', user_id: 'u-net', full_name: 'Teacher B', employee_type: 'teacher', employment_status: 'active', job_title: 'Lecturer', phone: '+977-9800000002', share_contact_phone: false, availability_status: 'in_class' },
    { id: 'stf-ct', user_id: 'u-ct', full_name: 'Class Teacher', employee_type: 'teacher', employment_status: 'active', job_title: 'Class Coordinator', phone: null, share_contact_phone: true, availability_status: 'available' },
    { id: 'stf-other', user_id: 'u-other', full_name: 'Unrelated Teacher', employee_type: 'teacher', employment_status: 'active', job_title: 'BBS Lecturer', phone: '+977-9800000099', share_contact_phone: true },
    { id: 'stf-expired', user_id: 'u-exp', full_name: 'Expired Assignment Teacher', employee_type: 'teacher', employment_status: 'active', job_title: 'Former Lecturer' },
    { id: 'stf-inactive', user_id: 'u-ina', full_name: 'Resigned Teacher', employee_type: 'teacher', employment_status: 'inactive' },
    { id: 'stf-acct', user_id: 'u-acct', full_name: 'Accounts Officer', employee_type: 'staff', employment_status: 'active' },
  ]
  const classAssignments = [
    { id: 'ca-1', teacher_id: 'stf-ct', class_id: 'cls-bca2', academic_year_id: 'ay-1', section_id: 'sec-a', is_class_teacher: true, active: true },
    { id: 'ca-other', teacher_id: 'stf-other', class_id: 'cls-bbs1', academic_year_id: 'ay-1', section_id: null, is_class_teacher: true, active: true },
    { id: 'ca-exp', teacher_id: 'stf-expired', class_id: 'cls-bca2', academic_year_id: 'ay-1', section_id: 'sec-a', is_class_teacher: false, active: true, effective_to: '2020-01-01' },
  ]
  const subjectAssignments = [
    { id: 'sa-1', teacher_id: 'stf-math', subject_id: 'sub-math', class_id: 'cls-bca2', academic_year_id: 'ay-1', section_id: 'sec-a', active: true },
    { id: 'sa-2', teacher_id: 'stf-net', subject_id: 'sub-net', class_id: 'cls-bca2', academic_year_id: 'ay-1', section_id: null, active: true },
    { id: 'sa-sec-b', teacher_id: 'stf-other', subject_id: 'sub-db', class_id: 'cls-bca2', academic_year_id: 'ay-1', section_id: 'sec-b', active: true },
    { id: 'sa-inact', teacher_id: 'stf-inactive', subject_id: 'sub-db', class_id: 'cls-bca2', academic_year_id: 'ay-1', section_id: 'sec-a', active: true },
  ]
  const result = resolveTeachersForStudent({
    student,
    classAssignments,
    subjectAssignments,
    staff,
    classes: [{ id: 'cls-bca2', name: 'BCA 2nd Semester' }],
    sections: [{ id: 'sec-a', code: 'A' }, { id: 'sec-b', code: 'B' }],
    subjects: [{ id: 'sub-math', name: 'Mathematics' }, { id: 'sub-net', name: 'Computer Networks' }, { id: 'sub-db', name: 'Database Systems' }],
    todayIso: '2026-12-20',
  })

  assert.deepEqual(result.map(t => t.fullName), ['Class Teacher', 'Teacher A', 'Teacher B'])
  assert.equal(result[0].isClassTeacher, true)
  // Contact phone privacy: Teacher A shares phone, Teacher B does NOT
  assert.equal(result.find(t => t.fullName === 'Teacher A')?.callablePhone, '+977-9800000001')
  assert.equal(result.find(t => t.fullName === 'Teacher B')?.callablePhone, null)
  assert.equal(buildTelHref('+977-9800000001'), 'tel:+9779800000001')
  assert.equal(buildTelHref('invalid'), null)
})

test('TEST 3 & 7: Teacher sees ONLY verified, non-revoked guardians of assigned student', () => {
  const guardians = [
    { id: 'g-ok', user_id: 'u-g1', verified_at: '2026-01-01T00:00:00Z' },
    { id: 'g-unver', user_id: 'u-g2', verified_at: null },
    { id: 'g-revoked', user_id: 'u-g3', verified_at: '2026-01-01T00:00:00Z' },
    { id: 'g-other', user_id: 'u-g4', verified_at: '2026-01-01T00:00:00Z' },
  ]
  const links = [
    { student_id: 'stu-1', guardian_id: 'g-ok', verified_at: '2026-01-01T00:00:00Z', revoked_at: null },
    { student_id: 'stu-1', guardian_id: 'g-unver', verified_at: null, revoked_at: null },
    { student_id: 'stu-1', guardian_id: 'g-revoked', verified_at: '2026-01-01T00:00:00Z', revoked_at: '2026-12-15T00:00:00Z' },
    { student_id: 'stu-2', guardian_id: 'g-other', verified_at: '2026-01-01T00:00:00Z', revoked_at: null },
  ]

  const eligible = resolveVerifiedGuardiansForStudent('stu-1', guardians, links)
  assert.deepEqual(eligible.map(g => g.id), ['g-ok'])
})

test('TEST 4: Departmental directory routing & security invariants', () => {
  // Parents can contact Accounts, Admissions, Admin — NOT HR
  assert.equal(isDepartmentContactableByRole('parent', 'accounts', { is_contactable_by_parents: true }), true)
  assert.equal(isDepartmentContactableByRole('parent', 'admissions', { is_contactable_by_parents: true }), true)
  assert.equal(isDepartmentContactableByRole('parent', 'administration', { is_contactable_by_parents: true }), true)
  assert.equal(isDepartmentContactableByRole('parent', 'hr', { is_contactable_by_parents: false }), false)
  // Teachers can contact HR, Accounts, Admin
  assert.equal(isDepartmentContactableByRole('teacher', 'hr', { is_contactable_by_teachers: true }), true)
  assert.equal(isDepartmentContactableByRole('teacher', 'accounts', { is_contactable_by_teachers: true }), true)
  // Students can NEVER contact departments privately
  assert.equal(isDepartmentContactableByRole('student', 'accounts', { is_contactable_by_students: true }), false)
  // Locked invariant: even if admin passes students_private_dm_disabled: false, merger enforces true
  const merged = mergeCommunicationConfig({ students_private_dm_disabled: false })
  assert.equal(merged.students_private_dm_disabled, true)
})

test('TEST 9: Official notice publishing permissions reject unauthorized roles by default', () => {
  assert.equal(canPublishOfficialNotice('admin'), true)
  assert.equal(canPublishOfficialNotice('super_admin'), true)
  assert.equal(canPublishOfficialNotice('principal'), true)
  assert.equal(canPublishOfficialNotice('principal', { principal_can_publish: false }), false)

  // Must be rejected by default
  assert.equal(canPublishOfficialNotice('student'), false)
  assert.equal(canPublishOfficialNotice('parent'), false)
  assert.equal(canPublishOfficialNotice('teacher'), false)
  assert.equal(canPublishOfficialNotice('librarian'), false)
  assert.equal(canPublishOfficialNotice('accountant'), false)
  assert.equal(canPublishOfficialNotice('hr_manager'), false)
  assert.equal(canPublishOfficialNotice('admission_officer'), false)
  assert.equal(canPublishOfficialNotice('staff'), false)

  // Teachers CAN create class announcements (clearly distinct from official circulars)
  assert.equal(canCreateClassAnnouncement('teacher'), true)
  assert.equal(canCreateClassAnnouncement('student'), false)
  assert.equal(canCreateClassAnnouncement('parent'), false)

  // RBAC alignment
  assert.equal(hasPermission('staff', 'notices.manage'), false)
  assert.equal(hasPermission('academic_coordinator', 'notices.manage'), false)
  assert.equal(hasPermission('academic_coordinator', 'notices.class_announce'), true)
  assert.equal(hasPermission('teacher', 'notices.class_announce'), true)

  // Merger always preserves admin as official publisher
  const nCfg = mergeNoticeConfig({ official_publishers: ['student', 'parent'] })
  assert.equal(nCfg.official_publishers.includes('admin'), true)
  assert.equal(nCfg.official_publishers.includes('student'), false)
  assert.equal(nCfg.official_publishers.includes('parent'), false)
})

test('TEST 8 & 10: Role-based and class-scoped notice visibility enforces audience and expiry', () => {
  const nowIso = '2026-12-20T12:00:00Z'
  const draftNotice = { status: 'draft', target_audiences: ['all'], publish_at: '2026-12-01T00:00:00Z' }
  const expiredNotice = { status: 'published', target_audiences: ['all'], publish_at: '2026-12-01T00:00:00Z', expires_at: '2026-12-10T00:00:00Z' }
  const classNotice = { status: 'published', target_audiences: ['students', 'parents'], target_class_id: 'cls-bca2', publish_at: '2026-12-01T00:00:00Z' }
  const staffNotice = { status: 'published', target_audiences: ['staff'], publish_at: '2026-12-01T00:00:00Z' }

  // Drafts hidden from students/parents/teachers, visible to admin
  assert.equal(isNoticeVisibleToUser(draftNotice, { role: 'student', nowIso }), false)
  assert.equal(isNoticeVisibleToUser(draftNotice, { role: 'parent', nowIso }), false)
  assert.equal(isNoticeVisibleToUser(draftNotice, { role: 'admin', nowIso }), true)

  // Expired notices hidden from students/parents, visible to admin
  assert.equal(isNoticeVisibleToUser(expiredNotice, { role: 'student', nowIso }), false)
  assert.equal(isNoticeVisibleToUser(expiredNotice, { role: 'admin', nowIso }), true)

  // Class notice visible ONLY to matching class student/parent
  assert.equal(isNoticeVisibleToUser(classNotice, { role: 'student', classIds: ['cls-bca2'], nowIso }), true)
  assert.equal(isNoticeVisibleToUser(classNotice, { role: 'student', classIds: ['cls-bbs1'], nowIso }), false)
  assert.equal(isNoticeVisibleToUser(classNotice, { role: 'parent', classIds: ['cls-bca2'], nowIso }), true)
  assert.equal(isNoticeVisibleToUser(classNotice, { role: 'parent', classIds: ['cls-bbs1'], nowIso }), false)

  // Staff notice hidden from students & parents, visible to librarian & accountant
  assert.equal(isNoticeVisibleToUser(staffNotice, { role: 'student', nowIso }), false)
  assert.equal(isNoticeVisibleToUser(staffNotice, { role: 'parent', nowIso }), false)
  assert.equal(isNoticeVisibleToUser(staffNotice, { role: 'librarian', nowIso }), true)
  assert.equal(isNoticeVisibleToUser(staffNotice, { role: 'accountant', nowIso }), true)
})
