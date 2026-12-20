export const PERMISSION_MODULES = [
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'students', label: 'Student Management' },
  { key: 'parents', label: 'Parent Management' },
  { key: 'teachers', label: 'Teacher Management' },
  { key: 'attendance', label: 'Attendance' },
  { key: 'timetable', label: 'Timetable' },
  { key: 'assignments', label: 'Assignments' },
  { key: 'examinations', label: 'Examinations' },
  { key: 'results', label: 'Results & Marksheets' },
  { key: 'admissions', label: 'Admissions' },
  { key: 'fees', label: 'Fees' },
  { key: 'payments', label: 'Payments' },
  { key: 'accounting', label: 'Accounting' },
  { key: 'payroll', label: 'Payroll' },
  { key: 'hr', label: 'Human Resources' },
  { key: 'library', label: 'Library' },
  { key: 'notices', label: 'Notices & Circulars' },
  { key: 'messaging', label: 'Messaging' },
  { key: 'study_groups', label: 'Study Groups' },
  { key: 'live_classes', label: 'Live Classes' },
  { key: 'reports', label: 'Reports & Exports' },
  { key: 'settings', label: 'Institutional Settings' },
  { key: 'users', label: 'User & Role Management' },
] as const

export type PermissionModuleKey = (typeof PERMISSION_MODULES)[number]['key']

export const PERMISSION_ACTIONS = [
  'view',
  'create',
  'edit',
  'delete',
  'approve',
  'publish',
  'export',
  'manage',
] as const

export type PermissionActionKey = (typeof PERMISSION_ACTIONS)[number]

export const DATA_SCOPES = ['own', 'assigned', 'department', 'class', 'institution'] as const
export type DataScope = (typeof DATA_SCOPES)[number]

export type ModulePermissionGrant = {
  module_key: PermissionModuleKey
  can_view: boolean
  can_create: boolean
  can_edit: boolean
  can_delete: boolean
  can_approve: boolean
  can_publish: boolean
  can_export: boolean
  can_manage: boolean
  data_scope: DataScope
}

export type RoleTemplateDef = {
  key: string
  name: string
  baseRole: string
  description: string
  grants: Partial<Record<PermissionModuleKey, Partial<Omit<ModulePermissionGrant, 'module_key'>>>>
}

