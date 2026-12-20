'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Building2,
  Check,
  Lock,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react'
import {
  assignStaffToDepartment,
  linkExistingGuardianToStudent,
  removeStaffFromDepartment,
  removeTeacherAssignment,
  revokeGuardianRelationship,
  saveCommunicationPolicy,
  saveDepartment,
  saveNoticePolicy,
  saveOperationalPolicies,
  saveTeacherAssignment,
  setPrimaryGuardian,
  updateGuardianAccessScope,
  updateStaffDirectorySettings,
  verifyGuardianRelationship,
} from '@/app/relationship-actions'
import {
  mergeAttendanceConfig,
  mergeCommunicationConfig,
  mergeExamConfig,
  mergeGroupConfig,
  mergeNoticeConfig,
  type AttendanceConfig,
  type CommunicationConfig,
  type ExamConfig,
  type GroupConfig,
  type NoticeConfig,
} from '@/lib/institutional-policy'
import type {
  DepartmentRecord,
  GuardianVerificationLog,
  StaffDepartmentAssignment,
} from '@/lib/erp-types'
import type {
  AcademicClass,
  AcademicYear,
  Assignment,
  Guardian,
  GuardianLink,
  Program,
  Section,
  Semester,
  StudentProfile,
  Subject,
} from '@/components/foundation-workspace'
import type { StaffMember } from '@/components/staff-workspace'
import { PastelBadge } from '@/components/ui/workspace-primitives'

