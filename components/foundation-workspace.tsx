'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  BookOpenCheck,
  Building2,
  CalendarDays,
  Check,
  GraduationCap,
  Layers3,
  Plus,
  Save,
  ShieldCheck,
  Users,
  UsersRound,
} from 'lucide-react'
import {
  archiveAcademicYear,
  archiveStudent,
  inviteInstitutionAccount,
  linkGuardianAccount,
  linkStudentAccount,
  linkStudentGuardian,
  linkTeacherAccount,
  saveAcademicYear,
  saveFoundationRecord,
  saveInstitutionSettings,
  setAccountActivation,
  setMembershipRole,
  updateStudentFoundationProfile,
  type FoundationRecordKind,
} from '@/app/foundation-actions'
import { isAdminLikeRole } from '@/lib/rbac-shared'
import type { AuditLogEntry } from '@/lib/erp-types'
import type { StaffMember } from '@/components/staff-workspace'

export type Settings = {
  legal_name: string | null
  address: string | null
  phone: string | null
  email: string | null
  website: string | null
  timezone: string
  currency_code: string
}
export type AcademicYear = {
  id: string
  name: string
  starts_on: string
  ends_on: string
  is_current: boolean
  archived_at: string | null
}
export type Program = {
  id: string
  code: string
  name: string
  award: string | null
  duration_semesters: number
  active: boolean
}
export type Semester = {
  id: string
  program_id: string
  academic_year_id: string
  semester_number: number
  name: string
  starts_on: string | null
  ends_on: string | null
}
export type AcademicClass = {
  id: string
  program_id: string
  academic_year_id: string
  semester_id: string | null
  name: string
  active: boolean
}
export type Section = {
  id: string
  class_id: string
  code: string
  capacity: number | null
  active: boolean
}
export type Subject = {
  id: string
  program_id: string | null
  code: string
  name: string
  credit_hours: number | null
  active: boolean
}
export type StudentProfile = {
  id: string
  admission_number: string
  full_name: string
  program: string
  date_of_birth: string | null
  gender: string | null
  email: string | null
  phone: string | null
  address: string | null
  program_id: string | null
  academic_year_id: string | null
  class_id: string | null
  section_id: string | null
}
export type Guardian = {
  id: string
  full_name: string
  email: string | null
  phone: string | null
  relationship: string | null
  user_id: string | null
  verified_at: string | null
}
export type GuardianLink = {
  student_id: string
  guardian_id: string
  relationship: string
  is_primary: boolean
  verified_at: string | null
}
export type Assignment = {
  id: string
  teacher_id: string
  class_id: string
  academic_year_id: string
  section_id: string | null
  subject_id?: string
}
export type Membership = { id: string; user_id: string; role: string; active: boolean }

export type FoundationData = {
  institutionId: string
  institutionName: string
  role: string
  settings: Settings | null
  years: AcademicYear[]
  programs: Program[]
  semesters: Semester[]
  classes: AcademicClass[]
  sections: Section[]
  subjects: Subject[]
  students: StudentProfile[]
  guardians: Guardian[]
  guardianLinks: GuardianLink[]
  classAssignments: Assignment[]
  subjectAssignments: Assignment[]
  staff: (StaffMember & { user_id?: string | null })[]
  memberships: Membership[]
  auditLogs?: AuditLogEntry[]
  loadError: boolean
}

const tabs = [
  { id: 'institution', label: 'Institution', icon: Building2 },
  { id: 'academics', label: 'Academics', icon: GraduationCap },
  { id: 'teaching', label: 'Teaching assignments', icon: BookOpenCheck },
  { id: 'students', label: 'Student profiles', icon: UsersRound },
  { id: 'accounts', label: 'Accounts & roles', icon: ShieldCheck },
  { id: 'audit', label: 'Audit logs', icon: Layers3 },
] as const

type Tab = (typeof tabs)[number]['id']

