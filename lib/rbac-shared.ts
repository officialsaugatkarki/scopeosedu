export const INSTITUTION_ROLES = [
  'super_admin',
  'admin',
  'principal',
  'academic_coordinator',
  'accountant',
  'hr_manager',
  'admission_officer',
  'staff',
  'librarian',
  'teacher',
  'receptionist',
  'parent',
  'student',
] as const

export type InstitutionRole = (typeof INSTITUTION_ROLES)[number]

export type Permission =
  // Super Admin & System
  | 'system.configure'
  | 'system.health.view'
  | 'audit.view'
  | 'roles.manage'
  | 'users.manage'
  // Administration & Admissions
  | 'students.read'
  | 'students.write'
  | 'teachers.read'
  | 'teachers.write'
  | 'parents.manage'
  | 'admissions.read'
  | 'admissions.review'
  | 'admissions.convert'
  | 'classes.manage'
  | 'sessions.manage'
  | 'notices.read'
  | 'notices.manage'
  | 'reports.institutional'
  // Accounts & Finance
  | 'finance.read'
  | 'finance.fees.manage'
  | 'finance.payments.record'
  | 'finance.payments.reverse'
  | 'finance.expenses.manage'
  | 'finance.reports'
  | 'payroll.read'
  | 'payroll.manage'
  // Attendance & Academics
  | 'attendance.read'
  | 'attendance.mark'
  | 'attendance.correct'
  | 'timetable.read'
  | 'timetable.manage'
  | 'exams.read'
  | 'exams.manage'
  | 'exams.marks.enter'
  | 'exams.publish'
  // Assignments & Practical Evaluations
  | 'assignments.read'
  | 'assignments.manage'
  | 'assignments.submit'
  | 'evaluations.grade'
  | 'scholarship.evaluate'
  // Library
  | 'library.read'
  | 'library.manage'
  // Communication & Groups
  | 'groups.read'
  | 'groups.manage'
  | 'groups.join'
  | 'messaging.teacher_parent'
  | 'messaging.group_post'
  // Campus Ops
  | 'campus_ops.manage'
  // Student / Parent Self-Service
  | 'portal.student'
  | 'portal.parent'

export const ROLE_LABELS: Record<InstitutionRole, string> = {
  super_admin: 'Super Administrator',
  admin: 'College Administrator',
  principal: 'Principal',
  academic_coordinator: 'Academic Coordinator',
  accountant: 'Accounts Administrator',
  hr_manager: 'HR Manager',
  admission_officer: 'Admission Officer',
  staff: 'Administrative Staff',
  librarian: 'Librarian',
  teacher: 'Teacher',
  receptionist: 'Receptionist',
  parent: 'Parent / Guardian',
  student: 'Student',
}

const ADMIN_PERMISSIONS: Permission[] = [
  'students.read',
  'students.write',
  'teachers.read',
  'teachers.write',
  'parents.manage',
  'admissions.read',
  'admissions.review',
  'admissions.convert',
  'classes.manage',
  'sessions.manage',
  'notices.read',
  'notices.manage',
  'reports.institutional',
  'finance.read',
  'finance.fees.manage',
  'finance.payments.record',
  'finance.payments.reverse',
  'finance.expenses.manage',
  'finance.reports',
  'payroll.read',
  'payroll.manage',
  'attendance.read',
  'attendance.mark',
  'attendance.correct',
  'timetable.read',
  'timetable.manage',
  'exams.read',
  'exams.manage',
  'exams.marks.enter',
  'exams.publish',
  'assignments.read',
  'assignments.manage',
  'evaluations.grade',
  'scholarship.evaluate',
  'library.read',
  'library.manage',
  'groups.read',
  'groups.manage',
  'messaging.teacher_parent',
  'messaging.group_post',
  'campus_ops.manage',
]

