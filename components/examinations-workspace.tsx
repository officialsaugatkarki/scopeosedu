'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, ArrowRight, CalendarDays, Download, FileText, LockOpen, Plus, X } from 'lucide-react'
import { createExamination, publishExamination, saveExaminationMark, unpublishExamination } from '@/app/examination-actions'
import { calculateGrade } from '@/lib/grading'
import { hasPermission } from '@/lib/rbac-shared'
import type { Student } from '@/components/library-workspace'
import type { GradingScale } from '@/lib/erp-types'
import { PageHeader, PastelBadge } from '@/components/ui/workspace-primitives'
import { useAutoDismiss } from '@/components/ui/toast-system'

export type Examination = {
  id: string
  title: string
  program: string
  subject: string
  exam_date: string
  maximum_marks: number
  published_at: string | null
  practical_max_marks?: number | null
  internal_max_marks?: number | null
  assignment_max_marks?: number | null
}
export type ExaminationMark = {
  id: string
  examination_id: string
  student_id: string
  marks: number
  theory_marks?: number | null
  practical_marks?: number | null
  internal_marks?: number | null
  assignment_marks?: number | null
  attendance_marks?: number | null
  grade_label?: string | null
  grade_point?: number | null
}
type Props = {
  email: string | null
  institutionId: string | null
  role: string | null
  exams: Examination[]
  marks: ExaminationMark[]
  students: Student[]
  gradingScales?: GradingScale[]
  loadError: boolean
  onSignIn: () => void
  onBack: () => void
}

