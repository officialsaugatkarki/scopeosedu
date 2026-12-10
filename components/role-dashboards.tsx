'use client'

import { useState } from 'react'
import {
  Activity,
  ArrowRight,
  Banknote,
  Bell,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  FileText,
  GraduationCap,
  MessageSquare,
  ShieldCheck,
  Users,
  WalletCards,
} from 'lucide-react'
import { nepalDateKey } from '@/lib/nepal-date'
import type {
  AssignmentRecord,
  AssignmentSubmission,
  ConversationRecord,
  FeeInvoice,
  FeeInvoicePayment,
  InstitutionalExpense,
  NoticeItem,
  StudyGroup,
  SubmissionEvaluation,
} from '@/lib/erp-types'
import type { Book, Copy, Loan, Student } from '@/components/library-workspace'
import type { Attendance, FeeCharge, FeePayment } from '@/components/attendance-fees'
import type { Examination, ExaminationMark } from '@/components/examinations-workspace'
import type { TimetableEvent } from '@/components/timetable-workspace'

const money = (paisa: number) =>
  `NPR ${(paisa / 100).toLocaleString('en-NP', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export function AccountsDashboard({
  payments,
  invoicePayments,
  invoices,
  charges,
  expenses,
  students,
  onNavigate,
}: {
  payments: FeePayment[]
  invoicePayments: FeeInvoicePayment[]
  invoices: FeeInvoice[]
  charges: FeeCharge[]
  expenses: InstitutionalExpense[]
  students: Student[]
  onNavigate: (tab: string) => void
}) {
  const today = nepalDateKey()
  const monthPrefix = today.slice(0, 7)

  const invPaidToday = invoicePayments
    .filter(p => p.status === 'completed' && p.amount_paisa > 0 && p.recorded_at.slice(0, 10) === today)
    .reduce((s, p) => s + p.amount_paisa, 0)
  const legPaidToday = payments
    .filter(p => p.recorded_at.slice(0, 10) === today)
    .reduce((s, p) => s + p.amount_paisa, 0)
  const todayCollection = invPaidToday + legPaidToday

  const invPaidMonth = invoicePayments
    .filter(p => p.status === 'completed' && p.amount_paisa > 0 && p.recorded_at.slice(0, 7) === monthPrefix)
    .reduce((s, p) => s + p.amount_paisa, 0)
  const legPaidMonth = payments
    .filter(p => p.recorded_at.slice(0, 7) === monthPrefix)
    .reduce((s, p) => s + p.amount_paisa, 0)
  const monthCollection = invPaidMonth + legPaidMonth

  const invoiceOutstanding = invoices.reduce((s, i) => s + Math.max(0, i.total_paisa - i.paid_paisa), 0)
  const chargeOutstanding = charges.reduce((s, c) => {
    const paid = payments.filter(p => p.charge_id === c.id).reduce((sum, p) => sum + p.amount_paisa, 0)
    return s + Math.max(0, c.amount_paisa - paid)
  }, 0)
  const totalOutstanding = invoiceOutstanding + chargeOutstanding
  const totalExpenses = expenses.filter(e => e.status === 'posted').reduce((s, e) => s + e.amount_paisa, 0)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="metrics">
        <article className="metric">
          <div className="metric-top"><span>Today&apos;s collection</span><Banknote size={16} /></div>
          <strong className="tabular">{money(todayCollection)}</strong>
          <small>{today} Nepal Time</small>
        </article>
        <article className="metric">
          <div className="metric-top"><span>Monthly collection</span><WalletCards size={16} /></div>
          <strong className="tabular">{money(monthCollection)}</strong>
          <small>Month {monthPrefix}</small>
        </article>
        <article className="metric">
          <div className="metric-top"><span>Outstanding fees</span></div>
          <strong className="tabular">{money(totalOutstanding)}</strong>
          <small>{invoices.filter(i => i.status !== 'paid').length} pending invoices</small>
        </article>
        <article className="metric">
          <div className="metric-top"><span>Posted expenses</span></div>
          <strong className="tabular">{money(totalExpenses)}</strong>
          <small>{expenses.length} recorded vouchers</small>
        </article>
      </div>

      <div className="bento-bottom-twin">
        <section className="panel" style={{ padding: 20 }}>
          <div className="bento-card-head" style={{ marginBottom: 12 }}>
            <div>
              <h2>Recent Fee Receipts</h2>
              <p>Immutable payment records &amp; PDF receipts</p>
            </div>
            <button type="button" className="outline-button" onClick={() => onNavigate('Fees & Payments')}>
              Open Fees <ArrowRight size={13} />
            </button>
          </div>
          {invoicePayments.length === 0 ? (
            <div className="empty-row">No invoice payments recorded yet.</div>
          ) : (
            <div className="foundation-list">
              {invoicePayments.slice(0, 6).map(p => {
                const st = students.find(s => s.id === p.student_id)
                return (
                  <div key={p.id} className="foundation-row">
                    <span>
                      <strong>{p.receipt_number} · {st?.full_name ?? 'Student'}</strong>
                      <small>{p.method.replace('_', ' ')} · {p.recorded_at.slice(0, 10)}</small>
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <strong className="tabular">{money(p.amount_paisa)}</strong>
                      <a className="outline-button" style={{ padding: '4px 10px', fontSize: 11 }} href={`/api/receipts/${p.id}`}>
                        PDF
                      </a>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>

        <section className="panel" style={{ padding: 20 }}>
          <div className="bento-card-head" style={{ marginBottom: 12 }}>
            <div>
              <h2>Recent Expenses &amp; Pending Dues</h2>
              <p>Operational expenditures &amp; overdue invoices</p>
            </div>
            <button type="button" className="outline-button" onClick={() => onNavigate('Accounting')}>
              Accounting <ArrowRight size={13} />
            </button>
          </div>
          <div className="foundation-list">
            {expenses.slice(0, 4).map(exp => (
              <div key={exp.id} className="foundation-row">
                <span>
                  <strong>{exp.expense_number} · {exp.category_name}</strong>
                  <small>{exp.description} · {exp.expense_date}</small>
                </span>
                <strong className="tabular">{money(exp.amount_paisa)}</strong>
              </div>
            ))}
            {expenses.length === 0 && (
              <div className="empty-row">No expenses recorded yet.</div>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}

export function TeacherDashboard({
  timetable,
  assignments,
  submissions,
  evaluations,
  exams,
  studyGroups,
  conversations,
  students,
  onNavigate,
}: {
  timetable: TimetableEvent[]
  assignments: AssignmentRecord[]
  submissions: AssignmentSubmission[]
  evaluations: SubmissionEvaluation[]
  exams: Examination[]
  studyGroups: StudyGroup[]
  conversations: ConversationRecord[]
  students: Student[]
  onNavigate: (tab: string) => void
}) {
  const today = nepalDateKey()
  const todayClasses = timetable.filter(e => e.event_date === today)
  const evaluatedSubIds = new Set(evaluations.map(e => e.submission_id))
  const pendingEvals = submissions.filter(s => s.is_latest && !evaluatedSubIds.has(s.id))
  const upcomingExams = exams.filter(e => e.exam_date >= today).slice(0, 5)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="metrics">
        <article className="metric">
          <div className="metric-top"><span>Today&apos;s classes</span><CalendarDays size={16} /></div>
          <strong className="tabular">{todayClasses.length}</strong>
          <small>{today} schedule</small>
        </article>
        <article className="metric">
          <div className="metric-top"><span>Assigned students</span><Users size={16} /></div>
          <strong className="tabular">{students.filter(s => s.active).length}</strong>
          <small>Authorized cohorts</small>
        </article>
        <article className="metric">
          <div className="metric-top"><span>Pending evaluations</span><ClipboardCheck size={16} /></div>
          <strong className="tabular">{pendingEvals.length}</strong>
          <small>{assignments.filter(a => a.status === 'published').length} active assessments</small>
        </article>
        <article className="metric">
          <div className="metric-top"><span>Groups &amp; messages</span><MessageSquare size={16} /></div>
          <strong className="tabular">{studyGroups.length}</strong>
          <small>{conversations.length} active channels</small>
        </article>
      </div>

      <div className="bento-bottom-twin">
        <section className="panel" style={{ padding: 20 }}>
          <div className="bento-card-head" style={{ marginBottom: 12 }}>
            <div>
              <h2>Today&apos;s Timetable &amp; Attendance</h2>
              <p>Quick class schedule &amp; register tasks</p>
            </div>
            <button type="button" className="primary-button" onClick={() => onNavigate('Attendance')}>
              Mark attendance
            </button>
          </div>
          {todayClasses.length === 0 ? (
            <div className="empty-row">No timetable sessions scheduled for today ({today}).</div>
          ) : (
            <div className="foundation-list">
              {todayClasses.map(ev => (
                <div key={ev.id} className="foundation-row">
                  <span>
                    <strong>{ev.subject} ({ev.program})</strong>
                    <small className="mono">{ev.starts_at.slice(0, 5)}–{ev.ends_at.slice(0, 5)} · {ev.room || 'Room TBA'}</small>
                  </span>
                  <span className="foundation-status">{ev.event_type}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="panel" style={{ padding: 20 }}>
          <div className="bento-card-head" style={{ marginBottom: 12 }}>
            <div>
              <h2>Recent Submissions &amp; Exams</h2>
              <p>Work awaiting feedback and upcoming exams</p>
            </div>
            <button type="button" className="outline-button" onClick={() => onNavigate('Assignments')}>
              Evaluate work <ArrowRight size={13} />
            </button>
          </div>
          <div className="foundation-list">
            {pendingEvals.slice(0, 3).map(sub => {
              const stu = students.find(s => s.id === sub.student_id)
              const asg = assignments.find(a => a.id === sub.assignment_id)
              return (
                <div key={sub.id} className="foundation-row">
                  <span>
                    <strong>{stu?.full_name || 'Student'} · {asg?.title || 'Assignment'}</strong>
                    <small>Submitted v{sub.version_number} · {sub.submitted_at.slice(0, 10)}</small>
                  </span>
                  <span className="status-pill status-pending">Needs review</span>
                </div>
              )
            })}
            {upcomingExams.slice(0, 2).map(ex => (
              <div key={ex.id} className="foundation-row">
                <span>
                  <strong>Exam: {ex.subject}</strong>
                  <small>{ex.title} · {ex.exam_date}</small>
                </span>
                <span className="foundation-status">{ex.maximum_marks} marks</span>
              </div>
            ))}
            {pendingEvals.length === 0 && upcomingExams.length === 0 && (
              <div className="empty-row">All caught up! No pending evaluations.</div>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}

export function StudentDashboard({
  student,
  attendance,
  timetable,
  assignments,
  submissions,
  evaluations,
  exams,
  marks,
  invoices,
  invoicePayments,
  notices,
  conversations,
  onNavigate,
}: {
  student: Student | null
  attendance: Attendance[]
  timetable: TimetableEvent[]
  assignments: AssignmentRecord[]
  submissions: AssignmentSubmission[]
  evaluations: SubmissionEvaluation[]
  exams: Examination[]
  marks: ExaminationMark[]
  invoices: FeeInvoice[]
  invoicePayments: FeeInvoicePayment[]
  notices: NoticeItem[]
  conversations: ConversationRecord[]
  onNavigate: (tab: string) => void
}) {
  const today = nepalDateKey()
  const myAttendance = student ? attendance.filter(a => a.student_id === student.id) : []
  const presentCount = myAttendance.filter(a => ['present', 'late'].includes(a.status)).length
  const attPct = myAttendance.length ? Math.round((presentCount / myAttendance.length) * 100) : null

  const myLatestSubIds = new Set(
    submissions.filter(s => student && s.student_id === student.id && s.is_latest).map(s => s.assignment_id)
  )
  const pendingAssignments = assignments.filter(a => a.status === 'published' && !myLatestSubIds.has(a.id))
  const todaySchedule = timetable.filter(t => t.event_date === today)
  const publishedExams = exams.filter(e => Boolean(e.published_at))
  const myMarks = marks.filter(m => student && m.student_id === student.id)
  const outstandingFees = invoices
    .filter(i => !student || i.student_id === student.id)
    .reduce((s, i) => s + Math.max(0, i.total_paisa - i.paid_paisa), 0)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="metrics">
        <article className="metric">
          <div className="metric-top"><span>Attendance rate</span><CheckCircle2 size={16} /></div>
          <strong className="tabular">{attPct !== null ? `${attPct}%` : '—'}</strong>
          <small>{myAttendance.length} recorded days</small>
        </article>
        <article className="metric">
          <div className="metric-top"><span>Pending assignments</span><Clock size={16} /></div>
          <strong className="tabular">{pendingAssignments.length}</strong>
          <small>{assignments.filter(a => a.status === 'published').length} published</small>
        </article>
        <article className="metric">
          <div className="metric-top"><span>Fee balance due</span><WalletCards size={16} /></div>
          <strong className="tabular">{money(outstandingFees)}</strong>
          <small>{invoicePayments.length} payment receipts</small>
        </article>
        <article className="metric">
          <div className="metric-top"><span>Study groups</span><MessageSquare size={16} /></div>
          <strong className="tabular">{conversations.length}</strong>
          <small>{notices.length} college notices</small>
        </article>
      </div>

      <div className="bento-bottom-twin">
        <section className="panel" style={{ padding: 20 }}>
          <div className="bento-card-head" style={{ marginBottom: 12 }}>
            <div>
              <h2>Assignments &amp; Today&apos;s Classes</h2>
              <p>Upcoming deadlines &amp; timetable</p>
            </div>
            <button type="button" className="primary-button" onClick={() => onNavigate('Assignments')}>
              Open assignments
            </button>
          </div>
          <div className="foundation-list">
            {todaySchedule.map(ev => (
              <div key={ev.id} className="foundation-row">
                <span>
                  <strong>{ev.subject}</strong>
                  <small className="mono">{ev.starts_at.slice(0, 5)}–{ev.ends_at.slice(0, 5)} · {ev.room || 'Room TBA'}</small>
                </span>
                <span className="foundation-status">Today</span>
              </div>
            ))}
            {pendingAssignments.slice(0, 4).map(a => (
              <div key={a.id} className="foundation-row">
                <span>
                  <strong>{a.title}</strong>
                  <small>Due {a.due_at.slice(0, 16).replace('T', ' ')} · {a.max_marks} marks</small>
                </span>
                <span className="status-pill status-pending">Pending</span>
              </div>
            ))}
            {todaySchedule.length === 0 && pendingAssignments.length === 0 && (
              <div className="empty-row">No classes today or pending assignments.</div>
            )}
          </div>
        </section>

        <section className="panel" style={{ padding: 20 }}>
          <div className="bento-card-head" style={{ marginBottom: 12 }}>
            <div>
              <h2>Published Results, Feedback &amp; Receipts</h2>
              <p>Academic marksheets &amp; fee history</p>
            </div>
            {student && (
              <a className="outline-button" href={`/api/marksheets/${student.id}`}>
                <Download size={13} /> PDF Marksheet
              </a>
            )}
          </div>
          <div className="foundation-list">
            {publishedExams.slice(0, 3).map(ex => {
              const mk = myMarks.find(m => m.examination_id === ex.id)
              if (!mk) return null
              return (
                <div key={ex.id} className="foundation-row">
                  <span>
                    <strong>{ex.subject} · {ex.title}</strong>
                    <small>{ex.exam_date}</small>
                  </span>
                  <strong className="tabular">{mk.marks}/{ex.maximum_marks}</strong>
                </div>
              )
            })}
            {evaluations.filter(ev => ev.published_at).slice(0, 2).map(ev => (
              <div key={ev.id} className="foundation-row">
                <span>
                  <strong>Feedback: {assignments.find(a => a.id === ev.assignment_id)?.title ?? 'Assessment'}</strong>
                  <small>{ev.feedback || 'Evaluated'}</small>
                </span>
                <strong className="tabular">{ev.total_marks} pts</strong>
              </div>
            ))}
            {invoicePayments.slice(0, 2).map(p => (
              <div key={p.id} className="foundation-row">
                <span>
                  <strong>Receipt {p.receipt_number}</strong>
                  <small>{p.recorded_at.slice(0, 10)}</small>
                </span>
                <a className="outline-button" style={{ padding: '4px 10px', fontSize: 11 }} href={`/api/receipts/${p.id}`}>
                  Download PDF
                </a>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}

export function ParentDashboard({
  linkedStudents,
  attendance,
  exams,
  marks,
  invoices,
  invoicePayments,
  notices,
  assignments,
  conversations,
  onNavigate,
}: {
  linkedStudents: Student[]
  attendance: Attendance[]
  exams: Examination[]
  marks: ExaminationMark[]
  invoices: FeeInvoice[]
  invoicePayments: FeeInvoicePayment[]
  notices: NoticeItem[]
  assignments: AssignmentRecord[]
  conversations: ConversationRecord[]
  onNavigate: (tab: string) => void
}) {
  const [selectedStudentId, setSelectedStudentId] = useState(linkedStudents[0]?.id ?? '')
  const activeStudent = linkedStudents.find(s => s.id === selectedStudentId) ?? linkedStudents[0] ?? null

  if (!activeStudent) {
    return (
      <section className="module-empty panel">
        <span className="module-icon"><GraduationCap size={22} /></span>
        <h2>No verified student linked yet</h2>
        <p>Your parent account is active, but an administrator must link and verify your student relationship before academic and fee details become visible.</p>
      </section>
    )
  }

  const stuAtt = attendance.filter(a => a.student_id === activeStudent.id)
  const present = stuAtt.filter(a => ['present', 'late'].includes(a.status)).length
  const attPct = stuAtt.length ? Math.round((present / stuAtt.length) * 100) : null
  const stuInvoices = invoices.filter(i => i.student_id === activeStudent.id)
  const outstanding = stuInvoices.reduce((s, i) => s + Math.max(0, i.total_paisa - i.paid_paisa), 0)
  const stuPayments = invoicePayments.filter(p => p.student_id === activeStudent.id)
  const publishedExams = exams.filter(e => Boolean(e.published_at))
  const stuMarks = marks.filter(m => m.student_id === activeStudent.id)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <section className="panel" style={{ padding: 18, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <small style={{ color: 'var(--muted)', fontWeight: 700, textTransform: 'uppercase' }}>VERIFIED STUDENT PORTAL</small>
          <h2 style={{ fontSize: 18 }}>{activeStudent.full_name}</h2>
          <p style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
            {activeStudent.program} · <span className="mono">{activeStudent.admission_number}</span>
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          {linkedStudents.length > 1 && (
            <select
              className="register-select"
              value={activeStudent.id}
              onChange={e => setSelectedStudentId(e.target.value)}
              aria-label="Select linked student"
            >
              {linkedStudents.map(s => (
                <option key={s.id} value={s.id}>{s.full_name} ({s.admission_number})</option>
              ))}
            </select>
          )}
          <a className="outline-button" href={`/api/marksheets/${activeStudent.id}`}>
            <Download size={14} /> Marksheet PDF
          </a>
          <button type="button" className="primary-button" onClick={() => onNavigate('Messages')}>
            <MessageSquare size={14} /> Message Teacher ({conversations.length})
          </button>
        </div>
      </section>

      <div className="metrics">
        <article className="metric">
          <div className="metric-top"><span>Attendance</span><CheckCircle2 size={16} /></div>
          <strong className="tabular">{attPct !== null ? `${attPct}%` : '—'}</strong>
          <small>{stuAtt.filter(a => a.status === 'absent').length} absences recorded</small>
        </article>
        <article className="metric">
          <div className="metric-top"><span>Published results</span><FileText size={16} /></div>
          <strong className="tabular">{stuMarks.length}</strong>
          <small>{publishedExams.length} published exams</small>
        </article>
        <article className="metric">
          <div className="metric-top"><span>Fee balance</span><WalletCards size={16} /></div>
          <strong className="tabular">{money(outstanding)}</strong>
          <small>{stuPayments.length} receipts available</small>
        </article>
        <article className="metric">
          <div className="metric-top"><span>Notices &amp; tasks</span><Bell size={16} /></div>
          <strong className="tabular">{notices.length}</strong>
          <small>{assignments.filter(a => a.status === 'published').length} active assignments</small>
        </article>
      </div>

      <div className="bento-bottom-twin">
        <section className="panel" style={{ padding: 20 }}>
          <div className="bento-card-head" style={{ marginBottom: 12 }}>
            <div>
              <h2>Published Exam Performance</h2>
              <p>Official verified results</p>
            </div>
          </div>
          <div className="foundation-list">
            {publishedExams.map(ex => {
              const mk = stuMarks.find(m => m.examination_id === ex.id)
              if (!mk) return null
              return (
                <div key={ex.id} className="foundation-row">
                  <span>
                    <strong>{ex.subject} · {ex.title}</strong>
                    <small>{ex.exam_date}</small>
                  </span>
                  <strong className="tabular">{mk.marks}/{ex.maximum_marks}</strong>
                </div>
              )
            })}
            {stuMarks.length === 0 && <div className="empty-row">No published examination marks yet.</div>}
          </div>
        </section>

        <section className="panel" style={{ padding: 20 }}>
          <div className="bento-card-head" style={{ marginBottom: 12 }}>
            <div>
              <h2>Payment Receipts &amp; Notices</h2>
              <p>Downloadable fee receipts</p>
            </div>
          </div>
          <div className="foundation-list">
            {stuPayments.slice(0, 4).map(p => (
              <div key={p.id} className="foundation-row">
                <span>
                  <strong>{p.receipt_number}</strong>
                  <small>{money(p.amount_paisa)} · {p.recorded_at.slice(0, 10)}</small>
                </span>
                <a className="outline-button" style={{ padding: '4px 10px', fontSize: 11 }} href={`/api/receipts/${p.id}`}>
                  PDF Receipt
                </a>
              </div>
            ))}
            {notices.slice(0, 2).map(n => (
              <div key={n.id} className="foundation-row">
                <span>
                  <strong>Notice: {n.title}</strong>
                  <small>{n.category} · {n.publish_at.slice(0, 10)}</small>
                </span>
                <button type="button" className="text-button" onClick={() => onNavigate('Notices')}>Read</button>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}

export function LibrarianDashboard({
  books,
  copies,
  loans,
  students,
  onNavigate,
}: {
  books: Book[]
  copies: Copy[]
  loans: Loan[]
  students: Student[]
  onNavigate: (tab: string) => void
}) {
  const today = nepalDateKey()
  const openLoans = loans.filter(l => !l.returned_at)
  const overdue = openLoans.filter(l => l.due_on < today)
  const availableCount = Math.max(0, copies.length - openLoans.length)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="metrics">
        <article className="metric">
          <div className="metric-top"><span>Total book titles</span><BookOpen size={16} /></div>
          <strong className="tabular">{books.length}</strong>
          <small>{copies.length} physical copies</small>
        </article>
        <article className="metric">
          <div className="metric-top"><span>Available copies</span></div>
          <strong className="tabular">{availableCount}</strong>
          <small>Ready for circulation</small>
        </article>
        <article className="metric">
          <div className="metric-top"><span>Currently issued</span></div>
          <strong className="tabular">{openLoans.length}</strong>
          <small>Active borrowers</small>
        </article>
        <article className="metric">
          <div className="metric-top"><span>Overdue books</span></div>
          <strong className="tabular">{overdue.length}</strong>
          <small>Past return deadline</small>
        </article>
      </div>

      <section className="panel" style={{ padding: 20 }}>
        <div className="bento-card-head" style={{ marginBottom: 12 }}>
          <div>
            <h2>Recent Borrowing &amp; Overdue Activity</h2>
            <p>Live circulation ledger</p>
          </div>
          <button type="button" className="primary-button" onClick={() => onNavigate('Library')}>
            Open Library <ArrowRight size={14} />
          </button>
        </div>
        {loans.length === 0 ? (
          <div className="empty-row">No library circulation records yet.</div>
        ) : (
          <div className="foundation-list">
            {loans.slice(0, 6).map(ln => {
              const cp = copies.find(c => c.id === ln.copy_id)
              const bk = books.find(b => b.id === cp?.book_id)
              const st = students.find(s => s.id === ln.student_id)
              const isOverdue = !ln.returned_at && ln.due_on < today
              return (
                <div key={ln.id} className="foundation-row">
                  <span>
                    <strong>{bk?.title ?? 'Book'} ({cp?.copy_number})</strong>
                    <small>{st?.full_name ?? 'Borrower'} · Issued {ln.issued_on} · Due {ln.due_on}</small>
                  </span>
                  <span className={`status-pill ${ln.returned_at ? 'status-approved' : isOverdue ? 'status-rejected' : 'status-pending'}`}>
                    {ln.returned_at ? 'Returned' : isOverdue ? 'Overdue' : 'On loan'}
                  </span>
                </div>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}

export function SuperAdminSystemStrip({
  institutionId,
  auditCount,
  onOpenAudit,
}: {
  institutionId: string
  auditCount: number
  onOpenAudit: () => void
}) {
  const [health, setHealth] = useState<{ status?: string; latencyMs?: number; databaseConnected?: boolean } | null>(null)
  const [checking, setChecking] = useState(false)

  async function runCheck() {
    setChecking(true)
    try {
      const res = await fetch(`/api/health?institutionId=${encodeURIComponent(institutionId)}`)
      const json = (await res.json()) as { status?: string; latencyMs?: number; databaseConnected?: boolean }
      setHealth(json)
    } finally {
      setChecking(false)
    }
  }

  return (
    <section className="panel" style={{ padding: '14px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span className="progress-icon-pill"><ShieldCheck size={15} /></span>
        <div>
          <strong style={{ fontSize: 13 }}>System Governance &amp; Audit</strong>
          <small style={{ display: 'block', color: 'var(--muted)' }}>
            {auditCount} recent audit events · {health ? `DB ${health.status} (${health.latencyMs}ms)` : 'Click health check to verify DB latency'}
          </small>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" className="outline-button" onClick={runCheck} disabled={checking}>
          <Activity size={13} /> {checking ? 'Checking…' : 'System health'}
        </button>
        <button type="button" className="outline-button" onClick={onOpenAudit}>
          Audit logs ({auditCount})
        </button>
      </div>
    </section>
  )
}