const ROLE_PERMISSIONS: Record<InstitutionRole, Permission[]> = {
  super_admin: [
    'system.configure',
    'system.health.view',
    'audit.view',
    'roles.manage',
    'users.manage',
    ...ADMIN_PERMISSIONS,
  ],
  admin: [
    'system.configure',
    'audit.view',
    'roles.manage',
    'users.manage',
    ...ADMIN_PERMISSIONS,
  ],
  principal: [
    'system.configure',
    'audit.view',
    'roles.manage',
    'users.manage',
    ...ADMIN_PERMISSIONS,
  ],
  academic_coordinator: [
    'students.read',
    'students.write',
    'teachers.read',
    'classes.manage',
    'sessions.manage',
    'notices.read',
    'notices.manage',
    'reports.institutional',
    'attendance.read',
    'attendance.mark',
    'attendance.correct',
    'timetable.read',
    'timetable.manage',
    'exams.read',
    'exams.manage',
    'exams.marks.enter',
    'exams.publish',
    'assignments.read',
    'assignments.manage',
    'evaluations.grade',
    'scholarship.evaluate',
    'groups.read',
    'groups.manage',
    'messaging.teacher_parent',
    'messaging.group_post',
  ],
  accountant: [
    'students.read',
    'teachers.read',
    'notices.read',
    'finance.read',
    'finance.fees.manage',
    'finance.payments.record',
    'finance.payments.reverse',
    'finance.expenses.manage',
    'finance.reports',
    'payroll.read',
    'payroll.manage',
    'reports.institutional',
  ],
  hr_manager: [
    'teachers.read',
    'teachers.write',
    'notices.read',
    'payroll.read',
    'payroll.manage',
    'reports.institutional',
  ],
  admission_officer: [
    'students.read',
    'admissions.read',
    'admissions.review',
    'admissions.convert',
    'notices.read',
    'reports.institutional',
  ],
  staff: [
    'students.read',
    'students.write',
    'admissions.read',
    'notices.read',
    'notices.manage',
    'attendance.read',
    'attendance.mark',
    'timetable.read',
    'timetable.manage',
    'campus_ops.manage',
    'reports.institutional',
  ],
  librarian: [
    'students.read',
    'teachers.read',
    'notices.read',
    'library.read',
    'library.manage',
  ],
  teacher: [
    'students.read',
    'teachers.read',
    'notices.read',
    'attendance.read',
    'attendance.mark',
    'timetable.read',
    'timetable.manage',
    'exams.read',
    'exams.marks.enter',
    'assignments.read',
    'assignments.manage',
    'evaluations.grade',
    'groups.read',
    'groups.manage',
    'messaging.teacher_parent',
    'messaging.group_post',
  ],
  receptionist: [
    'students.read',
    'admissions.read',
    'notices.read',
    'timetable.read',
  ],
  parent: [
    'notices.read',
    'timetable.read',
    'exams.read',
    'assignments.read',
    'messaging.teacher_parent',
    'portal.parent',
  ],
  student: [
    'notices.read',
    'timetable.read',
    'exams.read',
    'assignments.read',
    'assignments.submit',
    'library.read',
    'groups.read',
    'groups.join',
    'messaging.group_post',
    'portal.student',
  ],
}

export function isInstitutionRole(value: string | null | undefined): value is InstitutionRole {
  return Boolean(value && (INSTITUTION_ROLES as readonly string[]).includes(value))
}

export function hasPermission(role: string | null | undefined, permission: Permission): boolean {
  if (!isInstitutionRole(role)) return false
  return ROLE_PERMISSIONS[role].includes(permission)
}

export function hasAnyPermission(role: string | null | undefined, permissions: Permission[]): boolean {
  return permissions.some(p => hasPermission(role, p))
}

export function isAdminLikeRole(role: string | null | undefined): boolean {
  return role === 'super_admin' || role === 'admin' || role === 'principal'
}

export function getRoleLabel(role: string | null | undefined): string {
  if (!isInstitutionRole(role)) return 'User'
  return ROLE_LABELS[role]
}
