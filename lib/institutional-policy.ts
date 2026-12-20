export type DepartmentType =
  | 'academic'
  | 'accounts'
  | 'admissions'
  | 'hr'
  | 'library'
  | 'administration'
  | 'other'

export type NoticeKind = 'official' | 'class_announcement'
export type NoticeStatus = 'draft' | 'in_review' | 'published' | 'expired' | 'archived'
export type NoticeCategory =
  | 'academic'
  | 'exam'
  | 'finance'
  | 'admissions'
  | 'staff'
  | 'administration'
  | 'general'
  | 'emergency'
  | 'event'
export type NoticePriority = 'normal' | 'important' | 'urgent'

export type CommunicationConfig = {
  parents_can_message_assigned_teachers: boolean
  teachers_can_message_verified_parents: boolean
  parents_can_message_coordinators: boolean
  parents_can_message_accounts: boolean
  parents_can_message_admissions: boolean
  parents_can_message_admin: boolean
  teachers_can_message_peers: boolean
  teachers_can_message_accounts: boolean
  teachers_can_message_hr: boolean
  teachers_can_message_admin: boolean
  students_can_access_approved_groups: boolean
  students_private_dm_disabled: boolean
}

export type NoticeConfig = {
  official_publishers: string[]
  principal_can_publish: boolean
  require_approval: boolean
  allow_teacher_class_announcements: boolean
  show_expired_to_admins: boolean
}

export type AttendanceConfig = {
  min_attendance_pct: number
  late_grace_minutes: number
  auto_alert_below_pct: number
  allow_teacher_backdate_days: number
}

export type ExamConfig = {
  require_principal_publish: boolean
  show_gpa: boolean
  show_rank: boolean
  allow_recheck_requests: boolean
}

export type GroupConfig = {
  require_teacher_approval: boolean
  allow_student_attachments: boolean
  allow_student_posts: boolean
  default_invite_expiry_hours: number
}

export const DEFAULT_COMMUNICATION_CONFIG: CommunicationConfig = {
  parents_can_message_assigned_teachers: true,
  teachers_can_message_verified_parents: true,
  parents_can_message_coordinators: true,
  parents_can_message_accounts: true,
  parents_can_message_admissions: true,
  parents_can_message_admin: true,
  teachers_can_message_peers: true,
  teachers_can_message_accounts: true,
  teachers_can_message_hr: true,
  teachers_can_message_admin: true,
  students_can_access_approved_groups: true,
  students_private_dm_disabled: true,
}

export const DEFAULT_NOTICE_CONFIG: NoticeConfig = {
  official_publishers: ['admin'],
  principal_can_publish: true,
  require_approval: false,
  allow_teacher_class_announcements: true,
  show_expired_to_admins: true,
}

export const DEFAULT_ATTENDANCE_CONFIG: AttendanceConfig = {
  min_attendance_pct: 75,
  late_grace_minutes: 10,
  auto_alert_below_pct: 75,
  allow_teacher_backdate_days: 2,
}

export const DEFAULT_EXAM_CONFIG: ExamConfig = {
  require_principal_publish: false,
  show_gpa: true,
  show_rank: false,
  allow_recheck_requests: true,
}

export const DEFAULT_GROUP_CONFIG: GroupConfig = {
  require_teacher_approval: true,
  allow_student_attachments: true,
  allow_student_posts: true,
  default_invite_expiry_hours: 72,
}

export function mergeCommunicationConfig(raw?: Partial<CommunicationConfig> | null): CommunicationConfig {
  return {
    ...DEFAULT_COMMUNICATION_CONFIG,
    ...(raw && typeof raw === 'object' ? raw : {}),
    // Security invariant: students can NEVER get private DMs enabled via institutional config
    students_private_dm_disabled: true,
  }
}

export function mergeNoticeConfig(raw?: Partial<NoticeConfig> | null): NoticeConfig {
  const base = {
    ...DEFAULT_NOTICE_CONFIG,
    ...(raw && typeof raw === 'object' ? raw : {}),
  }
  const safePublishers = Array.isArray(base.official_publishers)
    ? Array.from(
        new Set(
          base.official_publishers.filter(r =>
            ['admin', 'principal', 'academic_coordinator', 'hr_manager', 'accountant', 'admission_officer', 'librarian'].includes(r)
          )
        )
      )
    : ['admin']
  if (!safePublishers.includes('admin')) safePublishers.push('admin')
  return {
    ...base,
    official_publishers: safePublishers,
  }
}