export function EnhancedTeacherAssignmentsPanel({
  institutionId,
  staff,
  years,
  programs,
  semesters,
  classes,
  sections,
  subjects,
  departments,
  classAssignments,
  subjectAssignments,
  onNotify,
}: {
  institutionId: string
  staff: (StaffMember & { user_id?: string | null; share_contact_phone?: boolean | null; availability_status?: string | null })[]
  years: AcademicYear[]
  programs: Program[]
  semesters: Semester[]
  classes: AcademicClass[]
  sections: Section[]
  subjects: Subject[]
  departments: DepartmentRecord[]
  classAssignments: (Assignment & { is_class_teacher?: boolean | null; effective_from?: string | null; effective_to?: string | null; active?: boolean | null })[]
  subjectAssignments: (Assignment & { effective_from?: string | null; effective_to?: string | null; active?: boolean | null })[]
  onNotify: (msg: string, tone: 'success' | 'error') => void
}) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [clsClassId, setClsClassId] = useState('')
  const [subClassId, setSubClassId] = useState('')
  const teacherOptions = staff.filter(p => p.employee_type === 'teacher' && p.employment_status === 'active')

  const classLabel = (c: AcademicClass) =>
    `${programs.find(p => p.id === c.program_id)?.name ?? 'Program'} · ${c.name}`
  const yearLabel = (id: string) => years.find(y => y.id === id)?.name ?? 'Academic Year'

  async function handleAssign(e: React.FormEvent<HTMLFormElement>, kind: 'class' | 'subject') {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    const res = await saveTeacherAssignment(institutionId, kind, null, new FormData(e.currentTarget))
    setBusy(false)
    if (res.error) onNotify(res.error, 'error')
    else {
      onNotify(res.message || 'Assignment saved.', 'success')
      router.refresh()
    }
  }

  async function handleRemove(kind: 'class' | 'subject', id: string) {
    if (busy || !window.confirm('End this active teacher assignment? Historical records remain preserved.')) return
    setBusy(true)
    const res = await removeTeacherAssignment(institutionId, kind, id)
    setBusy(false)
    if (res.error) onNotify(res.error, 'error')
    else {
      onNotify('Assignment ended.', 'success')
      router.refresh()
    }
  }

  return (
    <div className="foundation-content">
      <section className="panel foundation-panel">
        <div className="panel-heading">
          <div>
            <h2>Class Teacher &amp; Cohort Assignments</h2>
            <p>Designate class teachers and manage effective dates. Changes propagate instantly to teacher, student, and parent workspaces.</p>
          </div>
          <Users size={18} />
        </div>
        <form className="foundation-inline-form" onSubmit={e => handleAssign(e, 'class')}>
          <label>
            Teacher
            <select name="teacherId" required defaultValue="">
              <option value="" disabled>Select teacher</option>
              {teacherOptions.map(t => (
                <option key={t.id} value={t.id}>{t.full_name} · {t.employee_number}</option>
              ))}
            </select>
          </label>
          <label>
            Academic Year
            <select name="academicYearId" required defaultValue={years.find(y => y.is_current)?.id ?? ''}>
              <option value="" disabled>Select year</option>
              {years.filter(y => !y.archived_at).map(y => (
                <option key={y.id} value={y.id}>{y.name}</option>
              ))}
            </select>
          </label>
          <label>
            Department
            <select name="departmentId" defaultValue="">
              <option value="">Optional</option>
              {departments.map(d => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          </label>
          <label>
            Class
            <select name="classId" required value={clsClassId} onChange={e => setClsClassId(e.target.value)}>
              <option value="" disabled>Select class</option>
              {classes.map(c => (
                <option key={c.id} value={c.id}>{classLabel(c)}</option>
              ))}
            </select>
          </label>
          <label>
            Section
            <select name="sectionId" defaultValue="">
              <option value="">All sections</option>
              {sections.filter(s => !clsClassId || s.class_id === clsClassId).map(s => (
                <option key={s.id} value={s.id}>Section {s.code}</option>
              ))}
            </select>
          </label>
          <label>
            Effective From
            <input name="effectiveFrom" type="date" />
          </label>
          <label>
            Effective To
            <input name="effectiveTo" type="date" />
          </label>
          <label className="foundation-check">
            <input type="checkbox" name="isClassTeacher" defaultChecked /> Class Teacher
          </label>
          <button type="submit" className="primary-button" disabled={busy}>
            <Plus size={14} /> Assign class
          </button>
        </form>

        <div className="foundation-list">
          {classAssignments.filter(a => a.active !== false).map(a => (
            <div key={a.id} className="foundation-row">
              <span>
                <strong>
                  {staff.find(s => s.id === a.teacher_id)?.full_name ?? 'Teacher'}{' '}
                  {a.is_class_teacher !== false && <span className="pastel-badge pastel-badge-blue ml-1">Class Teacher</span>}
                </strong>
                <small>
                  {classes.find(c => c.id === a.class_id)?.name ?? 'Class'}
                  {' · '}
                  {a.section_id ? `Sec ${sections.find(s => s.id === a.section_id)?.code ?? ''}` : 'All sections'}
                  {' · '}
                  {yearLabel(a.academic_year_id)}
                  {a.effective_to ? ` · Until ${a.effective_to}` : ''}
                </small>
              </span>
              <button type="button" className="outline-button" style={{ padding: '4px 10px', fontSize: 11 }} onClick={() => handleRemove('class', a.id)}>
                <Trash2 size={12} /> End
              </button>
            </div>
          ))}
          {classAssignments.filter(a => a.active !== false).length === 0 && (
            <p className="foundation-empty">No active class teacher assignments yet.</p>
          )}
        </div>
      </section>

      <section className="panel foundation-panel">
        <div className="panel-heading">
          <div>
            <h2>Subject Teacher Assignments</h2>
            <p>Assign teachers to multiple subjects and classes. Parents automatically see only these teachers for their child.</p>
          </div>
          <UserCheck size={18} />
        </div>
        <form className="foundation-inline-form" onSubmit={e => handleAssign(e, 'subject')}>
          <label>
            Teacher
            <select name="teacherId" required defaultValue="">
              <option value="" disabled>Select teacher</option>
              {teacherOptions.map(t => (
                <option key={t.id} value={t.id}>{t.full_name}</option>
              ))}
            </select>
          </label>
          <label>
            Subject
            <select name="subjectId" required defaultValue="">
              <option value="" disabled>Select subject</option>
              {subjects.filter(s => s.active).map(s => (
                <option key={s.id} value={s.id}>{s.code} · {s.name}</option>
              ))}
            </select>
          </label>
          <label>
            Academic Year
            <select name="academicYearId" required defaultValue={years.find(y => y.is_current)?.id ?? ''}>
              <option value="" disabled>Select year</option>
              {years.filter(y => !y.archived_at).map(y => (
                <option key={y.id} value={y.id}>{y.name}</option>
              ))}
            </select>
          </label>
          <label>
            Semester
            <select name="semesterId" defaultValue="">
              <option value="">Optional</option>
              {semesters.map(sem => (
                <option key={sem.id} value={sem.id}>{sem.name}</option>
              ))}
            </select>
          </label>
          <label>
            Class
            <select name="classId" required value={subClassId} onChange={e => setSubClassId(e.target.value)}>
              <option value="" disabled>Select class</option>
              {classes.map(c => (
                <option key={c.id} value={c.id}>{classLabel(c)}</option>
              ))}
            </select>
          </label>
          <label>
            Section
            <select name="sectionId" defaultValue="">
              <option value="">All sections</option>
              {sections.filter(s => !subClassId || s.class_id === subClassId).map(s => (
                <option key={s.id} value={s.id}>Section {s.code}</option>
              ))}
            </select>
          </label>
          <label>
            Effective From
            <input name="effectiveFrom" type="date" />
          </label>
          <label>
            Effective To
            <input name="effectiveTo" type="date" />
          </label>
          <button type="submit" className="primary-button" disabled={busy}>
            <Plus size={14} /> Assign subject
          </button>
        </form>

        <div className="foundation-list">
          {subjectAssignments.filter(a => a.active !== false).map(a => (
            <div key={a.id} className="foundation-row">
              <span>
                <strong>
                  {staff.find(s => s.id === a.teacher_id)?.full_name ?? 'Teacher'} ·{' '}
                  {subjects.find(s => s.id === a.subject_id)?.name ?? 'Subject'}
                </strong>
                <small>
                  {classes.find(c => c.id === a.class_id)?.name ?? 'Class'}
                  {' · '}
                  {a.section_id ? `Sec ${sections.find(s => s.id === a.section_id)?.code ?? ''}` : 'All sections'}
                  {' · '}
                  {yearLabel(a.academic_year_id)}
                  {a.effective_to ? ` · Until ${a.effective_to}` : ''}
                </small>
              </span>
              <button type="button" className="outline-button" style={{ padding: '4px 10px', fontSize: 11 }} onClick={() => handleRemove('subject', a.id)}>
                <Trash2 size={12} /> End
              </button>
            </div>
          ))}
          {subjectAssignments.filter(a => a.active !== false).length === 0 && (
            <p className="foundation-empty">No active subject teacher assignments yet.</p>
          )}
        </div>
      </section>

      <section className="panel foundation-panel">
        <div className="panel-heading">
          <div>
            <h2>Teacher Contact Sharing &amp; Availability</h2>
            <p>Control whether a verified teacher phone number may be called by parents of assigned students.</p>
          </div>
          <ShieldCheck size={18} />
        </div>
        <div className="foundation-list">
          {teacherOptions.map(t => (
            <div key={t.id} className="foundation-row flex-wrap gap-3">
              <span>
                <strong>{t.full_name}</strong>
                <small>{t.job_title || 'Teacher'} · Phone: {t.phone || 'Not recorded'}</small>
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  className="register-select"
                  defaultValue={t.availability_status || 'available'}
                  onChange={e =>
                    updateStaffDirectorySettings(institutionId, t.id, {
                      shareContactPhone: Boolean(t.share_contact_phone),
                      availabilityStatus: e.target.value,
                    }).then(res => {
                      if (res.error) onNotify(res.error, 'error')
                      else {
                        onNotify(`Updated availability for ${t.full_name}.`, 'success')
                        router.refresh()
                      }
                    })
                  }
                >
                  <option value="available">Available</option>
                  <option value="in_class">In Class</option>
                  <option value="busy">Busy</option>
                  <option value="on_leave">On Leave</option>
                  <option value="unavailable">Unavailable</option>
                </select>
                <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    defaultChecked={Boolean(t.share_contact_phone)}
                    onChange={e =>
                      updateStaffDirectorySettings(institutionId, t.id, {
                        shareContactPhone: e.target.checked,
                        availabilityStatus: t.availability_status || 'available',
                      }).then(res => {
                        if (res.error) onNotify(res.error, 'error')
                        else {
                          onNotify(e.target.checked ? `Call button enabled for ${t.full_name}.` : `Phone hidden for ${t.full_name}.`, 'success')
                          router.refresh()
                        }
                      })
                    }
                  />
                  Allow parent calls
                </label>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}

export function DepartmentsConfigPanel({
  institutionId,
  departments,
  staffDepartments,
  staff,
  onNotify,
}: {
  institutionId: string
  departments: DepartmentRecord[]
  staffDepartments: StaffDepartmentAssignment[]
  staff: StaffMember[]
  onNotify: (msg: string, tone: 'success' | 'error') => void
}) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)

  async function handleSaveDept(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    const res = await saveDepartment(institutionId, null, new FormData(e.currentTarget))
    setBusy(false)
    if (res.error) onNotify(res.error, 'error')
    else {
      e.currentTarget.reset()
      onNotify('Department saved.', 'success')
      router.refresh()
    }
  }

  async function handleAssignStaff(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    const res = await assignStaffToDepartment(institutionId, new FormData(e.currentTarget))
    setBusy(false)
    if (res.error) onNotify(res.error, 'error')
    else {
      onNotify('Staff member assigned to department.', 'success')
      router.refresh()
    }
  }

  return (
    <div className="foundation-content">
      <section className="panel foundation-panel">
        <div className="panel-heading">
          <div>
            <h2>Institutional Departments</h2>
            <p>Create departments such as Accounts, Admissions, HR, Library, Administration, and Academic Coordinators to enable authorized directory messaging.</p>
          </div>
          <Building2 size={18} />
        </div>
        <form className="foundation-inline-form" onSubmit={handleSaveDept}>
          <label>
            Code
            <input name="code" required maxLength={24} placeholder="ACCT" />
          </label>
          <label>
            Department Name
            <input name="name" required maxLength={120} placeholder="Accounts Department" />
          </label>
          <label>
            Type
            <select name="departmentType" defaultValue="accounts">
              <option value="academic">Academic</option>
              <option value="accounts">Accounts</option>
              <option value="admissions">Admissions</option>
              <option value="hr">Human Resources</option>
              <option value="library">Library</option>
              <option value="administration">Administration</option>
              <option value="other">Other</option>
            </select>
          </label>
          <label>
            Department Email
            <input name="contactEmail" type="email" placeholder="accounts@college.edu" />
          </label>
          <label>
            Office Phone
            <input name="contactPhone" placeholder="+977-..." />
          </label>
          <label>
            Office Location
            <input name="officeLocation" placeholder="Block A, Room 102" />
          </label>
          <label className="foundation-full">
            Description
            <input name="description" maxLength={400} placeholder="Tuition invoices, fee clearance, and billing inquiries" />
          </label>
          <label className="foundation-check">
            <input type="checkbox" name="contactableByParents" defaultChecked /> Contactable by parents
          </label>
          <label className="foundation-check">
            <input type="checkbox" name="contactableByTeachers" defaultChecked /> Contactable by teachers
          </label>
          <button type="submit" className="primary-button" disabled={busy}>
            <Plus size={14} /> Add department
          </button>
        </form>

        <div className="foundation-list">
          {departments.map(dept => {
            const members = staffDepartments.filter(a => a.department_id === dept.id && a.active)
            return (
              <div key={dept.id} className="foundation-row flex-col items-stretch gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2 w-full">
                  <span>
                    <strong>{dept.name} <span className="mono text-xs text-slate-500">({dept.code})</span></strong>
                    <small>
                      Type: {dept.department_type}
                      {dept.office_location ? ` · ${dept.office_location}` : ''}
                      {dept.contact_email ? ` · ${dept.contact_email}` : ''}
                    </small>
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {dept.is_contactable_by_parents && <PastelBadge tone="mint">Parents</PastelBadge>}
                    {dept.is_contactable_by_teachers && <PastelBadge tone="blue">Teachers</PastelBadge>}
                  </div>
                </div>
                {members.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {members.map(m => (
                      <span key={m.id} className="inline-flex items-center gap-1.5 text-[11px] bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-full">
                        {staff.find(s => s.id === m.staff_id)?.full_name ?? 'Staff'}
                        {m.is_head ? ' (Head)' : m.is_coordinator ? ' (Coordinator)' : ''}
                        <button
                          type="button"
                          className="text-rose-600 font-bold ml-1"
                          onClick={() => removeStaffFromDepartment(institutionId, m.id).then(() => router.refresh())}
                          title="Remove from department"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
          {departments.length === 0 && <p className="foundation-empty">No departments created yet. Add Accounts, Admissions, HR, and Administration above.</p>}
        </div>
      </section>

      <section className="panel foundation-panel">
        <div className="panel-heading">
          <div>
            <h2>Assign Staff to Department</h2>
            <p>Route departmental messages (e.g., Accounts inquiries) directly to assigned authorized personnel.</p>
          </div>
          <Users size={18} />
        </div>
        {departments.length === 0 || staff.length === 0 ? (
          <p className="foundation-empty">Create at least one department and staff member first.</p>
        ) : (
          <form className="foundation-inline-form" onSubmit={handleAssignStaff}>
            <label>
              Staff Member
              <select name="staffId" required defaultValue="">
                <option value="" disabled>Select staff</option>
                {staff.filter(s => s.employment_status === 'active').map(s => (
                  <option key={s.id} value={s.id}>{s.full_name} ({s.employee_type})</option>
                ))}
              </select>
            </label>
            <label>
              Department
              <select name="departmentId" required defaultValue="">
                <option value="" disabled>Select department</option>
                {departments.map(d => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </label>
            <label>
              Role Title
              <input name="roleTitle" placeholder="Accounts Officer" maxLength={80} />
            </label>
            <label className="foundation-check">
              <input type="checkbox" name="isHead" /> Department Head
            </label>
            <label className="foundation-check">
              <input type="checkbox" name="isCoordinator" /> Coordinator
            </label>
            <label className="foundation-check">
              <input type="checkbox" name="isPrimaryContact" defaultChecked /> Message Recipient
            </label>
            <button type="submit" className="primary-button" disabled={busy}>
              <Check size={14} /> Assign staff
            </button>
          </form>
        )}
      </section>
    </div>
  )
}

export function GuardianManagementPanel({
  institutionId,
  students,
  guardians,
  guardianLinks,
  logs,
  onNotify,
}: {
  institutionId: string
  students: StudentProfile[]
  guardians: Guardian[]
  guardianLinks: (GuardianLink & { revoked_at?: string | null; revoke_reason?: string | null; access_scope?: { academics?: boolean; attendance?: boolean; fees?: boolean; messages?: boolean; notices?: boolean } | null })[]
  logs: GuardianVerificationLog[]
  onNotify: (msg: string, tone: 'success' | 'error') => void
}) {
  const router = useRouter()
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState(false)

  const filteredStudents = students.filter(s => {
    const q = search.trim().toLowerCase()
    return !q || s.full_name.toLowerCase().includes(q) || s.admission_number.toLowerCase().includes(q)
  })

  async function run(work: () => Promise<{ error?: string }>, ok: string) {
    setBusy(true)
    const res = await work()
    setBusy(false)
    if (res.error) onNotify(res.error, 'error')
    else {
      onNotify(ok, 'success')
      router.refresh()
    }
  }

  return (
    <div className="space-y-4">
      <div className="panel foundation-panel space-y-4">
        <div className="panel-heading">
          <div>
            <h2>Link Existing Guardian &amp; Manage Relationships</h2>
            <p>Search students, manage multiple guardians, designate primary contacts, verify, control access scope, or immediately revoke incorrect links.</p>
          </div>
          <ShieldCheck size={18} />
        </div>

        <form
          className="foundation-inline-form"
          onSubmit={e => {
            e.preventDefault()
            const fd = new FormData(e.currentTarget)
            run(
              () =>
                linkExistingGuardianToStudent(
                  institutionId,
                  String(fd.get('studentId')),
                  String(fd.get('guardianId')),
                  String(fd.get('relationship') || 'Guardian'),
                  fd.get('isPrimary') === 'on',
                  fd.get('verifyNow') === 'on'
                ),
              'Guardian relationship updated.'
            )
          }}
        >
          <label>
            Student
            <select name="studentId" required defaultValue="">
              <option value="" disabled>Select student</option>
              {students.map(s => (
                <option key={s.id} value={s.id}>{s.full_name} ({s.admission_number})</option>
              ))}
            </select>
          </label>
          <label>
            Existing Guardian
            <select name="guardianId" required defaultValue="">
              <option value="" disabled>Select guardian</option>
              {guardians.map(g => (
                <option key={g.id} value={g.id}>{g.full_name} ({g.email || g.phone || 'Unlinked'})</option>
              ))}
            </select>
          </label>
          <label>
            Relationship
            <input name="relationship" required defaultValue="Parent" maxLength={60} />
          </label>
          <label className="foundation-check">
            <input type="checkbox" name="isPrimary" /> Primary
          </label>
          <label className="foundation-check">
            <input type="checkbox" name="verifyNow" defaultChecked /> Verify immediately
          </label>
          <button type="submit" className="primary-button" disabled={busy}>
            <Plus size={14} /> Link existing
          </button>
        </form>

        <label className="library-search" style={{ maxWidth: 340 }}>
          <Search size={14} />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search student name or admission no…" />
        </label>

        <div className="foundation-list">
          {filteredStudents.slice(0, 25).map(stu => {
            const links = guardianLinks.filter(l => l.student_id === stu.id)
            if (links.length === 0) return null
            return (
              <div key={stu.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2">
                <div className="flex items-center justify-between">
                  <strong className="text-sm text-slate-900">{stu.full_name} <span className="mono text-xs text-slate-500">({stu.admission_number})</span></strong>
                  <span className="text-xs text-slate-500">{links.length} guardian{links.length === 1 ? '' : 's'}</span>
                </div>
                {links.map(l => {
                  const grd = guardians.find(g => g.id === l.guardian_id)
                  const isRevoked = Boolean(l.revoked_at)
                  const scope = l.access_scope ?? { academics: true, attendance: true, fees: true, messages: true, notices: true }
                  return (
                    <div key={`${l.student_id}-${l.guardian_id}`} className="bg-white rounded-lg border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <strong className="text-xs text-slate-900">{grd?.full_name ?? 'Guardian'}</strong>
                          <span className="text-[11px] text-slate-500">({l.relationship})</span>
                          {l.is_primary && <PastelBadge tone="blue">Primary</PastelBadge>}
                          {isRevoked ? (
                            <PastelBadge tone="peach">Revoked</PastelBadge>
                          ) : l.verified_at ? (
                            <PastelBadge tone="mint">Verified</PastelBadge>
                          ) : (
                            <PastelBadge tone="cream">Unverified</PastelBadge>
                          )}
                        </div>
                        {isRevoked && l.revoke_reason && (
                          <small className="block text-[11px] text-rose-700 mt-0.5">Reason: {l.revoke_reason}</small>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {!isRevoked && !l.verified_at && (
                          <button
                            type="button"
                            className="outline-button"
                            style={{ padding: '4px 9px', fontSize: 11 }}
                            disabled={busy}
                            onClick={() => run(() => verifyGuardianRelationship(institutionId, stu.id, l.guardian_id, true), 'Guardian verified.')}
                          >
                            Verify
                          </button>
                        )}
                        {!isRevoked && !l.is_primary && (
                          <button
                            type="button"
                            className="outline-button"
                            style={{ padding: '4px 9px', fontSize: 11 }}
                            disabled={busy}
                            onClick={() => run(() => setPrimaryGuardian(institutionId, stu.id, l.guardian_id), 'Primary guardian updated.')}
                          >
                            Set Primary
                          </button>
                        )}
                        {!isRevoked && (
                          <button
                            type="button"
                            className="outline-button"
                            style={{ padding: '4px 9px', fontSize: 11 }}
                            disabled={busy}
                            onClick={() =>
                              run(
                                () =>
                                  updateGuardianAccessScope(institutionId, stu.id, l.guardian_id, {
                                    academics: scope.academics !== false,
                                    attendance: scope.attendance !== false,
                                    fees: !scope.fees,
                                    messages: scope.messages !== false,
                                    notices: scope.notices !== false,
                                  }),
                                'Updated fee visibility scope.'
                              )
                            }
                          >
                            Fees: {scope.fees === false ? 'Off' : 'On'}
                          </button>
                        )}
                        {!isRevoked ? (
                          <button
                            type="button"
                            className="outline-button"
                            style={{ padding: '4px 9px', fontSize: 11, color: '#b91c1c', borderColor: '#fecaca' }}
                            disabled={busy}
                            onClick={() => {
                              const reason = window.prompt(`Enter reason for revoking ${grd?.full_name ?? 'guardian'} access to ${stu.full_name}:`)
                              if (!reason) return
                              run(() => revokeGuardianRelationship(institutionId, stu.id, l.guardian_id, reason), 'Guardian access immediately revoked.')
                            }}
                          >
                            Revoke
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="outline-button"
                            style={{ padding: '4px 9px', fontSize: 11 }}
                            disabled={busy}
                            onClick={() => run(() => verifyGuardianRelationship(institutionId, stu.id, l.guardian_id, true), 'Guardian relationship restored & verified.')}
                          >
                            Restore
                          </button>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )
          })}
        </div>
      </div>

      {logs.length > 0 && (
        <section className="panel foundation-panel">
          <h3 className="text-sm font-bold text-slate-900 mb-3">Guardian Verification History</h3>
          <div className="admission-table-wrap">
            <table className="admission-table">
              <thead><tr><th>DATE</th><th>ACTION</th><th>STUDENT</th><th>NOTES</th></tr></thead>
              <tbody>
                {logs.slice(0, 20).map(log => (
                  <tr key={log.id}>
                    <td className="mono" style={{ fontSize: 11 }}>{log.created_at.slice(0, 16).replace('T', ' ')}</td>
                    <td><PastelBadge tone={log.action === 'revoked' ? 'peach' : 'mint'}>{log.action}</PastelBadge></td>
                    <td>{students.find(s => s.id === log.student_id)?.full_name ?? 'Student'}</td>
                    <td>{log.notes || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  )
}

export function PoliciesConfigPanel({
  institutionId,
  initialCommConfig,
  initialNoticeConfig,
  initialAttendanceConfig,
  initialExamConfig,
  initialGroupConfig,
  onNotify,
}: {
  institutionId: string
  initialCommConfig?: Partial<CommunicationConfig> | null
  initialNoticeConfig?: Partial<NoticeConfig> | null
  initialAttendanceConfig?: Partial<AttendanceConfig> | null
  initialExamConfig?: Partial<ExamConfig> | null
  initialGroupConfig?: Partial<GroupConfig> | null
  onNotify: (msg: string, tone: 'success' | 'error') => void
}) {
  const router = useRouter()
  const [comm, setComm] = useState<CommunicationConfig>(() => mergeCommunicationConfig(initialCommConfig))
  const [noticeCfg, setNoticeCfg] = useState<NoticeConfig>(() => mergeNoticeConfig(initialNoticeConfig))
  const [attCfg, setAttCfg] = useState<AttendanceConfig>(() => mergeAttendanceConfig(initialAttendanceConfig))
  const [examCfg, setExamCfg] = useState<ExamConfig>(() => mergeExamConfig(initialExamConfig))
  const [grpCfg, setGrpCfg] = useState<GroupConfig>(() => mergeGroupConfig(initialGroupConfig))
  const [busy, setBusy] = useState(false)

  const togglePublisher = (r: string) => {
    setNoticeCfg(prev => {
      if (r === 'admin') return prev
      const next = prev.official_publishers.includes(r)
        ? prev.official_publishers.filter(x => x !== r)
        : [...prev.official_publishers, r]
      return { ...prev, official_publishers: next }
    })
  }

  return (
    <div className="foundation-content">
      {/* Communication Rules */}
      <section className="panel foundation-panel space-y-4">
        <div className="panel-heading">
          <div>
            <h2>Communication Permissions</h2>
            <p>Configure authorized recipient rules within ScopeOS security boundaries. All changes are logged.</p>
          </div>
          <Lock size={18} />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
          {([
            ['parents_can_message_assigned_teachers', 'Parents can message assigned teachers'],
            ['teachers_can_message_verified_parents', 'Teachers can message verified parents of assigned students'],
            ['parents_can_message_coordinators', 'Parents can contact Academic Coordinators'],
            ['parents_can_message_accounts', 'Parents can contact Accounts Department'],
            ['parents_can_message_admissions', 'Parents can contact Admissions Department'],
            ['parents_can_message_admin', 'Parents can contact College Administration'],
            ['teachers_can_message_peers', 'Teachers can message peer teachers'],
            ['teachers_can_message_accounts', 'Teachers can contact Accounts Department'],
            ['teachers_can_message_hr', 'Teachers can contact HR Department'],
            ['teachers_can_message_admin', 'Teachers can contact College Administration'],
            ['students_can_access_approved_groups', 'Students can access approved class study groups'],
          ] as [keyof CommunicationConfig, string][]).map(([key, label]) => (
            <label key={key} className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(comm[key])}
                onChange={e => setComm(prev => ({ ...prev, [key]: e.target.checked }))}
              />
              <span className="text-slate-800 text-xs font-medium">{label}</span>
            </label>
          ))}
          <div className="flex items-center gap-2.5 p-3 rounded-xl border border-amber-200 bg-amber-50/70">
            <ShieldAlert size={16} className="text-amber-700 shrink-0" />
            <span className="text-amber-900 text-xs font-semibold">
              Locked Invariant: Student private 1:1 messaging is permanently disabled platform-wide.
            </span>
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="button"
            className="primary-button"
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              const res = await saveCommunicationPolicy(institutionId, comm)
              setBusy(false)
              if (res.error) onNotify(res.error, 'error')
              else {
                onNotify('Communication permissions saved and audited.', 'success')
                router.refresh()
              }
            }}
          >
            Save communication rules
          </button>
        </div>
      </section>

      {/* Notice Publishing Permissions */}
      <section className="panel foundation-panel space-y-4">
        <div className="panel-heading">
          <div>
            <h2>Official Notice Publishing Permissions</h2>
            <p>Control who can publish official institutional circulars vs class announcements.</p>
          </div>
          <ShieldCheck size={18} />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/70 text-xs font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={noticeCfg.principal_can_publish}
              onChange={e => setNoticeCfg(prev => ({ ...prev, principal_can_publish: e.target.checked }))}
            />
            Allow Principal to approve &amp; publish official notices
          </label>
          <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/70 text-xs font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={noticeCfg.allow_teacher_class_announcements}
              onChange={e => setNoticeCfg(prev => ({ ...prev, allow_teacher_class_announcements: e.target.checked }))}
            />
            Allow Teachers to post Class Announcements (non-official)
          </label>
          <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/70 text-xs font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={noticeCfg.require_approval}
              onChange={e => setNoticeCfg(prev => ({ ...prev, require_approval: e.target.checked }))}
            />
            Require Admin / Principal review before non-admin official notices go live
          </label>
        </div>
        <div>
          <span className="block text-xs font-semibold text-slate-700 mb-2">Additional Official Notice Publishers (default: College Admin only)</span>
          <div className="flex flex-wrap gap-2">
            {['admin', 'academic_coordinator', 'accountant', 'hr_manager', 'admission_officer', 'librarian'].map(r => (
              <button
                key={r}
                type="button"
                disabled={r === 'admin'}
                onClick={() => togglePublisher(r)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border capitalize ${
                  noticeCfg.official_publishers.includes(r)
                    ? 'bg-[#101F38] text-white border-[#101F38]'
                    : 'bg-white text-slate-600 border-slate-200'
                }`}
              >
                {r.replace('_', ' ')}{r === 'admin' ? ' (always)' : ''}
              </button>
            ))}
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="button"
            className="primary-button"
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              const res = await saveNoticePolicy(institutionId, noticeCfg)
              setBusy(false)
              if (res.error) onNotify(res.error, 'error')
              else {
                onNotify('Notice publishing permissions saved.', 'success')
                router.refresh()
              }
            }}
          >
            Save notice policy
          </button>
        </div>
      </section>

      {/* Operational Policies */}
      <section className="panel foundation-panel space-y-4">
        <div className="panel-heading">
          <div>
            <h2>Attendance, Examination &amp; Study Group Policies</h2>
            <p>Tailor institutional workflows for schools or colleges without code changes.</p>
          </div>
          <Check size={18} />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="space-y-2 p-3.5 rounded-xl border border-slate-200 bg-slate-50/50">
            <strong className="block text-sm text-slate-900">Attendance Policy</strong>
            <label className="block">Min Attendance (%)
              <input type="number" className="w-full mt-1 p-2 rounded-lg border border-slate-200 bg-white" value={attCfg.min_attendance_pct} onChange={e => setAttCfg(p => ({ ...p, min_attendance_pct: Number(e.target.value) }))} />
            </label>
            <label className="block">Late Grace (mins)
              <input type="number" className="w-full mt-1 p-2 rounded-lg border border-slate-200 bg-white" value={attCfg.late_grace_minutes} onChange={e => setAttCfg(p => ({ ...p, late_grace_minutes: Number(e.target.value) }))} />
            </label>
            <label className="block">Backdate Limit (days)
              <input type="number" className="w-full mt-1 p-2 rounded-lg border border-slate-200 bg-white" value={attCfg.allow_teacher_backdate_days} onChange={e => setAttCfg(p => ({ ...p, allow_teacher_backdate_days: Number(e.target.value) }))} />
            </label>
          </div>
          <div className="space-y-2 p-3.5 rounded-xl border border-slate-200 bg-slate-50/50">
            <strong className="block text-sm text-slate-900">Examination Policy</strong>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={examCfg.require_principal_publish} onChange={e => setExamCfg(p => ({ ...p, require_principal_publish: e.target.checked }))} />
              Require Principal approval to publish
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={examCfg.show_gpa} onChange={e => setExamCfg(p => ({ ...p, show_gpa: e.target.checked }))} />
              Display GPA on marksheets
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={examCfg.show_rank} onChange={e => setExamCfg(p => ({ ...p, show_rank: e.target.checked }))} />
              Display class rank
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={examCfg.allow_recheck_requests} onChange={e => setExamCfg(p => ({ ...p, allow_recheck_requests: e.target.checked }))} />
              Allow recheck requests
            </label>
          </div>
          <div className="space-y-2 p-3.5 rounded-xl border border-slate-200 bg-slate-50/50">
            <strong className="block text-sm text-slate-900">Study Group Rules</strong>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={grpCfg.require_teacher_approval} onChange={e => setGrpCfg(p => ({ ...p, require_teacher_approval: e.target.checked }))} />
              Require teacher approval for joins
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={grpCfg.allow_student_posts} onChange={e => setGrpCfg(p => ({ ...p, allow_student_posts: e.target.checked }))} />
              Allow student posts by default
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={grpCfg.allow_student_attachments} onChange={e => setGrpCfg(p => ({ ...p, allow_student_attachments: e.target.checked }))} />
              Allow student attachments
            </label>
            <label className="block">Default Invite Expiry (hrs)
              <input type="number" className="w-full mt-1 p-2 rounded-lg border border-slate-200 bg-white" value={grpCfg.default_invite_expiry_hours} onChange={e => setGrpCfg(p => ({ ...p, default_invite_expiry_hours: Number(e.target.value) }))} />
            </label>
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="button"
            className="primary-button"
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              const res = await saveOperationalPolicies(institutionId, { attendance: attCfg, exam: examCfg, group: grpCfg })
              setBusy(false)
              if (res.error) onNotify(res.error, 'error')
              else {
                onNotify('Operational policies saved.', 'success')
                router.refresh()
              }
            }}
          >
            Save operational policies
          </button>
        </div>
      </section>
    </div>
  )
}