export const ROLE_TEMPLATES: RoleTemplateDef[] = [
  {
    key: 'academic_coordinator',
    name: 'Academic Coordinator',
    baseRole: 'academic_coordinator',
    description: 'Oversees timetable, curriculum, attendance, exams, assignments, and live classes.',
    grants: {
      dashboard: { can_view: true, data_scope: 'institution' },
      students: { can_view: true, can_edit: true, data_scope: 'institution' },
      teachers: { can_view: true, data_scope: 'institution' },
      attendance: { can_view: true, can_create: true, can_edit: true, can_approve: true, can_export: true, data_scope: 'institution' },
      timetable: { can_view: true, can_create: true, can_edit: true, can_publish: true, can_manage: true, data_scope: 'institution' },
      assignments: { can_view: true, can_create: true, can_edit: true, can_manage: true, data_scope: 'institution' },
      examinations: { can_view: true, can_create: true, can_edit: true, can_manage: true, data_scope: 'institution' },
      results: { can_view: true, can_approve: true, can_publish: true, can_export: true, data_scope: 'institution' },
      live_classes: { can_view: true, can_create: true, can_edit: true, can_manage: true, data_scope: 'institution' },
      study_groups: { can_view: true, can_create: true, can_manage: true, data_scope: 'institution' },
      notices: { can_view: true, can_create: true, can_publish: true, data_scope: 'institution' },
      messaging: { can_view: true, can_create: true, data_scope: 'institution' },
      reports: { can_view: true, can_export: true, data_scope: 'institution' },
    },
  },
  {
    key: 'examination_controller',
    name: 'Examination Controller',
    baseRole: 'academic_coordinator',
    description: 'Full control over examinations, marks entry, result approval, publication, and marksheets. Zero finance/HR access.',
    grants: {
      dashboard: { can_view: true, data_scope: 'institution' },
      students: { can_view: true, data_scope: 'institution' },
      examinations: { can_view: true, can_create: true, can_edit: true, can_delete: true, can_manage: true, data_scope: 'institution' },
      results: { can_view: true, can_create: true, can_edit: true, can_approve: true, can_publish: true, can_export: true, data_scope: 'institution' },
      timetable: { can_view: true, data_scope: 'institution' },
      reports: { can_view: true, can_export: true, data_scope: 'institution' },
    },
  },
  {
    key: 'department_head',
    name: 'Department Head',
    baseRole: 'academic_coordinator',
    description: 'Manages teachers, schedules, attendance, and academic performance within assigned department.',
    grants: {
      dashboard: { can_view: true, data_scope: 'department' },
      students: { can_view: true, data_scope: 'department' },
      teachers: { can_view: true, data_scope: 'department' },
      attendance: { can_view: true, can_approve: true, can_export: true, data_scope: 'department' },
      timetable: { can_view: true, can_create: true, can_edit: true, data_scope: 'department' },
      assignments: { can_view: true, data_scope: 'department' },
      live_classes: { can_view: true, can_create: true, data_scope: 'department' },
      messaging: { can_view: true, can_create: true, data_scope: 'department' },
      reports: { can_view: true, can_export: true, data_scope: 'department' },
    },
  },
  {
    key: 'accounts_assistant',
    name: 'Accounts Assistant',
    baseRole: 'accountant',
    description: 'Prepares invoices and records receipts without reversal/payroll execution unless explicitly granted.',
    grants: {
      dashboard: { can_view: true, data_scope: 'institution' },
      students: { can_view: true, data_scope: 'institution' },
      fees: { can_view: true, can_create: true, can_edit: true, data_scope: 'institution' },
      payments: { can_view: true, can_create: true, can_export: true, data_scope: 'institution' },
      messaging: { can_view: true, can_create: true, data_scope: 'department' },
      reports: { can_view: true, can_export: true, data_scope: 'institution' },
    },
  },
  {
    key: 'hr_assistant',
    name: 'HR Assistant',
    baseRole: 'hr_manager',
    description: 'Manages employee records and leave requests without payroll disbursement authority.',
    grants: {
      dashboard: { can_view: true, data_scope: 'institution' },
      teachers: { can_view: true, can_create: true, can_edit: true, data_scope: 'institution' },
      hr: { can_view: true, can_create: true, can_edit: true, can_approve: true, data_scope: 'institution' },
      reports: { can_view: true, can_export: true, data_scope: 'institution' },
      messaging: { can_view: true, can_create: true, data_scope: 'department' },
    },
  },
  {
    key: 'library_assistant',
    name: 'Library Assistant',
    baseRole: 'librarian',
    description: 'Handles catalog maintenance, issuing, returns, and overdue tracking.',
    grants: {
      dashboard: { can_view: true, data_scope: 'institution' },
      students: { can_view: true, data_scope: 'institution' },
      library: { can_view: true, can_create: true, can_edit: true, can_manage: true, data_scope: 'institution' },
      notices: { can_view: true, data_scope: 'institution' },
    },
  },
  {
    key: 'admission_assistant',
    name: 'Admission Assistant',
    baseRole: 'admission_officer',
    description: 'Reviews applications, verifies documents, and supports applicant onboarding.',
    grants: {
      dashboard: { can_view: true, data_scope: 'institution' },
      admissions: { can_view: true, can_create: true, can_edit: true, data_scope: 'institution' },
      students: { can_view: true, can_create: true, data_scope: 'institution' },
      messaging: { can_view: true, can_create: true, data_scope: 'department' },
    },
  },
  {
    key: 'transport_manager',
    name: 'Transport Manager',
    baseRole: 'staff',
    description: 'Coordinates institutional fleet routes, stops, and student transport riders.',
    grants: {
      dashboard: { can_view: true, data_scope: 'institution' },
      students: { can_view: true, data_scope: 'institution' },
      notices: { can_view: true, data_scope: 'institution' },
      reports: { can_view: true, can_export: true, data_scope: 'department' },
    },
  },
  {
    key: 'hostel_manager',
    name: 'Hostel Manager',
    baseRole: 'staff',
    description: 'Manages residence rooms, bed allocations, and student check-ins.',
    grants: {
      dashboard: { can_view: true, data_scope: 'institution' },
      students: { can_view: true, data_scope: 'institution' },
      notices: { can_view: true, data_scope: 'institution' },
      reports: { can_view: true, can_export: true, data_scope: 'department' },
    },
  },
  {
    key: 'it_administrator',
    name: 'IT Administrator',
    baseRole: 'staff',
    description: 'Supports user onboarding, institutional settings, and live classroom configuration.',
    grants: {
      dashboard: { can_view: true, data_scope: 'institution' },
      users: { can_view: true, can_create: true, can_edit: true, data_scope: 'institution' },
      live_classes: { can_view: true, can_manage: true, data_scope: 'institution' },
      settings: { can_view: true, can_edit: true, data_scope: 'institution' },
      reports: { can_view: true, data_scope: 'institution' },
    },
  },
]