export function mergeAttendanceConfig(raw?: Partial<AttendanceConfig> | null): AttendanceConfig {
  return { ...DEFAULT_ATTENDANCE_CONFIG, ...(raw && typeof raw === 'object' ? raw : {}) }
}

export function mergeExamConfig(raw?: Partial<ExamConfig> | null): ExamConfig {
  return { ...DEFAULT_EXAM_CONFIG, ...(raw && typeof raw === 'object' ? raw : {}) }
}

export function mergeGroupConfig(raw?: Partial<GroupConfig> | null): GroupConfig {
  return { ...DEFAULT_GROUP_CONFIG, ...(raw && typeof raw === 'object' ? raw : {}) }
}

export function canPublishOfficialNotice(
  role: string | null | undefined,
  noticeConfig?: Partial<NoticeConfig> | null
): boolean {
  if (!role) return false
  if (role === 'super_admin' || role === 'admin') return true
  const cfg = mergeNoticeConfig(noticeConfig)
  if (role === 'principal') return cfg.principal_can_publish !== false
  // Other roles only if explicitly granted by the institution administrator
  if (['student', 'parent', 'receptionist'].includes(role)) return false
  return cfg.official_publishers.includes(role)
}

export function canCreateClassAnnouncement(
  role: string | null | undefined,
  noticeConfig?: Partial<NoticeConfig> | null
): boolean {
  if (!role) return false
  if (['super_admin', 'admin', 'principal', 'academic_coordinator'].includes(role)) return true
  if (role === 'teacher') {
    const cfg = mergeNoticeConfig(noticeConfig)
    return cfg.allow_teacher_class_announcements !== false
  }
  return false
}

export const CONCERN_TEMPLATES = [
  {
    id: 'Attendance Concern',
    label: 'Attendance Concern',
    severity: 'high' as const,
    template: (studentName: string) =>
      `Dear Guardian, ${studentName}'s attendance has fallen below the expected institutional threshold. Please help ensure regular class attendance and let us know if support is needed.`,
  },
  {
    id: 'Academic Performance',
    label: 'Academic Performance',
    severity: 'normal' as const,
    template: (studentName: string) =>
      `Dear Guardian, we noticed ${studentName} needs additional support based on recent academic assessments. Let us coordinate a study plan together.`,
  },
  {
    id: 'Assignment Pending',
    label: 'Assignment Pending',
    severity: 'normal' as const,
    template: (studentName: string) =>
      `Dear Guardian, ${studentName} has pending assignment submissions past or approaching the deadline. Please encourage timely completion.`,
  },
  {
    id: 'Behavioural Concern',
    label: 'Behavioural Concern',
    severity: 'high' as const,
    template: (studentName: string) =>
      `Dear Guardian, I would like to respectfully discuss a recent classroom conduct matter involving ${studentName} so we can support positive progress together.`,
  },
  {
    id: 'Examination Preparation',
    label: 'Examination Preparation',
    severity: 'normal' as const,
    template: (studentName: string) =>
      `Dear Guardian, upcoming examinations are approaching. Here is an update regarding ${studentName}'s preparation and recommended revision areas.`,
  },
  {
    id: 'General Communication',
    label: 'General Communication',
    severity: 'low' as const,
    template: (studentName: string) =>
      `Dear Guardian, I am reaching out regarding ${studentName}. Please reply here at your convenience.`,
  },
] as const

export type NoticeAudienceCheckInput = {
  notice_kind?: string | null
  status?: string | null
  category?: string | null
  target_audience?: string | null
  target_audiences?: string[] | null
  target_class_id?: string | null
  target_section_id?: string | null
  department_id?: string | null
  publish_at?: string | null
  expires_at?: string | null
  created_by?: string | null
}

export type NoticeViewerContext = {
  role: string | null
  userId?: string | null
  noticeConfig?: Partial<NoticeConfig> | null
  /** Class IDs relevant to the viewer (student's own class, parent's linked children's classes, teacher's assigned classes) */
  classIds?: string[]
  /** Section IDs relevant to the viewer */
  sectionIds?: string[]
  /** Department IDs the viewer belongs to */
  departmentIds?: string[]
  nowIso?: string
}

