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
  // Platform Super Admin Only
  | 'platform.institutions.manage'
  | 'platform.monitoring.view'
  | 'platform.settings.manage'
  // System & Institution Administration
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
  | 'notices.class_announce'
  | 'departments.manage'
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
  | 'messaging.directory'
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
  'notices.class_announce',
  'departments.manage',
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
  'messaging.directory',
  'campus_ops.manage',
]

const ROLE_PERMISSIONS: Record<InstitutionRole, Permission[]> = {
  super_admin: [
    'platform.institutions.manage',
    'platform.monitoring.view',
    'platform.settings.manage',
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
    'audit.view',
    'students.read',
    'teachers.read',
    'admissions.read',
    'admissions.review',
    'notices.read',
    'notices.manage',
    'notices.class_announce',
    'reports.institutional',
    'finance.read',
    'finance.reports',
    'payroll.read',
    'attendance.read',
    'timetable.read',
    'exams.read',
    'exams.publish',
    'assignments.read',
    'scholarship.evaluate',
    'library.read',
    'groups.read',
    'messaging.teacher_parent',
    'messaging.directory',
  ],
  academic_coordinator: [
    'students.read',
    'students.write',
    'teachers.read',
    'classes.manage',
    'sessions.manage',
    'notices.read',
    'notices.class_announce',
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
    'messaging.directory',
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
    'messaging.directory',
  ],
  hr_manager: [
    'teachers.read',
    'teachers.write',
    'notices.read',
    'payroll.read',
    'payroll.manage',
    'reports.institutional',
    'messaging.directory',
  ],
  admission_officer: [
    'students.read',
    'admissions.read',
    'admissions.review',
    'admissions.convert',
    'notices.read',
    'reports.institutional',
    'messaging.directory',
  ],
  staff: [
    'students.read',
    'students.write',
    'admissions.read',
    'notices.read',
    'attendance.read',
    'attendance.mark',
    'timetable.read',
    'timetable.manage',
    'campus_ops.manage',
    'reports.institutional',
    'messaging.directory',
  ],
  librarian: [
    'students.read',
    'teachers.read',
    'notices.read',
    'library.read',
    'library.manage',
    'messaging.directory',
  ],
  teacher: [
    'students.read',
    'teachers.read',
    'notices.read',
    'notices.class_announce',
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
    'messaging.directory',
  ],
  receptionist: [
    'students.read',
    'admissions.read',
    'notices.read',
    'timetable.read',
    'messaging.directory',
  ],
  parent: [
    'notices.read',
    'timetable.read',
    'exams.read',
    'assignments.read',
    'messaging.teacher_parent',
    'messaging.directory',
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