export function FoundationWorkspace(props: FoundationData) {
  const router = useRouter()
  const [tab, setTab] = useState<Tab>('institution')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [selectedStudent, setSelectedStudent] = useState(props.students[0]?.id ?? '')
  const [selectedGuardian, setSelectedGuardian] = useState(props.students[0]?.id ?? '')
  const isAdmin = isAdminLikeRole(props.role)

  async function submit(
    event: React.FormEvent<HTMLFormElement>,
    work: (data: FormData) => Promise<{ error?: string; message?: string }>
  ) {
    event.preventDefault()
    if (busy) return
    const data = new FormData(event.currentTarget)
    setBusy(true)
    setNotice('')
    try {
      const result = await work(data)
      if (result.error) setNotice(result.error)
      else {
        setNotice(result.message ?? 'Changes saved.')
        router.refresh()
      }
    } catch {
      setNotice('The request could not be completed. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  async function recordForm(event: React.FormEvent<HTMLFormElement>, kind: FoundationRecordKind) {
    return submit(event, data => saveFoundationRecord(props.institutionId, kind, null, data))
  }

  async function activateAcademicYear(year: AcademicYear) {
    if (busy || year.is_current) return
    const data = new FormData()
    data.set('name', year.name)
    data.set('startsOn', year.starts_on)
    data.set('endsOn', year.ends_on)
    data.set('isCurrent', 'on')
    setBusy(true)
    setNotice('')
    try {
      const result = await saveAcademicYear(props.institutionId, year.id, data)
      if (result.error) setNotice(result.error)
      else {
        setNotice(`${year.name} is now the current academic year.`)
        router.refresh()
      }
    } catch {
      setNotice('The academic year could not be activated.')
    } finally {
      setBusy(false)
    }
  }

  async function archiveSelectedStudent() {
    if (
      !currentStudent ||
      busy ||
      !window.confirm(
        `Archive ${currentStudent.full_name}? Historical attendance, fees and exam records will be retained.`
      )
    )
      return
    setBusy(true)
    setNotice('')
    try {
      const result = await archiveStudent(props.institutionId, currentStudent.id)
      if (result.error) setNotice(result.error)
      else {
        setNotice('Student archived. Historical records were retained.')
        setSelectedStudent(props.students.find(student => student.id !== currentStudent.id)?.id ?? '')
        router.refresh()
      }
    } catch {
      setNotice('Student could not be archived. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const currentStudent = props.students.find(student => student.id === selectedStudent)
  const sectionOptions = (classId?: string) =>
    props.sections.filter(section => section.active && (!classId || section.class_id === classId))
  const classLabel = (item: AcademicClass) =>
    `${props.programs.find(program => program.id === item.program_id)?.name ?? 'Program'} · ${item.name}`
  const yearLabel = (id: string) =>
    props.years.find(year => year.id === id)?.name ?? 'Academic year'
  const teacherOptions = props.staff.filter(
    person => person.employee_type === 'teacher' && person.employment_status === 'active'
  )

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="page-eyebrow">
            <span>Academics</span>
            <span>/</span>
            <span>Institution setup</span>
          </div>
          <div className="title-line">
            <h1>Institution foundation</h1>
            <span className="live-badge">
              <span /> CONFIGURATION
            </span>
          </div>
          <p>Configure your institution profile, academic structure, faculty links, and user access.</p>
        </div>
      </div>

      {!isAdmin ? (
        <section className="module-empty panel">
          <span className="module-icon">
            <ShieldCheck size={22} />
          </span>
          <h2>Administrator access required</h2>
          <p>Institution configuration and role assignment are restricted to active administrators.</p>
        </section>
      ) : props.loadError ? (
        <section className="panel empty-row" role="alert">
          Foundation records could not be loaded. Refresh to retry.
        </section>
      ) : (
        <>
          <div className="foundation-tabs" role="tablist" aria-label="Institution foundation sections">
            {tabs.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                className={tab === id ? 'foundation-tab selected' : 'foundation-tab'}
                onClick={() => {
                  setTab(id)
                  setNotice('')
                }}
              >
                <Icon size={15} />
                {label}
              </button>
            ))}
          </div>

          {notice && (
            <p
              className={
                notice === 'Changes saved.' ||
                notice.startsWith('Invitation sent') ||
                notice.startsWith('Student archived.') ||
                notice.endsWith('current academic year.')
                  ? 'admission-message'
                  : 'form-error'
              }
              role="status"
            >
              {notice}
            </p>
          )}

          {tab === 'institution' && (
            <div className="foundation-content">
              <section className="panel foundation-panel">
                <div className="panel-heading">
                  <div>
                    <h2>Institution settings</h2>
                    <p>Manage the legal identity, contact information, and regional defaults.</p>
                  </div>
                  <Building2 size={18} />
                </div>
                <form
                  className="admission-form"
                  onSubmit={event => submit(event, data => saveInstitutionSettings(props.institutionId, data))}
                >
                  <div className="admission-fields">
                    <label>
                      Institution name
                      <input
                        name="legalName"
                        required
                        maxLength={180}
                        defaultValue={props.settings?.legal_name ?? props.institutionName}
                      />
                    </label>
                    <label>
                      Contact email
                      <input name="email" type="email" maxLength={254} defaultValue={props.settings?.email ?? ''} />
                    </label>
                    <label>
                      Phone
                      <input name="phone" type="tel" maxLength={40} defaultValue={props.settings?.phone ?? ''} />
                    </label>
                    <label>
                      Website
                      <input
                        name="website"
                        type="url"
                        maxLength={240}
                        defaultValue={props.settings?.website ?? ''}
                        placeholder="https://"
                      />
                    </label>
                    <label>
                      Timezone
                      <input
                        name="timezone"
                        required
                        maxLength={60}
                        defaultValue={props.settings?.timezone ?? 'Asia/Kathmandu'}
                      />
                    </label>
                    <label>
                      Currency code
                      <input
                        name="currencyCode"
                        required
                        maxLength={3}
                        pattern="[A-Z]{3}"
                        defaultValue={props.settings?.currency_code ?? 'NPR'}
                      />
                    </label>
                    <label className="foundation-full">
                      Address
                      <textarea name="address" maxLength={500} defaultValue={props.settings?.address ?? ''} />
                    </label>
                  </div>
                  <div className="dialog-actions">
                    <button className="primary-button" type="submit" disabled={busy}>
                      <Save size={15} />
                      {busy ? 'Saving…' : 'Save institution settings'}
                    </button>
                  </div>
                </form>
              </section>

              <section className="panel foundation-panel">
                <div className="panel-heading">
                  <div>
                    <h2>Academic years</h2>
                    <p>{props.years.length} configured · one active year at a time</p>
                  </div>
                  <CalendarDays size={18} />
                </div>
                <form
                  className="foundation-inline-form"
                  onSubmit={event => submit(event, data => saveAcademicYear(props.institutionId, null, data))}
                >
                  <label>
                    Year label
                    <input name="name" required maxLength={80} placeholder="2026–2027" />
                  </label>
                  <label>
                    Start date
                    <input name="startsOn" type="date" required />
                  </label>
                  <label>
                    End date
                    <input name="endsOn" type="date" required />
                  </label>
                  <label className="foundation-check">
                    <input type="checkbox" name="isCurrent" /> Set as current year
                  </label>
                  <button className="primary-button" type="submit" disabled={busy}>
                    <Plus size={15} />
                    Add year
                  </button>
                </form>
                <div className="foundation-list">
                  {props.years.map(year => (
                    <div className="foundation-row" key={year.id}>
                      <span>
                        <strong>{year.name}</strong>
                        <small className="mono">
                          {year.starts_on} – {year.ends_on}
                        </small>
                      </span>
                      {year.is_current ? (
                        <span className="foundation-current">
                          <Check size={13} /> Current
                        </span>
                      ) : (
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            className="foundation-status foundation-year-action"
                            type="button"
                            disabled={busy || Boolean(year.archived_at)}
                            onClick={() => activateAcademicYear(year)}
                          >
                            {year.archived_at ? 'Archived' : 'Set current'}
                          </button>
                          {!year.archived_at && (
                            <button
                              className="outline-button"
                              style={{ padding: '4px 10px', fontSize: 11 }}
                              type="button"
                              disabled={busy}
                              onClick={() => archiveAcademicYear(props.institutionId, year.id).then(() => router.refresh())}
                            >
                              Archive
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                  {props.years.length === 0 && <p className="foundation-empty">No academic years yet.</p>}
                </div>
              </section>
            </div>
          )}

          {tab === 'academics' && (
            <div className="foundation-content foundation-academics">
              <section className="panel foundation-panel">
                <div className="panel-heading">
                  <div>
                    <h2>Programs</h2>
                    <p>Institution-wide program catalog.</p>
                  </div>
                  <GraduationCap size={18} />
                </div>
                <form
                  className="foundation-inline-form"
                  onSubmit={event => recordForm(event, 'program')}
                >
                  <label>
                    Code
                    <input name="code" required maxLength={20} placeholder="BBA" />
                  </label>
                  <label>
                    Program name
                    <input name="name" required maxLength={140} placeholder="Business Administration" />
                  </label>
                  <label>
                    Award
                    <input name="award" maxLength={100} placeholder="Bachelor of Business Administration" />
                  </label>
                  <label>
                    Semesters
                    <input name="durationSemesters" type="number" min={1} max={24} required defaultValue={8} />
                  </label>
                  <label className="foundation-check">
                    <input type="checkbox" name="active" defaultChecked /> Active
                  </label>
                  <button className="primary-button" type="submit" disabled={busy}>
                    <Plus size={15} />
                    Add program
                  </button>
                </form>
                <div className="foundation-list">
                  {props.programs.map(program => (
                    <div className="foundation-row" key={program.id}>
                      <span>
                        <strong>{program.name}</strong>
                        <small>
                          <span className="mono">{program.code}</span> · {program.duration_semesters} semesters
                          {program.award ? ` · ${program.award}` : ''}
                        </small>
                      </span>
                      <span className="foundation-status">{program.active ? 'Active' : 'Inactive'}</span>
                    </div>
                  ))}
                  {props.programs.length === 0 && <p className="foundation-empty">No programs yet.</p>}
                </div>
              </section>

              <section className="panel foundation-panel">
                <div className="panel-heading">
                  <div>
                    <h2>Semesters</h2>
                    <p>Connect each semester to its program and academic year.</p>
                  </div>
                  <Layers3 size={18} />
                </div>
                <form
                  className="foundation-inline-form"
                  onSubmit={event => recordForm(event, 'semester')}
                >
                  <label>
                    Program
                    <select name="programId" required defaultValue="">
                      <option value="" disabled>
                        Select program
                      </option>
                      {props.programs
                        .filter(item => item.active)
                        .map(item => (
                          <option key={item.id} value={item.id}>
                            {item.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label>
                    Academic year
                    <select name="academicYearId" required defaultValue="">
                      <option value="" disabled>
                        Select year
                      </option>
                      {props.years
                        .filter(item => !item.archived_at)
                        .map(item => (
                          <option key={item.id} value={item.id}>
                            {item.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label>
                    Semester number
                    <input name="semesterNumber" type="number" min={1} max={24} required />
                  </label>
                  <label>
                    Semester name
                    <input name="name" required maxLength={80} placeholder="Semester 1" />
                  </label>
                  <label>
                    Start date
                    <input name="startsOn" type="date" />
                  </label>
                  <label>
                    End date
                    <input name="endsOn" type="date" />
                  </label>
                  <button className="primary-button" type="submit" disabled={busy}>
                    <Plus size={15} />
                    Add semester
                  </button>
                </form>
                <div className="foundation-list">
                  {props.semesters.map(item => (
                    <div className="foundation-row" key={item.id}>
                      <span>
                        <strong>{item.name}</strong>
                        <small>
                          {props.programs.find(program => program.id === item.program_id)?.name ?? 'Program'} ·{' '}
                          {yearLabel(item.academic_year_id)}
                        </small>
                      </span>
                      <span className="foundation-status">Term {item.semester_number}</span>
                    </div>
                  ))}
                  {props.semesters.length === 0 && <p className="foundation-empty">No semesters yet.</p>}
                </div>
              </section>

              <section className="panel foundation-panel">
                <div className="panel-heading">
                  <div>
                    <h2>Classes &amp; sections</h2>
                    <p>Build class cohorts and organize sections under each class.</p>
                  </div>
                  <Users size={18} />
                </div>
                <form
                  className="foundation-inline-form"
                  onSubmit={event => recordForm(event, 'class')}
                >
                  <label>
                    Program
                    <select name="programId" required defaultValue="">
                      <option value="" disabled>
                        Select program
                      </option>
                      {props.programs
                        .filter(item => item.active)
                        .map(item => (
                          <option key={item.id} value={item.id}>
                            {item.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label>
                    Academic year
                    <select name="academicYearId" required defaultValue="">
                      <option value="" disabled>
                        Select year
                      </option>
                      {props.years
                        .filter(item => !item.archived_at)
                        .map(item => (
                          <option key={item.id} value={item.id}>
                            {item.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label>
                    Semester
                    <select name="semesterId" defaultValue="">
                      <option value="">No semester linked</option>
                      {props.semesters.map(item => (
                        <option key={item.id} value={item.id}>
                          {item.name} · {yearLabel(item.academic_year_id)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Class name
                    <input name="name" required maxLength={80} placeholder="Year 1" />
                  </label>
                  <label className="foundation-check">
                    <input type="checkbox" name="active" defaultChecked /> Active
                  </label>
                  <button className="primary-button" type="submit" disabled={busy}>
                    <Plus size={15} />
                    Add class
                  </button>
                </form>

                <form
                  className="foundation-inline-form foundation-subform"
                  onSubmit={event => recordForm(event, 'section')}
                >
                  <label>
                    Class
                    <select name="classId" required defaultValue="">
                      <option value="" disabled>
                        Select class
                      </option>
                      {props.classes.map(item => (
                        <option key={item.id} value={item.id}>
                          {classLabel(item)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Section code
                    <input name="code" required maxLength={30} placeholder="A" />
                  </label>
                  <label>
                    Capacity
                    <input name="capacity" type="number" min={1} max={5000} placeholder="Optional" />
                  </label>
                  <label className="foundation-check">
                    <input type="checkbox" name="active" defaultChecked /> Active
                  </label>
                  <button className="outline-button" type="submit" disabled={busy}>
                    <Plus size={15} />
                    Add section
                  </button>
                </form>

                <div className="foundation-list">
                  {props.classes.map(item => (
                    <div className="foundation-row" key={item.id}>
                      <span>
                        <strong>{classLabel(item)}</strong>
                        <small>
                          {yearLabel(item.academic_year_id)}
                          {item.semester_id
                            ? ` · ${props.semesters.find(semester => semester.id === item.semester_id)?.name ?? ''}`
                            : ''}
                        </small>
                      </span>
                      <span className="foundation-status">
                        {props.sections
                          .filter(section => section.class_id === item.id)
                          .map(section => section.code)
                          .join(', ') || 'No sections'}
                      </span>
                    </div>
                  ))}
                </div>
              </section>

              <section className="panel foundation-panel">
                <div className="panel-heading">
                  <div>
                    <h2>Subjects</h2>
                    <p>Reusable subject catalog with optional program scope.</p>
                  </div>
                  <BookOpenCheck size={18} />
                </div>
                <form
                  className="foundation-inline-form"
                  onSubmit={event => recordForm(event, 'subject')}
                >
                  <label>
                    Program
                    <select name="programId" defaultValue="">
                      <option value="">Shared across programs</option>
                      {props.programs.map(item => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Subject code
                    <input name="code" required maxLength={24} placeholder="ENG101" />
                  </label>
                  <label>
                    Subject name
                    <input name="name" required maxLength={140} placeholder="Academic Writing" />
                  </label>
                  <label>
                    Credit hours
                    <input name="creditHours" type="number" min={0.5} max={99} step={0.5} />
                  </label>
                  <label className="foundation-check">
                    <input type="checkbox" name="active" defaultChecked /> Active
                  </label>
                  <button className="primary-button" type="submit" disabled={busy}>
                    <Plus size={15} />
                    Add subject
                  </button>
                </form>
                <div className="foundation-list">
                  {props.subjects.map(subject => (
                    <div className="foundation-row" key={subject.id}>
                      <span>
                        <strong>{subject.name}</strong>
                        <small>
                          <span className="mono">{subject.code}</span> ·{' '}
                          {props.programs.find(program => program.id === subject.program_id)?.name ??
                            'Shared subject'}
                          {subject.credit_hours ? ` · ${subject.credit_hours} credits` : ''}
                        </small>
                      </span>
                      <span className="foundation-status">{subject.active ? 'Active' : 'Inactive'}</span>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}

          {tab === 'teaching' && (
            <div className="foundation-content">
              <section className="panel foundation-panel">
                <div className="panel-heading">
                  <div>
                    <h2>Teacher account links</h2>
                    <p>Connect an active teacher membership to its staff profile before enabling teacher access.</p>
                  </div>
                  <ShieldCheck size={18} />
                </div>
                {teacherOptions.length === 0 ||
                props.memberships.filter(item => item.active && item.role === 'teacher').length === 0 ? (
                  <p className="foundation-empty">
                    Add an active teacher and send a teacher account invitation first.
                  </p>
                ) : (
                  <form
                    className="foundation-inline-form"
                    onSubmit={event => submit(event, data => linkTeacherAccount(props.institutionId, data))}
                  >
                    <label>
                      Teacher profile
                      <select name="staffId" required defaultValue="">
                        <option value="" disabled>
                          Select staff profile
                        </option>
                        {teacherOptions.map(person => (
                          <option key={person.id} value={person.id}>
                            {person.full_name} · {person.employee_number}
                            {person.user_id ? ' · linked' : ''}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Teacher account
                      <select name="userId" required defaultValue="">
                        <option value="" disabled>
                          Select invited account
                        </option>
                        {props.memberships
                          .filter(item => item.active && item.role === 'teacher')
                          .map(item => (
                            <option key={item.id} value={item.user_id}>
                              {item.user_id}
                            </option>
                          ))}
                      </select>
                    </label>
                    <button className="primary-button" type="submit" disabled={busy}>
                      <Check size={15} />
                      Link account
                    </button>
                  </form>
                )}
              </section>

              <section className="panel foundation-panel">
                <div className="panel-heading">
                  <div>
                    <h2>Teacher class assignments</h2>
                    <p>Assign active teacher accounts to institution classes and sections.</p>
                  </div>
                  <Users size={18} />
                </div>
                {teacherOptions.length === 0 || props.classes.length === 0 || props.years.length === 0 ? (
                  <p className="foundation-empty">
                    Add active teachers, classes and an academic year first.
                  </p>
                ) : (
                  <form
                    className="foundation-inline-form"
                    onSubmit={event => recordForm(event, 'teacher_class')}
                  >
                    <label>
                      Teacher
                      <select name="teacherId" required defaultValue="">
                        <option value="" disabled>
                          Select teacher
                        </option>
                        {teacherOptions.map(person => (
                          <option key={person.id} value={person.id}>
                            {person.full_name} · {person.employee_number}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Class
                      <select name="classId" required defaultValue="">
                        <option value="" disabled>
                          Select class
                        </option>
                        {props.classes.map(item => (
                          <option key={item.id} value={item.id}>
                            {classLabel(item)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Academic year
                      <select name="academicYearId" required defaultValue="">
                        <option value="" disabled>
                          Select year
                        </option>
                        {props.years.map(item => (
                          <option key={item.id} value={item.id}>
                            {item.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Section
                      <select name="sectionId" defaultValue="">
                        <option value="">All sections</option>
                        {props.sections.map(item => (
                          <option key={item.id} value={item.id}>
                            {props.classes.find(c => c.id === item.class_id)?.name} · {item.code}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button className="primary-button" type="submit" disabled={busy}>
                      <Plus size={15} />
                      Assign class
                    </button>
                  </form>
                )}
                <div className="foundation-list">
                  {props.classAssignments.map(item => (
                    <div className="foundation-row" key={item.id}>
                      <span>
                        <strong>
                          {props.staff.find(person => person.id === item.teacher_id)?.full_name ?? 'Teacher'}
                        </strong>
                        <small>
                          {props.classes.find(c => c.id === item.class_id)?.name ?? 'Class'} ·{' '}
                          {yearLabel(item.academic_year_id)}
                        </small>
                      </span>
                      <span className="foundation-status">
                        {props.sections.find(section => section.id === item.section_id)?.code ?? 'All sections'}
                      </span>
                    </div>
                  ))}
                </div>
              </section>

              <section className="panel foundation-panel">
                <div className="panel-heading">
                  <div>
                    <h2>Teacher subject assignments</h2>
                    <p>Bind each subject to the class, year and responsible teacher.</p>
                  </div>
                  <BookOpenCheck size={18} />
                </div>
                {teacherOptions.length === 0 || props.classes.length === 0 || props.subjects.length === 0 ? (
                  <p className="foundation-empty">
                    Add active teachers, classes and subjects first.
                  </p>
                ) : (
                  <form
                    className="foundation-inline-form"
                    onSubmit={event => recordForm(event, 'teacher_subject')}
                  >
                    <label>
                      Teacher
                      <select name="teacherId" required defaultValue="">
                        <option value="" disabled>
                          Select teacher
                        </option>
                        {teacherOptions.map(person => (
                          <option key={person.id} value={person.id}>
                            {person.full_name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Subject
                      <select name="subjectId" required defaultValue="">
                        <option value="" disabled>
                          Select subject
                        </option>
                        {props.subjects.map(item => (
                          <option key={item.id} value={item.id}>
                            {item.code} · {item.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Class
                      <select name="classId" required defaultValue="">
                        <option value="" disabled>
                          Select class
                        </option>
                        {props.classes.map(item => (
                          <option key={item.id} value={item.id}>
                            {classLabel(item)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Academic year
                      <select name="academicYearId" required defaultValue="">
                        <option value="" disabled>
                          Select year
                        </option>
                        {props.years.map(item => (
                          <option key={item.id} value={item.id}>
                            {item.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Section
                      <select name="sectionId" defaultValue="">
                        <option value="">All sections</option>
                        {props.sections.map(item => (
                          <option key={item.id} value={item.id}>
                            {item.code}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button className="primary-button" type="submit" disabled={busy}>
                      <Plus size={15} />
                      Assign subject
                    </button>
                  </form>
                )}
                <div className="foundation-list">
                  {props.subjectAssignments.map(item => (
                    <div className="foundation-row" key={item.id}>
                      <span>
                        <strong>
                          {props.staff.find(person => person.id === item.teacher_id)?.full_name ?? 'Teacher'}
                        </strong>
                        <small>
                          {props.subjects.find(subject => subject.id === item.subject_id)?.name ?? 'Subject'} ·{' '}
                          {props.classes.find(c => c.id === item.class_id)?.name ?? 'Class'}
                        </small>
                      </span>
                      <span className="foundation-status">{yearLabel(item.academic_year_id)}</span>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}

          {tab === 'students' && (
            <div className="foundation-content">
              <section className="panel foundation-panel">
                <div className="panel-heading">
                  <div>
                    <h2>Student profile</h2>
                    <p>Update personal details and assign normalized academic relationships.</p>
                  </div>
                  <UsersRound size={18} />
                </div>
                {props.students.length === 0 ? (
                  <p className="foundation-empty">
                    Create a student record first in Student Management.
                  </p>
                ) : (
                  <>
                    <label className="foundation-student-select">
                      Student
                      <select
                        value={selectedStudent}
                        onChange={event => setSelectedStudent(event.target.value)}
                      >
                        {props.students.map(student => (
                          <option key={student.id} value={student.id}>
                            {student.admission_number} · {student.full_name}
                          </option>
                        ))}
                      </select>
                    </label>
                    {currentStudent && (
                      <form
                        key={currentStudent.id}
                        className="admission-form"
                        onSubmit={event =>
                          submit(event, data =>
                            updateStudentFoundationProfile(props.institutionId, currentStudent.id, data)
                          )
                        }
                      >
                        <div className="admission-fields">
                          <label>
                            Date of birth
                            <input
                              type="date"
                              name="dateOfBirth"
                              defaultValue={currentStudent.date_of_birth ?? ''}
                            />
                          </label>
                          <label>
                            Gender
                            <select name="gender" defaultValue={currentStudent.gender ?? ''}>
                              <option value="">Not specified</option>
                              <option value="female">Female</option>
                              <option value="male">Male</option>
                              <option value="non_binary">Non-binary</option>
                              <option value="prefer_not_to_say">Prefer not to say</option>
                            </select>
                          </label>
                          <label>
                            Email
                            <input
                              type="email"
                              name="email"
                              maxLength={254}
                              defaultValue={currentStudent.email ?? ''}
                            />
                          </label>
                          <label>
                            Phone
                            <input
                              type="tel"
                              name="phone"
                              maxLength={40}
                              defaultValue={currentStudent.phone ?? ''}
                            />
                          </label>
                          <label>
                            Program
                            <select name="programId" defaultValue={currentStudent.program_id ?? ''}>
                              <option value="">Not assigned</option>
                              {props.programs.map(item => (
                                <option key={item.id} value={item.id}>
                                  {item.name}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label>
                            Academic year
                            <select
                              name="academicYearId"
                              defaultValue={currentStudent.academic_year_id ?? ''}
                            >
                              <option value="">Not assigned</option>
                              {props.years.map(item => (
                                <option key={item.id} value={item.id}>
                                  {item.name}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label>
                            Class
                            <select name="classId" defaultValue={currentStudent.class_id ?? ''}>
                              <option value="">Not assigned</option>
                              {props.classes.map(item => (
                                <option key={item.id} value={item.id}>
                                  {classLabel(item)}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label>
                            Section
                            <select name="sectionId" defaultValue={currentStudent.section_id ?? ''}>
                              <option value="">Not assigned</option>
                              {sectionOptions().map(item => (
                                <option key={item.id} value={item.id}>
                                  {item.code}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="foundation-full">
                            Address
                            <textarea
                              name="address"
                              maxLength={500}
                              defaultValue={currentStudent.address ?? ''}
                            />
                          </label>
                        </div>
                        <div className="dialog-actions">
                          <button className="primary-button" type="submit" disabled={busy}>
                            <Save size={15} />
                            Save student profile
                          </button>
                          <button
                            className="outline-button"
                            type="button"
                            disabled={busy}
                            onClick={archiveSelectedStudent}
                          >
                            Archive student
                          </button>
                        </div>
                      </form>
                    )}
                  </>
                )}
              </section>

              <section className="panel foundation-panel">
                <div className="panel-heading">
                  <div>
                    <h2>Guardians &amp; relationships</h2>
                    <p>
                      Connect guardian records to students; parent login access stays unverified until explicitly linked to an account.
                    </p>
                  </div>
                  <Users size={18} />
                </div>
                {props.students.length === 0 ? (
                  <p className="foundation-empty">Add students before linking guardians.</p>
                ) : (
                  <form
                    className="foundation-inline-form"
                    onSubmit={event =>
                      submit(event, data => linkStudentGuardian(props.institutionId, selectedGuardian, data))
                    }
                  >
                    <label>
                      Student
                      <select
                        value={selectedGuardian}
                        onChange={event => setSelectedGuardian(event.target.value)}
                      >
                        {props.students.map(student => (
                          <option key={student.id} value={student.id}>
                            {student.admission_number} · {student.full_name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Guardian name
                      <input name="fullName" required maxLength={150} />
                    </label>
                    <label>
                      Relationship
                      <input name="relationship" required maxLength={60} placeholder="Parent / guardian" />
                    </label>
                    <label>
                      Email
                      <input name="email" type="email" maxLength={254} />
                    </label>
                    <label>
                      Phone
                      <input name="phone" type="tel" maxLength={40} />
                    </label>
                    <label className="foundation-check">
                      <input type="checkbox" name="isPrimary" /> Primary guardian
                    </label>
                    <button className="primary-button" type="submit" disabled={busy}>
                      <Plus size={15} />
                      Add guardian
                    </button>
                  </form>
                )}

                {props.guardians.length > 0 &&
                  props.memberships.some(item => item.active && item.role === 'parent') && (
                    <form
                      className="foundation-inline-form foundation-subform"
                      onSubmit={event => submit(event, data => linkGuardianAccount(props.institutionId, data))}
                    >
                      <label>
                        Guardian profile
                        <select name="guardianId" required defaultValue="">
                          <option value="" disabled>
                            Select guardian
                          </option>
                          {props.guardians.map(guardian => (
                            <option key={guardian.id} value={guardian.id}>
                              {guardian.full_name}
                              {guardian.verified_at ? ' · verified' : ''}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Parent account
                        <select name="userId" required defaultValue="">
                          <option value="" disabled>
                            Select parent account
                          </option>
                          {props.memberships
                            .filter(item => item.active && item.role === 'parent')
                            .map(item => (
                              <option key={item.id} value={item.user_id}>
                                {item.user_id}
                              </option>
                            ))}
                        </select>
                      </label>
                      <button className="outline-button" type="submit" disabled={busy}>
                        <ShieldCheck size={15} />
                        Verify &amp; link account
                      </button>
                    </form>
                  )}

                {props.guardians.length > 0 && (
                  <div className="foundation-list">
                    {props.guardians.map(guardian => (
                      <div className="foundation-row" key={guardian.id}>
                        <span>
                          <strong>{guardian.full_name}</strong>
                          <small>
                            {guardian.relationship ?? 'Guardian'} ·{' '}
                            {guardian.email ?? guardian.phone ?? 'No contact details'} ·{' '}
                            {props.guardianLinks
                              .filter(link => link.guardian_id === guardian.id)
                              .map(
                                link =>
                                  props.students.find(student => student.id === link.student_id)?.full_name ??
                                  'Student'
                              )
                              .join(', ') || 'No linked students'}
                          </small>
                        </span>
                        <span className="foundation-status">
                          {guardian.verified_at ? 'Verified' : 'Unverified'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {tab === 'accounts' && (
            <div className="foundation-content">
              <section className="panel foundation-panel">
                <div className="panel-heading">
                  <div>
                    <h2>Institution account and role</h2>
                    <p>
                      Link a registered Supabase account to this institution. Account IDs are UUIDs from the sign-in identity; this never grants cross-institution access.
                    </p>
                  </div>
                  <ShieldCheck size={18} />
                </div>
                <form
                  className="foundation-inline-form"
                  onSubmit={event => submit(event, data => inviteInstitutionAccount(props.institutionId, data))}
                >
                  <label>
                    Invite by email
                    <input name="email" type="email" required maxLength={254} placeholder="colleague@college.edu" />
                  </label>
                  <label>
                    Initial role
                    <select name="role" defaultValue="staff">
                      <option value="super_admin">Super Administrator</option>
                      <option value="admin">College Administrator</option>
                      <option value="principal">Principal</option>
                      <option value="academic_coordinator">Academic Coordinator</option>
                      <option value="accountant">Accounts Administrator</option>
                      <option value="hr_manager">HR Manager</option>
                      <option value="admission_officer">Admission Officer</option>
                      <option value="staff">Staff</option>
                      <option value="teacher">Teacher</option>
                      <option value="librarian">Librarian</option>
                      <option value="receptionist">Receptionist</option>
                      <option value="parent">Parent / Guardian</option>
                      <option value="student">Student</option>
                    </select>
                  </label>
                  <button className="primary-button" type="submit" disabled={busy}>
                    <Plus size={15} />
                    Send invitation
                  </button>
                </form>

                <form
                  className="foundation-inline-form foundation-subform"
                  onSubmit={event => submit(event, data => setMembershipRole(props.institutionId, data))}
                >
                  <label>
                    Account UUID
                    <input
                      name="userId"
                      required
                      pattern="[0-9a-fA-F-]{36}"
                      placeholder="00000000-0000-0000-0000-000000000000"
                    />
                  </label>
                  <label>
                    Institution role
                    <select name="role" defaultValue="staff">
                      <option value="super_admin">Super Administrator</option>
                      <option value="admin">College Administrator</option>
                      <option value="principal">Principal</option>
                      <option value="academic_coordinator">Academic Coordinator</option>
                      <option value="accountant">Accounts Administrator</option>
                      <option value="hr_manager">HR Manager</option>
                      <option value="admission_officer">Admission Officer</option>
                      <option value="staff">Staff</option>
                      <option value="teacher">Teacher</option>
                      <option value="librarian">Librarian</option>
                      <option value="receptionist">Receptionist</option>
                      <option value="parent">Parent / Guardian</option>
                      <option value="student">Student</option>
                    </select>
                  </label>
                  <button className="primary-button" type="submit" disabled={busy}>
                    <Plus size={15} />
                    Assign access
                  </button>
                </form>

                {props.students.length > 0 &&
                  props.memberships.some(item => item.active && item.role === 'student') && (
                    <form
                      className="foundation-inline-form foundation-subform"
                      onSubmit={event => submit(event, data => linkStudentAccount(props.institutionId, data))}
                    >
                      <label>
                        Student record
                        <select name="studentId" required defaultValue="">
                          <option value="" disabled>Select student</option>
                          {props.students.map(s => (
                            <option key={s.id} value={s.id}>{s.admission_number} · {s.full_name}</option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Student account
                        <select name="userId" required defaultValue="">
                          <option value="" disabled>Select student login UUID</option>
                          {props.memberships
                            .filter(item => item.active && item.role === 'student')
                            .map(item => (
                              <option key={item.id} value={item.user_id}>{item.user_id}</option>
                            ))}
                        </select>
                      </label>
                      <button className="outline-button" type="submit" disabled={busy}>
                        <ShieldCheck size={15} /> Link student login
                      </button>
                    </form>
                  )}

                <div className="foundation-list">
                  {props.memberships.map(item => (
                    <div className="foundation-row" key={item.id}>
                      <span>
                        <strong className="mono" style={{ fontSize: 12 }}>
                          {item.user_id}
                        </strong>
                        <small>Role: {item.role}</small>
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span className={item.active ? 'foundation-status' : 'foundation-current'}>
                          {item.active ? item.role : 'Deactivated'}
                        </span>
                        <button
                          type="button"
                          className="outline-button"
                          style={{ padding: '4px 10px', fontSize: 11 }}
                          disabled={busy}
                          onClick={() => setAccountActivation(props.institutionId, item.user_id, !item.active).then(() => router.refresh())}
                        >
                          {item.active ? 'Deactivate' : 'Activate'}
                        </button>
                      </div>
                    </div>
                  ))}
                  {props.memberships.length === 0 && (
                    <p className="foundation-empty">No memberships could be listed.</p>
                  )}
                </div>
              </section>

              <section className="setup-banner">
                <div className="setup-icon">
                  <ShieldCheck size={18} />
                </div>
                <div className="setup-text">
                  <strong>Account invitation boundary</strong>
                  <p>
                    Role assignment links existing authenticated accounts. Invitations and password creation are handled through Supabase Auth; no password or service credential is exposed in this admin form.
                  </p>
                </div>
              </section>
            </div>
          )}

          {tab === 'audit' && (
            <div className="foundation-content">
              <section className="panel foundation-panel">
                <div className="panel-heading">
                  <div>
                    <h2>Immutable Audit Logs</h2>
                    <p>Security, financial, attendance, evaluation, and administrative events (read-only).</p>
                  </div>
                  <ShieldCheck size={18} />
                </div>
                {!props.auditLogs?.length ? (
                  <p className="foundation-empty">No audit events recorded yet.</p>
                ) : (
                  <div className="admission-table-wrap">
                    <table className="admission-table">
                      <thead>
                        <tr><th>TIMESTAMP</th><th>MODULE</th><th>ACTION</th><th>SUMMARY</th><th>ACTOR / IP</th></tr>
                      </thead>
                      <tbody>
                        {props.auditLogs.map(log => (
                          <tr key={log.id}>
                            <td className="mono" style={{ fontSize: 11 }}>{log.created_at.slice(0, 19).replace('T', ' ')}</td>
                            <td>{log.module_name}</td>
                            <td className="mono" style={{ fontSize: 11 }}>{log.action_name}</td>
                            <td>{log.summary}</td>
                            <td className="mono" style={{ fontSize: 11 }}>{log.actor_user_id?.slice(0, 8) ?? 'System'}{log.ip_address ? ` · ${log.ip_address}` : ''}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}
        </>
      )}

      <div className="panel-footer foundation-footnote">
        Institution data is tenant-scoped. Academic relationships are stored by ID; legacy free-text student program labels are preserved for existing records.
      </div>
    </>
  )
}