export function expandTemplatePermissions(templateKey: string): ModulePermissionGrant[] {
  const tpl = ROLE_TEMPLATES.find(t => t.key === templateKey)
  return PERMISSION_MODULES.map(mod => {
    const g = tpl?.grants[mod.key]
    return {
      module_key: mod.key,
      can_view: Boolean(g?.can_view),
      can_create: Boolean(g?.can_create),
      can_edit: Boolean(g?.can_edit),
      can_delete: Boolean(g?.can_delete),
      can_approve: Boolean(g?.can_approve),
      can_publish: Boolean(g?.can_publish),
      can_export: Boolean(g?.can_export),
      can_manage: Boolean(g?.can_manage),
      data_scope: g?.data_scope ?? 'assigned',
    }
  })
}

/**
 * Safety invariant: An institution administrator cannot grant platform-level permissions,
 * and non-super-admins cannot grant institutional ownership/user-management escalation
 * beyond their own authority.
 */
export function validateCustomRoleGrantSafety(params: {
  actorRole: string
  actorUserId: string
  targetUserId?: string | null
  permissions: ModulePermissionGrant[]
}): { safe: true } | { safe: false; reason: string } {
  const { actorRole, actorUserId, targetUserId, permissions } = params

  if (!['super_admin', 'admin'].includes(actorRole)) {
    return { safe: false, reason: 'Only an authorized Institution Administrator or Super Admin may configure custom roles.' }
  }

  if (targetUserId && targetUserId === actorUserId && actorRole !== 'super_admin') {
    return { safe: false, reason: 'You cannot assign or escalate permissions on your own account.' }
  }

  for (const p of permissions) {
    if (!PERMISSION_MODULES.some(m => m.key === p.module_key)) {
      return { safe: false, reason: `Unknown permission module: ${p.module_key}` }
    }
    if (!DATA_SCOPES.includes(p.data_scope)) {
      return { safe: false, reason: `Invalid data scope: ${p.data_scope}` }
    }
    // Non-super-admin cannot grant unrestricted settings.manage + users.manage combos to arbitrary custom roles
    if (
      actorRole !== 'super_admin' &&
      p.module_key === 'users' &&
      p.can_delete
    ) {
      return { safe: false, reason: 'Deleting administrator/user accounts requires Super Admin governance.' }
    }
  }

  return { safe: true }
}

export function slugifyRoleName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48)
}