export function normalizeNoticeAudiences(notice: NoticeAudienceCheckInput): string[] {
  const fromArr = Array.isArray(notice.target_audiences) ? notice.target_audiences.filter(Boolean) : []
  if (fromArr.length > 0) return fromArr.map(a => a.toLowerCase())
  const single = (notice.target_audience || 'all').toLowerCase()
  return [single]
}

export function isNoticeVisibleToUser(notice: NoticeAudienceCheckInput, ctx: NoticeViewerContext): boolean {
  const role = ctx.role
  if (!role) return false

  const isPublisher = canPublishOfficialNotice(role, ctx.noticeConfig)
  const isOwner = Boolean(ctx.userId && notice.created_by && notice.created_by === ctx.userId)
  const isExecutive = role === 'super_admin' || role === 'admin' || role === 'principal'

  // Draft / in_review / archived only visible to publishers or owner
  if (notice.status && notice.status !== 'published') {
    return isPublisher || isOwner
  }

  // Schedule & expiry window
  const nowMs = ctx.nowIso ? Date.parse(ctx.nowIso) : Date.now()
  if (notice.publish_at && Date.parse(notice.publish_at) > nowMs && !isPublisher && !isOwner) {
    return false
  }
  if (notice.expires_at && Date.parse(notice.expires_at) <= nowMs && !isPublisher && !isOwner) {
    return false
  }

  // Executive & official publishers see all published notices
  if (isExecutive || isPublisher || isOwner) return true

  const audiences = normalizeNoticeAudiences(notice)

  // All-users institutional circulars
  const matchesAll = audiences.some(a => a === 'all' || a === 'all_users' || a === 'everyone')

  // Role-specific audience matching
  const roleAudienceMap: Record<string, string[]> = {
    student: ['students', 'student', 'academic'],
    parent: ['parents', 'parent', 'guardians', 'guardian'],
    teacher: ['teachers', 'teacher', 'faculty', 'staff'],
    accountant: ['accounts', 'accountant', 'finance', 'staff'],
    hr_manager: ['hr', 'staff', 'administration'],
    admission_officer: ['admissions', 'admission', 'staff', 'administration'],
    librarian: ['library', 'librarian', 'staff'],
    staff: ['staff', 'administration'],
    academic_coordinator: ['coordinators', 'teachers', 'faculty', 'staff', 'academic', 'students'],
    receptionist: ['staff', 'administration', 'admissions'],
  }

  const allowedTags = roleAudienceMap[role] ?? []
  const matchesRole = matchesAll || audiences.some(a => allowedTags.includes(a))

  // Department-targeted notice check
  const hasDeptAudience = audiences.some(a => a.startsWith('department:'))
  const matchesDept =
    !notice.department_id && !hasDeptAudience
      ? true
      : Boolean(
          (notice.department_id && (ctx.departmentIds ?? []).includes(notice.department_id)) ||
            (ctx.departmentIds ?? []).some(id => audiences.includes(`department:${id.toLowerCase()}`))
        )

  // Class/section-targeted notice check (applies primarily to students, parents, and teachers)
  const needsClassMatch = Boolean(notice.target_class_id)
  const classIds = ctx.classIds ?? []
  const sectionIds = ctx.sectionIds ?? []
  const matchesClass = !needsClassMatch
    ? true
    : ['student', 'parent', 'teacher'].includes(role)
      ? classIds.includes(notice.target_class_id!) &&
        (!notice.target_section_id || sectionIds.length === 0 || sectionIds.includes(notice.target_section_id))
      : role === 'academic_coordinator'

  // Additional category-based safety guard per role (Part 6)
  if (!matchesRole) {
    // Allow parents to read finance circulars addressed to all or parents
    if (role === 'parent' && notice.category === 'finance' && matchesAll) return matchesClass
    return false
  }

  if (hasDeptAudience || notice.department_id) {
    // Allow targeted department notices if user is in that department or audience explicitly names their role
    if (!matchesDept && !matchesAll && !audiences.some(a => allowedTags.includes(a) && a !== 'staff')) {
      return false
    }
  }

  return matchesClass
}

export type MinimalAssignment = {
  id: string
  teacher_id: string
  class_id: string
  academic_year_id: string
  section_id: string | null
  subject_id?: string
  is_class_teacher?: boolean | null
  active?: boolean | null
  effective_from?: string | null
  effective_to?: string | null
}