export function ExaminationsWorkspace({
  email,
  institutionId,
  role,
  exams,
  marks,
  students,
  gradingScales = [],
  loadError,
  onSignIn,
  onBack,
}: Props) {
  const router = useRouter()
  const [selectedId, setSelectedId] = useState('')
  const [dialog, setDialog] = useState<'exam' | 'mark' | 'publish' | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  useAutoDismiss(message, () => setMessage(''))
  const [calendarMonth, setCalendarMonth] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1)
  )
  const [selectedDate, setSelectedDate] = useState('')
  const canManageExams = hasPermission(role, 'exams.manage')
  const canEnterMarks = hasPermission(role, 'exams.marks.enter')
  const canPublish = hasPermission(role, 'exams.publish')
  const isPortalViewer = role === 'student' || role === 'parent'
  const authorized = Boolean(email && institutionId && (canManageExams || canEnterMarks || isPortalViewer || hasPermission(role, 'exams.read')))
  const monthStart = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1)
  const calendarStart = new Date(
    calendarMonth.getFullYear(),
    calendarMonth.getMonth(),
    1 - ((monthStart.getDay() + 6) % 7)
  )
  const calendarDays = Array.from({ length: 42 }, (_, index) => {
    const day = new Date(calendarStart)
    day.setDate(day.getDate() + index)
    return day
  })
  const dateKey = (date: Date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  const monthKey = `${calendarMonth.getFullYear()}-${String(calendarMonth.getMonth() + 1).padStart(2, '0')}`
  const monthExams = exams
    .filter(item => item.exam_date.startsWith(monthKey))
    .sort((a, b) => a.exam_date.localeCompare(b.exam_date))
  const listedExams = selectedDate ? exams.filter(item => item.exam_date === selectedDate) : monthExams
  const todayKey = dateKey(new Date())
  const exam = exams.find(item => item.id === selectedId) ?? exams[0]
  const examMarks = marks.filter(item => item.examination_id === exam?.id)
  const eligible = students.filter(student => student.active && student.program === exam?.program)
  const programs = [...new Set(students.filter(student => student.active).map(student => student.program))].sort()

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!institutionId || busy) return
    setBusy(true)
    setMessage('')
    try {
      const form = new FormData(event.currentTarget)
      const result =
        dialog === 'exam'
          ? await createExamination(institutionId, form)
          : dialog === 'publish' && exam
            ? await publishExamination(institutionId, exam.id)
            : await saveExaminationMark(institutionId, form)
      if (result.error) setMessage(result.error)
      else {
        setDialog(null)
        setMessage(
          dialog === 'exam'
            ? 'Examination created.'
            : dialog === 'publish'
              ? 'Results locked.'
              : 'Mark saved.'
        )
        router.refresh()
      }
    } catch {
      setMessage('The change could not be saved. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeader
        breadcrumbs={['Academics', 'Examinations']}
        title="Examinations & Results"
        subtitle="Schedule assessments, record marksheets with GPA grading scales, and manage result publication."
        badge={<PastelBadge tone="blue">Result Register</PastelBadge>}
        actions={
          canManageExams && !loadError ? (
            <button
              type="button"
              className="primary-button"
              onClick={() => {
                setMessage('')
                setDialog('exam')
              }}
              disabled={!programs.length}
            >
              <Plus size={15} /> Create examination
            </button>
          ) : (
            <button type="button" className="outline-button" onClick={onBack}>
              Back to overview
            </button>
          )
        }
      />

      {!authorized ? (
        <section className="module-empty panel">
          <span className="module-icon">
            <FileText size={22} />
          </span>
          <h2>{email ? 'Examination access is unavailable' : 'Sign in to access examinations'}</h2>
          <p>
            {email
              ? 'An active administrator membership is required to view examination records.'
              : 'Examination records are private to authorized institution administrators.'}
          </p>
          {!email && (
            <button type="button" className="primary-button" onClick={onSignIn}>
              Sign in <ArrowRight size={15} />
            </button>
          )}
        </section>
      ) : (
        <>
          <div className="exam-calendar-layout">
            <section className="panel exam-month-panel">
              <div className="exam-calendar-toolbar">
                <div>
                  <small>EXAM CALENDAR</small>
                  <h2>{calendarMonth.toLocaleDateString('en', { month: 'long', year: 'numeric' })}</h2>
                </div>
                <div className="schedule-controls">
                  <button
                    type="button"
                    className="calendar-nav"
                    aria-label="Previous month"
                    onClick={() => {
                      setCalendarMonth(date => new Date(date.getFullYear(), date.getMonth() - 1, 1))
                      setSelectedDate('')
                    }}
                  >
                    <ArrowLeft size={14} />
                  </button>
                  <button
                    type="button"
                    className="calendar-nav"
                    aria-label="Next month"
                    onClick={() => {
                      setCalendarMonth(date => new Date(date.getFullYear(), date.getMonth() + 1, 1))
                      setSelectedDate('')
                    }}
                  >
                    <ArrowRight size={14} />
                  </button>
                </div>
              </div>

              <div className="exam-calendar-grid">
                {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((day, index) => (
                  <span className="exam-weekday" key={`${day}-${index}`}>
                    {day}
                  </span>
                ))}
                {calendarDays.map(day => {
                  const key = dateKey(day)
                  const inMonth = day.getMonth() === calendarMonth.getMonth()
                  const hasExam = exams.some(item => item.exam_date === key)
                  return (
                    <button
                      type="button"
                      key={key}
                      className={`exam-date ${inMonth ? '' : 'outside-month'} ${key === todayKey ? 'today' : ''} ${key === selectedDate ? 'selected' : ''} ${hasExam ? 'has-exam' : ''}`}
                      onClick={() => setSelectedDate(prev => (prev === key ? '' : key))}
                      aria-label={`${day.toLocaleDateString('en', { month: 'long', day: 'numeric' })}${hasExam ? ', exam scheduled' : ''}`}
                      aria-pressed={key === selectedDate}
                    >
                      <span>{day.getDate()}</span>
                      {hasExam && <i />}
                    </button>
                  )
                })}
              </div>

              <div className="exam-month-foot">
                <CalendarDays size={14} />
                <span>
                  {monthExams.length} {monthExams.length === 1 ? 'exam' : 'exams'} this month
                </span>
              </div>
            </section>

            <aside className="panel exam-agenda-panel">
              <div className="panel-heading">
                <div>
                  <h2>{selectedDate ? 'Selected day' : 'Monthly schedule'}</h2>
                  <p>
                    {selectedDate
                      ? new Date(`${selectedDate}T12:00:00`).toLocaleDateString('en', {
                          weekday: 'long',
                          month: 'long',
                          day: 'numeric',
                        })
                      : 'Scheduled assessments for this month'}
                  </p>
                </div>
                {selectedDate && (
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => setSelectedDate('')}
                  >
                    Clear filter
                  </button>
                )}
              </div>

              {listedExams.length ? (
                <div className="exam-agenda-list">
                  {listedExams.slice(0, 5).map((item, index) => (
                    <article className={`exam-agenda-card exam-tone-${index % 3}`} key={item.id}>
                      <div className="exam-agenda-date">
                        <strong>
                          {new Date(`${item.exam_date}T12:00:00`).toLocaleDateString('en', {
                            day: '2-digit',
                          })}
                        </strong>
                        <small>
                          {new Date(`${item.exam_date}T12:00:00`).toLocaleDateString('en', {
                            month: 'short',
                          })}
                        </small>
                      </div>
                      <div className="exam-agenda-info">
                        <strong>{item.subject}</strong>
                        <span>{item.title}</span>
                        <small>
                          {item.program} · {item.maximum_marks} marks
                        </small>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="exam-agenda-empty">
                  {selectedDate ? 'No exams are scheduled for this day.' : 'No exams are scheduled this month.'}
                </div>
              )}
            </aside>
          </div>

          <div className="setup-banner">
            <div className="setup-icon">
              <FileText size={18} />
            </div>
            <div className="setup-text">
              <strong>Examination results</strong>
              <p>
                Create an examination for an existing program, enter marks for active students, then lock the results. Locked results cannot be edited and are not yet available in student or parent portals.
              </p>
            </div>
          </div>

          {message && !dialog && (
            <p className="admission-message" role="status">
              {message}
            </p>
          )}

          {loadError ? (
            <div className="panel empty-row" role="alert">
              Examination records could not be loaded. Refresh the page to try again.
            </div>
          ) : !programs.length && !exams.length ? (
            <div className="panel empty-row">
              Enroll an active student before creating an examination.
            </div>
          ) : (
            <section className="panel">
              <div className="library-toolbar">
                <div>
                  <h2>Results register</h2>
                  <p>
                    {exams.length} {exams.length === 1 ? 'examination' : 'examinations'} · administrator access
                  </p>
                </div>
                {exams.length > 0 && (
                  <label className="register-filters">
                    <span className="sr-only">Choose examination</span>
                    <select
                      className="register-select"
                      value={exam?.id ?? ''}
                      onChange={event => {
                        setSelectedId(event.target.value)
                        setMessage('')
                      }}
                    >
                      {exams.map(item => (
                        <option key={item.id} value={item.id}>
                          {item.title} · {item.subject} · {item.program}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>

              {!exam ? (
                <div className="empty-row">No examinations have been created yet.</div>
              ) : (
                <>
                  <div className="library-toolbar">
                    <div>
                      <h2>
                        {exam.title} · {exam.subject}
                      </h2>
                      <p>
                        {exam.program} · <span className="mono">{exam.exam_date}</span> · Maximum{' '}
                        {exam.maximum_marks} marks ·{' '}
                        <span className={`status-pill ${exam.published_at ? 'status-approved' : 'status-pending'}`}>
                          {exam.published_at ? 'Locked' : 'Draft'}
                        </span>
                      </p>
                    </div>
                    {!exam.published_at && (canEnterMarks || canPublish) && (
                      <div className="library-actions">
                        {canEnterMarks && (
                          <button
                            type="button"
                            className="outline-button"
                            disabled={!eligible.length}
                            onClick={() => {
                              setMessage('')
                              setDialog('mark')
                            }}
                          >
                            Enter mark
                          </button>
                        )}
                        {canPublish && (
                          <button
                            type="button"
                            className="primary-button"
                            disabled={!examMarks.length}
                            onClick={() => {
                              setMessage('')
                              setDialog('publish')
                            }}
                          >
                            Publish results
                          </button>
                        )}
                      </div>
                    )}
                    {exam.published_at && canPublish && (
                      <button
                        type="button"
                        className="outline-button"
                        onClick={async () => {
                          const res = await unpublishExamination(institutionId!, exam.id)
                          setMessage(res.error || 'Results unpublished for revision.')
                          router.refresh()
                        }}
                      >
                        <LockOpen size={13} /> Unpublish
                      </button>
                    )}
                  </div>

                  {examMarks.length === 0 ? (
                    <div className="empty-row">No marks have been entered for this examination.</div>
                  ) : (
                    <div className="admission-table-wrap">
                      <table className="admission-table">
                        <thead>
                          <tr>
                            <th>STUDENT</th>
                            <th>PROGRAM</th>
                            <th>MARKS</th>
                            <th>SCORE / GRADE</th>
                            <th>STATUS</th>
                            <th>MARKSHEET</th>
                          </tr>
                        </thead>
                        <tbody>
                          {examMarks.map(mark => {
                            const student = students.find(item => item.id === mark.student_id)
                            const pct = Math.round((mark.marks / exam.maximum_marks) * 100)
                            const g = calculateGrade(pct, gradingScales)
                            return (
                              <tr key={mark.id}>
                                <td>
                                  <strong>{student?.full_name ?? 'Student unavailable'}</strong>
                                  <small className="mono">{student?.admission_number}</small>
                                </td>
                                <td>{student?.program ?? '—'}</td>
                                <td className="mono">
                                  {mark.marks} / {exam.maximum_marks}
                                  {(mark.practical_marks || mark.internal_marks || mark.assignment_marks) ? (
                                    <small style={{ display: 'block' }}>
                                      Th {mark.theory_marks ?? mark.marks} · Pr {mark.practical_marks ?? 0} · Int {mark.internal_marks ?? 0}
                                    </small>
                                  ) : null}
                                </td>
                                <td style={{ minWidth: 140 }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                    <div className="student-score-track" style={{ flex: 1 }}>
                                      <span style={{ width: `${pct}%` }} />
                                    </div>
                                    <span className="tabular" style={{ fontSize: 11, fontWeight: 600 }}>
                                      {pct}% · {mark.grade_label || g.gradeLabel} ({Number(mark.grade_point ?? g.gradePoint).toFixed(1)})
                                    </span>
                                  </div>
                                </td>
                                <td>
                                  <span
                                    className={`status-pill ${exam.published_at ? 'status-approved' : 'status-pending'}`}
                                  >
                                    {exam.published_at ? 'Published' : 'Draft'}
                                  </span>
                                </td>
                                <td>
                                  {student && (
                                    <a className="outline-button" style={{ padding: '4px 10px', fontSize: 11 }} href={`/api/marksheets/${student.id}`}>
                                      <Download size={11} /> PDF
                                    </a>
                                  )}
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}
            </section>
          )}
        </>
      )}

      {dialog && authorized && (
        <div className="modal-backdrop" onClick={() => !busy && setDialog(null)}>
          <section
            className="admission-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="exam-dialog-title"
            onClick={event => event.stopPropagation()}
          >
            <button
              type="button"
              className="icon-button close"
              aria-label="Close form"
              disabled={busy}
              onClick={() => setDialog(null)}
            >
              <X size={18} />
            </button>
            <p className="eyebrow">EXAMINATION REGISTER</p>
            <h2 id="exam-dialog-title">
              {dialog === 'exam'
                ? 'Create examination'
                : dialog === 'mark'
                  ? 'Enter or update a mark'
                  : 'Lock results'}
            </h2>
            <p className="login-copy">
              {dialog === 'exam'
                ? 'Each examination records marks for one subject and program.'
                : dialog === 'mark'
                  ? `Enter a whole-number mark out of ${exam?.maximum_marks}. Saving an existing student replaces their draft mark.`
                  : 'Locking is permanent. You will not be able to change marks afterward. This does not publish results to a student or parent portal.'}
            </p>
            <form onSubmit={submit} className="admission-form">
              {dialog === 'exam' ? (
                <div className="admission-fields">
                  <label>
                    Examination name
                    <input name="title" required maxLength={150} autoFocus />
                  </label>
                  <label>
                    Subject
                    <input name="subject" required maxLength={150} />
                  </label>
                  <label>
                    Program
                    <select name="program" required>
                      {programs.map(program => (
                        <option key={program} value={program}>
                          {program}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Examination date
                    <input name="date" type="date" required />
                  </label>
                  <label>
                    Maximum marks
                    <input name="maximum" type="number" min="1" max="10000" step="1" required />
                  </label>
                </div>
              ) : dialog === 'mark' && exam ? (
                <div className="admission-fields">
                  <input type="hidden" name="examination" value={exam.id} />
                  <label>
                    Student
                    <select name="student" required>
                      {eligible.map(student => (
                        <option key={student.id} value={student.id}>
                          {student.full_name} · {student.admission_number}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Total marks (or leave blank to sum components below)
                    <input name="marks" type="number" min="0" max={exam.maximum_marks} step="0.5" autoFocus />
                  </label>
                  <label>Theory marks<input name="theoryMarks" type="number" min="0" step="0.5" defaultValue="0" /></label>
                  <label>Practical marks<input name="practicalMarks" type="number" min="0" step="0.5" defaultValue="0" /></label>
                  <label>Internal assessment<input name="internalMarks" type="number" min="0" step="0.5" defaultValue="0" /></label>
                  <label>Assignment / Attendance<input name="assignmentMarks" type="number" min="0" step="0.5" defaultValue="0" /></label>
                </div>
              ) : null}
              {message && (
                <p className="form-error" role="alert">
                  {message}
                </p>
              )}
              <div className="dialog-actions">
                <button
                  type="button"
                  className="outline-button"
                  disabled={busy}
                  onClick={() => setDialog(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="primary-button" disabled={busy}>
                  {busy
                    ? 'Saving…'
                    : dialog === 'exam'
                      ? 'Create examination'
                      : dialog === 'mark'
                        ? 'Save mark'
                        : 'Confirm lock'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  )
}