export type MinimalStaff = {
  id: string
  user_id?: string | null
  full_name: string
  employee_type: string
  employment_status: string
  department?: string | null
  job_title?: string | null
  phone?: string | null
  share_contact_phone?: boolean | null
  availability_status?: string | null
  photo_file_id?: string | null
}

export type MinimalStudent = {
  id: string
  full_name: string
  admission_number?: string
  program?: string
  class_id?: string | null
  section_id?: string | null
  active?: boolean
}

export type ResolvedTeacherContact = {
  staffId: string
  userId: string
  fullName: string
  designation: string
  department: string | null
  subjectNames: string[]
  isClassTeacher: boolean
  assignedClassName: string
  availabilityStatus: string
  /** ONLY populated when institution permits sharing contact phone AND a verified number exists */
  callablePhone: string | null
  photoFileId: string | null
}

export function isAssignmentCurrentlyActive(
  a: { active?: boolean | null; effective_from?: string | null; effective_to?: string | null },
  todayIso?: string
): boolean {
  if (a.active === false) return false
  const today = (todayIso ?? new Date().toISOString()).slice(0, 10)
  if (a.effective_from && a.effective_from.slice(0, 10) > today) return false
  if (a.effective_to && a.effective_to.slice(0, 10) < today) return false
  return true
}

/**
 * Pure relationship resolver for Parent -> Child -> Assigned Teachers.
 * NEVER returns unrelated teachers, inactive teachers, or parents.
 */
export function resolveTeachersForStudent(params: {
  student: MinimalStudent | null
  classAssignments: MinimalAssignment[]
  subjectAssignments: MinimalAssignment[]
  staff: MinimalStaff[]
  classes: { id: string; name: string }[]
  sections: { id: string; code: string }[]
  subjects: { id: string; name: string; code?: string }[]
  todayIso?: string
}): ResolvedTeacherContact[] {
  const { student, classAssignments, subjectAssignments, staff, classes, sections, subjects, todayIso } = params
  if (!student || !student.class_id) return []

  const cls = classes.find(c => c.id === student.class_id)
  const sec = student.section_id ? sections.find(s => s.id === student.section_id) : null
  const assignedClassName = cls
    ? `${cls.name}${sec ? ` · Sec ${sec.code}` : ''}`
    : student.program || 'Assigned Class'

  const byStaffId = new Map<string, ResolvedTeacherContact>()

  const upsert = (stf: MinimalStaff, subjectName: string | null, isClassTeacher: boolean) => {
    if (!stf.user_id || stf.employee_type !== 'teacher' || stf.employment_status !== 'active') return
    const existing = byStaffId.get(stf.id)
    const callablePhone =
      stf.share_contact_phone && stf.phone && /^\+?[\d\s\-()]{7,20}$/.test(stf.phone.trim())
        ? stf.phone.trim()
        : null
    if (existing) {
      if (subjectName && !existing.subjectNames.includes(subjectName)) {
        existing.subjectNames.push(subjectName)
      }
      if (isClassTeacher) existing.isClassTeacher = true
      return
    }
    byStaffId.set(stf.id, {
      staffId: stf.id,
      userId: stf.user_id,
      fullName: stf.full_name,
      designation: stf.job_title || (isClassTeacher ? 'Class Teacher' : 'Subject Teacher'),
      department: stf.department ?? null,
      subjectNames: subjectName ? [subjectName] : [],
      isClassTeacher,
      assignedClassName,
      availabilityStatus: stf.availability_status || 'available',
      callablePhone,
      photoFileId: stf.photo_file_id ?? null,
    })
  }

  for (const a of classAssignments) {
    if (!isAssignmentCurrentlyActive(a, todayIso)) continue
    if (a.class_id !== student.class_id) continue
    if (a.section_id && a.section_id !== student.section_id) continue
    const stf = staff.find(s => s.id === a.teacher_id)
    if (stf) upsert(stf, null, a.is_class_teacher !== false)
  }

  for (const a of subjectAssignments) {
    if (!isAssignmentCurrentlyActive(a, todayIso)) continue
    if (a.class_id !== student.class_id) continue
    if (a.section_id && a.section_id !== student.section_id) continue
    const stf = staff.find(s => s.id === a.teacher_id)
    if (!stf) continue
    const sub = a.subject_id ? subjects.find(s => s.id === a.subject_id) : null
    upsert(stf, sub ? sub.name : 'Assigned Subject', false)
  }

  return Array.from(byStaffId.values()).sort((a, b) => {
    if (a.isClassTeacher !== b.isClassTeacher) return a.isClassTeacher ? -1 : 1
    return a.fullName.localeCompare(b.fullName)
  })
}

/**
 * Pure relationship resolver for Teacher -> Assigned Student -> Verified Non-Revoked Guardians.
 * NEVER returns unrelated or revoked guardians.
 */
export function resolveVerifiedGuardiansForStudent<
  G extends { id: string; user_id: string | null; verified_at: string | null },
  L extends { student_id: string; guardian_id: string; verified_at: string | null; revoked_at?: string | null },
>(studentId: string, guardians: G[], links: L[]): G[] {
  if (!studentId) return []
  const allowedIds = new Set(
    links
      .filter(l => l.student_id === studentId && Boolean(l.verified_at) && !l.revoked_at)
      .map(l => l.guardian_id)
  )
  return guardians.filter(g => Boolean(g.user_id) && Boolean(g.verified_at) && allowedIds.has(g.id))
}

/**
 * Determine which institutional departments a role is permitted to contact.
 */
export function isDepartmentContactableByRole(
  role: string | null | undefined,
  deptType: DepartmentType,
  deptFlags: { is_contactable_by_parents?: boolean; is_contactable_by_teachers?: boolean; is_contactable_by_students?: boolean },
  commConfig?: Partial<CommunicationConfig> | null
): boolean {
  if (!role) return false
  if (role === 'student') return false // Students cannot open private departmental DMs
  if (['super_admin', 'admin', 'principal'].includes(role)) return true

  const cfg = mergeCommunicationConfig(commConfig)

  if (role === 'parent') {
    if (deptType === 'accounts') return cfg.parents_can_message_accounts && deptFlags.is_contactable_by_parents !== false
    if (deptType === 'admissions') return cfg.parents_can_message_admissions && deptFlags.is_contactable_by_parents !== false
    if (deptType === 'administration') return cfg.parents_can_message_admin && deptFlags.is_contactable_by_parents !== false
    if (deptType === 'academic') return cfg.parents_can_message_coordinators && Boolean(deptFlags.is_contactable_by_parents)
    return Boolean(deptFlags.is_contactable_by_parents)
  }

  if (role === 'teacher') {
    if (deptType === 'accounts') return cfg.teachers_can_message_accounts && deptFlags.is_contactable_by_teachers !== false
    if (deptType === 'hr') return cfg.teachers_can_message_hr && deptFlags.is_contactable_by_teachers !== false
    if (deptType === 'administration') return cfg.teachers_can_message_admin && deptFlags.is_contactable_by_teachers !== false
    return deptFlags.is_contactable_by_teachers !== false
  }

  // Other staff roles (accountant, hr_manager, admission_officer, librarian, staff, academic_coordinator, receptionist)
  return true
}

export function buildTelHref(phone: string | null | undefined): string | null {
  if (!phone) return null
  const cleaned = phone.replace(/[^\d+]/g, '')
  if (cleaned.length < 7 || cleaned.length > 16) return null
  return `tel:${cleaned}`
}

export function formatFileSize(bytes: number | null | undefined): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export const NOTICE_CATEGORY_OPTIONS: { value: NoticeCategory; label: string }[] = [
  { value: 'academic', label: 'Academic' },
  { value: 'exam', label: 'Examination' },
  { value: 'finance', label: 'Finance' },
  { value: 'admissions', label: 'Admissions' },
  { value: 'staff', label: 'Staff' },
  { value: 'administration', label: 'Administration' },
  { value: 'general', label: 'General' },
  { value: 'emergency', label: 'Emergency' },
]

export const NOTICE_AUDIENCE_OPTIONS: { value: string; label: string }[] = [
  { value: 'all', label: 'All Institutional Users' },
  { value: 'students', label: 'Students' },
  { value: 'parents', label: 'Parents / Guardians' },
  { value: 'teachers', label: 'Teachers' },
  { value: 'staff', label: 'Staff' },
  { value: 'accounts', label: 'Accounts Department' },
]
