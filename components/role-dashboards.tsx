'use client'

import { useState } from 'react'
import {
  Activity,
  ArrowRight,
  Banknote,
  Bell,
  BookMarked,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  FileText,
  GraduationCap,
  Layers,
  MessageSquare,
  ReceiptText,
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
import {
  FolderTile,
  PastelBadge,
  ProgressRingCard,
  StatMetricTile,
  TableScroll,
} from '@/components/ui/workspace-primitives'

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

  const invoiceTotal = invoices.reduce((s, i) => s + i.total_paisa, 0)
  const invoiceCollected = invoices.reduce((s, i) => s + i.paid_paisa, 0)
  const invoiceOutstanding = invoices.reduce((s, i) => s + Math.max(0, i.total_paisa - i.paid_paisa), 0)
  const chargeOutstanding = charges.reduce((s, c) => {
    const paid = payments.filter(p => p.charge_id === c.id).reduce((sum, p) => sum + p.amount_paisa, 0)
    return s + Math.max(0, c.amount_paisa - paid)
  }, 0)
  const totalOutstanding = invoiceOutstanding + chargeOutstanding
  const postedExpenses = expenses.filter(e => e.status === 'posted')
  const totalExpenses = postedExpenses.reduce((s, e) => s + e.amount_paisa, 0)
  const collectionPct = invoiceTotal > 0 ? Math.round((invoiceCollected / invoiceTotal) * 100) : 0
  const paidInvoicesCount = invoices.filter(i => i.status === 'paid').length
  const partialInvoicesCount = invoices.filter(i => i.status === 'partially_paid').length
  const unpaidInvoicesCount = invoices.filter(i => i.status === 'unpaid').length
  const invDenom = Math.max(1, invoices.length)

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatMetricTile
          label="Today's Collection"
          value={money(todayCollection)}
          hint={`${today} · Asia/Kathmandu`}
          tone="mint"
          icon={<Banknote size={18} />}
          onClick={() => onNavigate('Fees & Payments')}
        />
        <StatMetricTile
          label="Monthly Collection"
          value={money(monthCollection)}
          hint={`Period ${monthPrefix}`}
          tone="blue"
          icon={<WalletCards size={18} />}
          onClick={() => onNavigate('Fees & Payments')}
        />
        <StatMetricTile
          label="Outstanding Fees"
          value={money(totalOutstanding)}
          hint={`${invoices.filter(i => i.status !== 'paid').length} pending invoices`}
          tone="cream"
          icon={<Clock size={18} />}
          onClick={() => onNavigate('Fees & Payments')}
        />
        <StatMetricTile
          label="Posted Expenses"
          value={money(totalExpenses)}
          hint={`${postedExpenses.length} active vouchers`}
          tone="peach"
          icon={<ReceiptText size={18} />}
          onClick={() => onNavigate('Accounting')}
        />
      </div>

      <div className="folder-grid">
        <FolderTile
          title="Fee Invoices & Receipts"
          meta={`${invoices.length} invoices · ${invoicePayments.length} receipts`}
          tone="mint"
          badge="Collections"
          icon={<ReceiptText size={18} />}
          onClick={() => onNavigate('Fees & Payments')}
        />
        <FolderTile
          title="General Ledger & Expenses"
          meta={`${expenses.length} expense records`}
          tone="blue"
          badge="Double-Entry"
          icon={<Layers size={18} />}
          onClick={() => onNavigate('Accounting')}
        />
        <FolderTile
          title="Payroll & Disbursements"
          meta="Staff salary runs & bank settlement"
          tone="lavender"
          badge="Payroll"
          icon={<Users size={18} />}
          onClick={() => onNavigate('Payroll')}
        />
        <FolderTile
          title="Financial Reports & Exports"
          meta="Collections, expenses & trial balance"
          tone="cream"
          badge="CSV / PDF"
          icon={<FileText size={18} />}
          onClick={() => onNavigate('Reports')}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 flex flex-col gap-5">
          <section className="saas-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-[16px] font-semibold text-slate-900">Recent Fee Receipts</h2>
                <p className="text-xs text-slate-500">Immutable payment ledger with official PDF receipts</p>
              </div>
              <button type="button" className="outline-button" onClick={() => onNavigate('Fees & Payments')}>
                Open Fee Desk <ArrowRight size={13} />
              </button>
            </div>
            {invoicePayments.length === 0 ? (
              <div className="empty-row text-[14px]">No invoice payments recorded yet.</div>
            ) : (
              <>
                {/* Mobile stacked transaction cards (07_Mobile_Finance.svg) */}
                <div className="grid gap-3 sm:hidden">
                  {invoicePayments.slice(0, 6).map(p => {
                    const st = students.find(s => s.id === p.student_id)
                    const inv = invoices.find(i => i.id === p.invoice_id)
                    const isRev = p.status === 'reversed' || p.amount_paisa < 0
                    return (
                      <div key={p.id} className="rounded-2xl border border-white bg-white/80 p-4 space-y-2 shadow-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <strong className="block text-[15px] font-semibold text-[#17171A] truncate">
                              {st?.full_name ?? 'Student'}
                            </strong>
                            <span className="block text-[12.5px] text-[#77757D] truncate">
                              {st?.program ?? 'Programme'}{inv ? ` · ${inv.invoice_number}` : ''}
                            </span>
                          </div>
                          <PastelBadge tone={isRev ? 'peach' : 'mint'}>
                            {p.amount_paisa < 0 ? 'Reversal' : p.status}
                          </PastelBadge>
                        </div>
                        <div className="flex items-center justify-between pt-2 border-t border-[#DEDDE0]/60 text-[13px]">
                          <span className="text-[#77757D] font-mono">{p.recorded_at.slice(0, 10)}</span>
                          <strong className="text-[16px] font-semibold text-[#17171A] tabular-nums">
                            {money(p.amount_paisa)}
                          </strong>
                        </div>
                        <div className="flex items-center justify-between text-[12px] text-[#77757D]">
                          <span className="font-mono">{p.receipt_number}</span>
                          <a className="font-semibold text-[#17171A] underline underline-offset-2" href={`/api/receipts/${p.id}`}>
                            Download PDF
                          </a>
                        </div>
                      </div>
                    )
                  })}
                </div>

                {/* Desktop readable transaction ledger (03_Finance.svg) */}
                <div className="hidden sm:block">
                  <TableScroll>
                    <table className="w-full text-left border-collapse text-[14px]">
                      <thead>
                        <tr className="border-b border-[#DEDDE0] text-[11.5px] uppercase tracking-[0.07em] text-[#77757D]">
                          <th className="py-3 pr-3">Student &amp; Programme</th>
                          <th className="py-3 pr-3">Invoice / Receipt</th>
                          <th className="py-3 pr-3">Date</th>
                          <th className="py-3 pr-3">Amount</th>
                          <th className="py-3 pr-3">Status</th>
                          <th className="py-3 text-right">Receipt</th>
                        </tr>
                      </thead>
                      <tbody>
                        {invoicePayments.slice(0, 6).map(p => {
                          const st = students.find(s => s.id === p.student_id)
                          const inv = invoices.find(i => i.id === p.invoice_id)
                          const isRev = p.status === 'reversed' || p.amount_paisa < 0
                          return (
                            <tr key={p.id} className="border-b border-[#DEDDE0]/55 last:border-0 hover:bg-[#F7F6F4]/70">
                              <td className="py-3.5 pr-3">
                                <strong className="block text-[14.5px] font-semibold text-[#17171A]">
                                  {st?.full_name ?? 'Student'}
                                </strong>
                                <span className="block text-[12.5px] text-[#77757D]">
                                  {st?.program ?? 'Programme'}{st?.batch_label ? ` · ${st.batch_label}` : ''}
                                </span>
                              </td>
                              <td className="py-3.5 pr-3">
                                <span className="block font-mono text-[13px] font-semibold text-[#29292D]">
                                  {inv?.invoice_number ?? p.receipt_number}
                                </span>
                                <span className="block text-[12px] text-[#77757D] capitalize">
                                  {p.receipt_number} · {p.method.replace('_', ' ')}
                                </span>
                              </td>
                              <td className="py-3.5 pr-3 font-mono text-[13px] text-[#5D5B62] whitespace-nowrap">
                                {p.recorded_at.slice(0, 10)}
                              </td>
                              <td className="py-3.5 pr-3 text-[15px] font-semibold tabular-nums text-[#17171A] whitespace-nowrap">
                                {money(p.amount_paisa)}
                              </td>
                              <td className="py-3.5 pr-3">
                                <PastelBadge tone={isRev ? 'peach' : 'mint'}>
                                  {p.amount_paisa < 0 ? 'Reversal Entry' : p.status}
                                </PastelBadge>
                              </td>
                              <td className="py-3.5 text-right">
                                <a className="outline-button" style={{ padding: '5px 12px', fontSize: 12.5 }} href={`/api/receipts/${p.id}`}>
                                  <Download size={13} /> PDF
                                </a>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </TableScroll>
                </div>
              </>
            )}
          </section>

          <section className="saas-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-[16px] font-semibold text-slate-900">Recent Institutional Expenses</h2>
                <p className="text-xs text-slate-500">Operational expenditures posted to General Ledger</p>
              </div>
              <button type="button" className="outline-button" onClick={() => onNavigate('Accounting')}>
                Open Accounting <ArrowRight size={13} />
              </button>
            </div>
            {expenses.length === 0 ? (
              <div className="empty-row">No expenses recorded yet.</div>
            ) : (
              <div className="foundation-list">
                {expenses.slice(0, 5).map(exp => (
                  <div key={exp.id} className="foundation-row">
                    <span>
                      <strong>{exp.expense_number} · {exp.category_name}</strong>
                      <small>{exp.description} · {exp.expense_date}</small>
                    </span>
                    <div className="flex items-center gap-2.5">
                      <PastelBadge tone={exp.status === 'reversed' ? 'peach' : 'slate'}>{exp.status}</PastelBadge>
                      <strong className="tabular text-slate-900">{money(exp.amount_paisa)}</strong>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <ProgressRingCard
          title="Invoice Recovery Rate"
          subtitle="Live settlement ratio across billed invoices"
          percentage={collectionPct}
          primaryLabel="Collected"
          breakdown={[
            { label: `Paid (${paidInvoicesCount})`, value: Math.round((paidInvoicesCount / invDenom) * 100), tone: 'mint' },
            { label: `Partially Paid (${partialInvoicesCount})`, value: Math.round((partialInvoicesCount / invDenom) * 100), tone: 'cream' },
            { label: `Unpaid (${unpaidInvoicesCount})`, value: Math.round((unpaidInvoicesCount / invDenom) * 100), tone: 'peach' },
          ]}
        />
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
  const latestSubmissions = submissions.filter(s => s.is_latest)
  const evaluatedSubIds = new Set(evaluations.map(e => e.submission_id))
  const pendingEvals = latestSubmissions.filter(s => !evaluatedSubIds.has(s.id))
  const upcomingExams = exams.filter(e => e.exam_date >= today).slice(0, 5)
  const gradedPct = latestSubmissions.length > 0
    ? Math.round(((latestSubmissions.length - pendingEvals.length) / latestSubmissions.length) * 100)
    : 100

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatMetricTile
          label="Today's Classes"
          value={todayClasses.length}
          hint={`${today} timetable`}
          tone="blue"
          icon={<CalendarDays size={18} />}
          onClick={() => onNavigate('Schedule')}
        />
        <StatMetricTile
          label="Assigned Students"
          value={students.filter(s => s.active).length}
          hint="Authorized class cohorts"
          tone="mint"
          icon={<Users size={18} />}
          onClick={() => onNavigate('Attendance')}
        />
        <StatMetricTile
          label="Pending Evaluations"
          value={pendingEvals.length}
          hint={`${assignments.filter(a => a.status === 'published').length} active assessments`}
          tone="cream"
          icon={<ClipboardCheck size={18} />}
          onClick={() => onNavigate('Assignments')}
        />
        <StatMetricTile
          label="Groups & Channels"
          value={studyGroups.length}
          hint={`${conversations.length} active conversations`}
          tone="lavender"
          icon={<MessageSquare size={18} />}
          onClick={() => onNavigate('Messages')}
        />
      </div>

      <div className="folder-grid">
        <FolderTile
          title="Attendance Register"
          meta="Mark & review class attendance"
          tone="mint"
          badge="Daily Task"
          icon={<CheckCircle2 size={18} />}
          onClick={() => onNavigate('Attendance')}
        />
        <FolderTile
          title="Assignments & Rubrics"
          meta={`${pendingEvals.length} awaiting evaluation`}
          tone="lavender"
          badge={`${assignments.length} Total`}
          icon={<ClipboardCheck size={18} />}
          onClick={() => onNavigate('Assignments')}
        />
        <FolderTile
          title="Study Groups & Parents"
          meta={`${studyGroups.length} groups · Verified DMs`}
          tone="blue"
          badge="Messaging"
          icon={<MessageSquare size={18} />}
          onClick={() => onNavigate('Messages')}
        />
        <FolderTile
          title="Examinations & Marks"
          meta={`${exams.length} exam schedules`}
          tone="cream"
          badge="Academics"
          icon={<BookMarked size={18} />}
          onClick={() => onNavigate('Exams')}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-5">
          <section className="saas-card p-5">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-[16px] font-semibold text-slate-900">Today&apos;s Class Timeline</h2>
                <p className="text-xs text-slate-500">Periods scheduled for {today}</p>
              </div>
              <div className="flex gap-2">
                <button type="button" className="outline-button" onClick={() => onNavigate('Live Classes')}>
                  Start Live
                </button>
                <button type="button" className="primary-button" onClick={() => onNavigate('Attendance')}>
                  Mark Attendance
                </button>
              </div>
            </div>
            {todayClasses.length === 0 ? (
              <div className="empty-row">No timetable sessions scheduled for today ({today}).</div>
            ) : (
              <div className="space-y-3">
                {todayClasses.map((ev, idx) => (
                  <div
                    key={ev.id}
                    className="p-3.5 rounded-xl border"
                    style={{
                      backgroundColor: idx % 2 === 0 ? '#EEEDEF' : '#EEEDEF',
                      borderColor: '#D9D7DC',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <PastelBadge tone={idx % 2 === 0 ? 'blue' : 'lavender'}>{ev.event_type}</PastelBadge>
                      <span className="font-mono text-xs font-semibold text-slate-700">
                        {ev.starts_at.slice(0, 5)} – {ev.ends_at.slice(0, 5)}
                      </span>
                    </div>
                    <strong className="block mt-2 text-sm text-slate-900">{ev.subject}</strong>
                    <span className="block text-xs text-slate-600 mt-0.5">{ev.program} · {ev.room || 'Room TBA'}</span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="saas-card p-5">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-[16px] font-semibold text-slate-900">Evaluation Queue</h2>
                <p className="text-xs text-slate-500">Latest submissions &amp; upcoming exams</p>
              </div>
              <button type="button" className="outline-button" onClick={() => onNavigate('Assignments')}>
                Review <ArrowRight size={13} />
              </button>
            </div>
            <div className="foundation-list">
              {pendingEvals.slice(0, 4).map(sub => {
                const stu = students.find(s => s.id === sub.student_id)
                const asg = assignments.find(a => a.id === sub.assignment_id)
                return (
                  <div key={sub.id} className="foundation-row">
                    <span>
                      <strong>{stu?.full_name || 'Student'} · {asg?.title || 'Assignment'}</strong>
                      <small>Version {sub.version_number} · {sub.submitted_at.slice(0, 10)}</small>
                    </span>
                    <PastelBadge tone="cream">Needs review</PastelBadge>
                  </div>
                )
              })}
              {upcomingExams.slice(0, 3).map(ex => (
                <div key={ex.id} className="foundation-row">
                  <span>
                    <strong>Exam: {ex.subject}</strong>
                    <small>{ex.title} · {ex.exam_date}</small>
                  </span>
                  <PastelBadge tone="blue">{ex.maximum_marks} marks</PastelBadge>
                </div>
              ))}
              {pendingEvals.length === 0 && upcomingExams.length === 0 && (
                <div className="empty-row">All caught up! No pending evaluations.</div>
              )}
            </div>
          </section>
        </div>

        <ProgressRingCard
          title="Evaluation Completion"
          subtitle="Graded student submissions ratio"
          percentage={gradedPct}
          primaryLabel="Evaluated"
          breakdown={[
            { label: `Graded (${evaluatedSubIds.size})`, value: gradedPct, tone: 'mint' },
            { label: `Pending (${pendingEvals.length})`, value: 100 - gradedPct, tone: 'cream' },
            { label: `Active Groups (${studyGroups.length})`, value: studyGroups.length > 0 ? 100 : 0, tone: 'lavender' },
          ]}
        />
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
  notices: NoticeItem[]
  conversations: ConversationRecord[]
  onNavigate: (tab: string) => void
}) {
  const today = nepalDateKey()
  const myAttendance = student ? attendance.filter(a => a.student_id === student.id) : []
  const presentCount = myAttendance.filter(a => ['present', 'late'].includes(a.status)).length
  const absentCount = myAttendance.filter(a => a.status === 'absent').length
  const attPct = myAttendance.length ? Math.round((presentCount / myAttendance.length) * 100) : 0

  const myLatestSubIds = new Set(
    submissions.filter(s => student && s.student_id === student.id && s.is_latest).map(s => s.assignment_id)
  )
  const publishedAssignments = assignments.filter(a => a.status === 'published')
  const pendingAssignments = publishedAssignments.filter(a => !myLatestSubIds.has(a.id))
  const overdueAssignments = pendingAssignments.filter(a => a.due_at.slice(0, 10) < today)
  const completedAssignmentsCount = publishedAssignments.length - pendingAssignments.length
  const assignCompletionPct = publishedAssignments.length
    ? Math.round((completedAssignmentsCount / publishedAssignments.length) * 100)
    : 100

  const todaySchedule = timetable.filter(t => t.event_date === today).sort((a, b) => a.starts_at.localeCompare(b.starts_at))
  const upcomingExams = exams.filter(e => e.exam_date >= today)
  const publishedExams = exams.filter(e => Boolean(e.published_at))
  const myMarks = marks.filter(m => student && m.student_id === student.id)
  const avgPct = myMarks.length
    ? Math.round(
        myMarks.reduce((sum, mk) => {
          const ex = exams.find(e => e.id === mk.examination_id)
          return sum + (ex && ex.maximum_marks > 0 ? (mk.marks / ex.maximum_marks) * 100 : 0)
        }, 0) / myMarks.length
      )
    : 0

  return (
    <div className="flex flex-col gap-5">
      {/* Pure Learning-Focused KPI Strip (NO fee balances or admin stats) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatMetricTile
          label="Attendance Rate"
          value={myAttendance.length ? `${attPct}%` : '—'}
          hint={`${presentCount} present · ${absentCount} absent`}
          tone="mint"
          icon={<CheckCircle2 size={18} />}
          onClick={() => onNavigate('Attendance')}
        />
        <StatMetricTile
          label="Pending Assignments"
          value={pendingAssignments.length}
          hint={overdueAssignments.length > 0 ? `${overdueAssignments.length} overdue` : `${publishedAssignments.length} active tasks`}
          tone={overdueAssignments.length > 0 ? 'peach' : 'lavender'}
          icon={<Clock size={18} />}
          onClick={() => onNavigate('Assignments')}
        />
        <StatMetricTile
          label="Upcoming Examinations"
          value={upcomingExams.length}
          hint={`${publishedExams.length} published results`}
          tone="blue"
          icon={<BookMarked size={18} />}
          onClick={() => onNavigate('Exams')}
        />
        <StatMetricTile
          label="Academic Progress"
          value={myMarks.length ? `${avgPct}%` : '—'}
          hint={`${myMarks.length} graded subject${myMarks.length === 1 ? '' : 's'}`}
          tone="cream"
          icon={<GraduationCap size={18} />}
          onClick={() => onNavigate('Results & Marksheets')}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Section A — Today's Learning */}
          <section className="saas-card p-5">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-[16px] font-semibold text-slate-900">Today&apos;s Learning</h2>
                <p className="text-xs text-slate-500">Classes, rooms &amp; teachers for {today}</p>
              </div>
              <div className="flex gap-2">
                <button type="button" className="primary-button" onClick={() => onNavigate('Live Classes')}>
                  Join Live
                </button>
                <button type="button" className="outline-button" onClick={() => onNavigate('Timetable')}>
                  Timetable <ArrowRight size={13} />
                </button>
              </div>
            </div>
            <div className="space-y-2.5">
              {todaySchedule.map((ev, idx) => (
                <div
                  key={ev.id}
                  className="p-3 rounded-xl border"
                  style={{
                    backgroundColor: idx === 0 ? '#EEEDEF' : '#F7F6F4',
                    borderColor: '#D9D7DC',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <PastelBadge tone={idx === 0 ? 'blue' : 'slate'}>{idx === 0 ? 'Next Class' : ev.event_type}</PastelBadge>
                    <span className="font-mono text-xs font-semibold text-slate-700">
                      {ev.starts_at.slice(0, 5)}–{ev.ends_at.slice(0, 5)}
                    </span>
                  </div>
                  <strong className="block mt-1.5 text-sm text-slate-900">{ev.subject}</strong>
                  <span className="block text-xs text-slate-600">
                    {ev.teacher || 'Faculty TBA'} · {ev.room || 'Room TBA'}
                  </span>
                </div>
              ))}
              {todaySchedule.length === 0 && (
                <div className="empty-row">No classes scheduled today. Review upcoming assignments or library readings.</div>
              )}
            </div>
          </section>

          {/* Section B — My Responsibilities */}
          <section className="saas-card p-5">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-[16px] font-semibold text-slate-900">My Responsibilities</h2>
                <p className="text-xs text-slate-500">Assignments, practicals &amp; upcoming deadlines</p>
              </div>
              <button type="button" className="primary-button" onClick={() => onNavigate('Assignments')}>
                Open Work
              </button>
            </div>
            <div className="space-y-2.5">
              {pendingAssignments.slice(0, 4).map(a => {
                const isOverdue = a.due_at.slice(0, 10) < today
                return (
                  <div key={a.id} className={`p-3 rounded-xl border ${isOverdue ? 'border-rose-200 bg-rose-50/60' : 'border-violet-100 bg-violet-50/60'}`}>
                    <div className="flex items-center justify-between gap-2">
                      <PastelBadge tone={isOverdue ? 'peach' : 'lavender'}>
                        {isOverdue ? 'Overdue' : a.assessment_type.replace('_', ' ')}
                      </PastelBadge>
                      <span className="text-xs font-semibold text-slate-600 tabular-nums">{a.max_marks} pts</span>
                    </div>
                    <strong className="block mt-1.5 text-sm text-slate-900">{a.title}</strong>
                    <span className="block text-xs text-slate-600">Due {a.due_at.slice(0, 16).replace('T', ' ')}</span>
                  </div>
                )
              })}
              {pendingAssignments.length === 0 && (
                <div className="empty-row">All caught up! No pending assignments right now.</div>
              )}
            </div>
          </section>

          {/* Section C — Academic Performance & Marksheets */}
          <section className="saas-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-[16px] font-semibold text-slate-900">Academic Performance</h2>
                <p className="text-xs text-slate-500">Published results &amp; teacher evaluation feedback</p>
              </div>
              {student && (
                <a className="outline-button" href={`/api/marksheets/${student.id}`}>
                  <Download size={13} /> Marksheet PDF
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
                    <PastelBadge tone="mint">{mk.marks}/{ex.maximum_marks}</PastelBadge>
                  </div>
                )
              })}
              {evaluations.filter(ev => ev.published_at).slice(0, 2).map(ev => (
                <div key={ev.id} className="foundation-row">
                  <span>
                    <strong>Feedback: {assignments.find(a => a.id === ev.assignment_id)?.title ?? 'Assessment'}</strong>
                    <small>{ev.feedback || 'Evaluated by teacher'}</small>
                  </span>
                  <PastelBadge tone="lavender">{ev.total_marks} pts</PastelBadge>
                </div>
              ))}
              {myMarks.length === 0 && evaluations.filter(ev => ev.published_at).length === 0 && (
                <div className="empty-row">No published examination results or feedback yet.</div>
              )}
            </div>
          </section>

          {/* Section E — Communication & Notices */}
          <section className="saas-card p-5">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-[16px] font-semibold text-slate-900">Announcements &amp; Groups</h2>
                <p className="text-xs text-slate-500">{conversations.length} study group channel{conversations.length === 1 ? '' : 's'}</p>
              </div>
              <button type="button" className="outline-button" onClick={() => onNavigate('Messages')}>
                Groups <ArrowRight size={13} />
              </button>
            </div>
            <div className="foundation-list">
              {notices.slice(0, 4).map(n => (
                <div key={n.id} className="foundation-row">
                  <span>
                    <strong>{n.title}</strong>
                    <small>{n.category} · {n.publish_at.slice(0, 10)}</small>
                  </span>
                  <button type="button" className="text-button" onClick={() => onNavigate('Notices')}>Read</button>
                </div>
              ))}
              {notices.length === 0 && <div className="empty-row">No class notices published yet.</div>}
            </div>
          </section>
        </div>

        <ProgressRingCard
          title="My Learning Progress"
          subtitle={student ? `${student.full_name} · ${student.program}` : 'Personal academic summary'}
          percentage={myAttendance.length ? attPct : assignCompletionPct}
          primaryLabel={myAttendance.length ? 'Attendance' : 'Coursework'}
          breakdown={[
            { label: 'Overall Attendance', value: attPct, tone: 'mint' },
            { label: `Assignments (${completedAssignmentsCount}/${publishedAssignments.length})`, value: assignCompletionPct, tone: 'lavender' },
            { label: `Academic Avg (${myMarks.length} subj)`, value: avgPct, tone: 'blue' },
          ]}
        />
      </div>
    </div>
  )
}

export function PrincipalDashboard({
  students,
  teachersCount,
  attendance,
  admissions,
  exams,
  marks,
  invoices,
  staffAttendance,
  pendingLeavesCount,
  notices,
  onNavigate,
}: {
  students: Student[]
  teachersCount: number
  attendance: Attendance[]
  admissions: { id: string; full_name: string; desired_program: string; status: string }[]
  exams: Examination[]
  marks: ExaminationMark[]
  invoices: FeeInvoice[]
  staffAttendance: { status: string; attendance_date: string }[]
  pendingLeavesCount: number
  notices: NoticeItem[]
  onNavigate: (tab: string) => void
}) {
  const today = nepalDateKey()
  const activeStudents = students.filter(s => s.active)
  const todayAtt = attendance.filter(a => a.attendance_date === today)
  const attBase = todayAtt.length ? todayAtt : attendance
  const presentCount = attBase.filter(a => ['present', 'late'].includes(a.status)).length
  const attPct = attBase.length ? Math.round((presentCount / attBase.length) * 100) : 0

  const avgExamPct = marks.length
    ? Math.round(
        marks.reduce((sum, m) => {
          const ex = exams.find(e => e.id === m.examination_id)
          return sum + (ex && ex.maximum_marks > 0 ? (m.marks / ex.maximum_marks) * 100 : 0)
        }, 0) / marks.length
      )
    : 0

  const pendingAdmissions = admissions.filter(a => !['approved', 'confirmed', 'rejected'].includes(a.status))
  const totalApprovals = pendingAdmissions.length + pendingLeavesCount
  const totalBilled = invoices.reduce((s, i) => s + i.total_paisa, 0)
  const totalCollected = invoices.reduce((s, i) => s + i.paid_paisa, 0)
  const collectionPct = totalBilled > 0 ? Math.round((totalCollected / totalBilled) * 100) : 0

  const staffPresent = staffAttendance.filter(s => s.status === 'present').length
  const programMap = new Map<string, number>()
  for (const s of activeStudents) programMap.set(s.program, (programMap.get(s.program) ?? 0) + 1)
  const topPrograms = [...programMap.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5)

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        <StatMetricTile
          label="Total Students"
          value={activeStudents.length}
          hint={`${students.length} total registered`}
          tone="blue"
          icon={<Users size={18} />}
          onClick={() => onNavigate('Students')}
        />
        <StatMetricTile
          label="Total Teachers"
          value={teachersCount}
          hint={`${staffPresent} staff present logs`}
          tone="mint"
          icon={<GraduationCap size={18} />}
          onClick={() => onNavigate('Teachers & Staff')}
        />
        <StatMetricTile
          label="Student Attendance"
          value={attBase.length ? `${attPct}%` : '—'}
          hint={todayAtt.length ? `Today (${todayAtt.length} marked)` : `${attendance.length} total logs`}
          tone={attPct >= 75 ? 'mint' : 'cream'}
          icon={<CheckCircle2 size={18} />}
          onClick={() => onNavigate('Institutional Reports')}
        />
        <StatMetricTile
          label="Academic Performance"
          value={marks.length ? `${avgExamPct}%` : '—'}
          hint={`${exams.filter(e => Boolean(e.published_at)).length}/${exams.length} exams published`}
          tone="lavender"
          icon={<BookMarked size={18} />}
          onClick={() => onNavigate('Examinations')}
        />
        <StatMetricTile
          label="Pending Approvals"
          value={totalApprovals}
          hint={`${pendingAdmissions.length} admissions · ${pendingLeavesCount} leave requests`}
          tone={totalApprovals > 0 ? 'cream' : 'mint'}
          icon={<Clock size={18} />}
          onClick={() => onNavigate('Admissions')}
        />
        <StatMetricTile
          label="Finance Summary"
          value={totalBilled > 0 ? `${collectionPct}%` : '—'}
          hint={`${money(totalCollected)} collected of ${money(totalBilled)}`}
          tone="blue"
          icon={<Banknote size={18} />}
          onClick={() => onNavigate('Financial Overview')}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-5">
          <section className="saas-card p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-[16px] font-semibold text-slate-900">Department &amp; Program Distribution</h2>
                <p className="text-xs text-slate-500">Live active enrollment across academic cohorts</p>
              </div>
              <button type="button" className="outline-button" onClick={() => onNavigate('Students')}>Roster</button>
            </div>
            <div className="foundation-list">
              {topPrograms.map(([prog, count]) => (
                <div key={prog} className="foundation-row">
                  <span><strong>{prog}</strong><small>{Math.round((count / Math.max(1, activeStudents.length)) * 100)}% of active cohort</small></span>
                  <PastelBadge tone="blue">{count} students</PastelBadge>
                </div>
              ))}
              {topPrograms.length === 0 && <div className="empty-row">No enrolled students yet.</div>}
            </div>
          </section>

          <section className="saas-card p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-[16px] font-semibold text-slate-900">Approvals &amp; Institutional Alerts</h2>
                <p className="text-xs text-slate-500">Items requiring executive oversight</p>
              </div>
              <button type="button" className="outline-button" onClick={() => onNavigate('Admissions')}>Review</button>
            </div>
            <div className="foundation-list">
              {pendingAdmissions.slice(0, 3).map(adm => (
                <div key={adm.id} className="foundation-row">
                  <span><strong>Admission: {adm.full_name}</strong><small>{adm.desired_program}</small></span>
                  <PastelBadge tone="cream">{adm.status.replace('_', ' ')}</PastelBadge>
                </div>
              ))}
              {notices.slice(0, 3).map(n => (
                <div key={n.id} className="foundation-row">
                  <span><strong>{n.title}</strong><small>{n.category} · {n.publish_at.slice(0, 10)}</small></span>
                  <button type="button" className="text-button" onClick={() => onNavigate('Notices')}>View</button>
                </div>
              ))}
              {pendingAdmissions.length === 0 && notices.length === 0 && (
                <div className="empty-row">No pending executive approvals or critical alerts.</div>
              )}
            </div>
          </section>
        </div>

        <ProgressRingCard
          title="Institutional Health Index"
          subtitle="Executive attendance, results & collection overview"
          percentage={Math.round(((attPct || 0) + (avgExamPct || 0) + (collectionPct || 0)) / Math.max(1, [attBase.length > 0, marks.length > 0, totalBilled > 0].filter(Boolean).length))}
          primaryLabel="Composite"
          breakdown={[
            { label: 'Attendance Rate', value: attPct, tone: 'mint' },
            { label: 'Exam Performance', value: avgExamPct, tone: 'lavender' },
            { label: 'Fee Recovery Ratio', value: collectionPct, tone: 'blue' },
          ]}
        />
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
      <section className="module-empty saas-card p-8">
        <span className="module-icon"><GraduationCap size={22} /></span>
        <h2>No verified student linked yet</h2>
        <p>Your parent account is active, but an administrator must formally link and verify your student relationship before academic and fee details become visible.</p>
      </section>
    )
  }

  const stuAtt = attendance.filter(a => a.student_id === activeStudent.id)
  const present = stuAtt.filter(a => ['present', 'late'].includes(a.status)).length
  const attPct = stuAtt.length ? Math.round((present / stuAtt.length) * 100) : 0
  const stuInvoices = invoices.filter(i => i.student_id === activeStudent.id)
  const outstanding = stuInvoices.reduce((s, i) => s + Math.max(0, i.total_paisa - i.paid_paisa), 0)
  const stuTotalBilled = stuInvoices.reduce((s, i) => s + i.total_paisa, 0)
  const stuTotalPaid = stuInvoices.reduce((s, i) => s + i.paid_paisa, 0)
  const feePaidPct = stuTotalBilled > 0 ? Math.round((stuTotalPaid / stuTotalBilled) * 100) : 100
  const stuPayments = invoicePayments.filter(p => p.student_id === activeStudent.id)
  const publishedExams = exams.filter(e => Boolean(e.published_at))
  const stuMarks = marks.filter(m => m.student_id === activeStudent.id)

  return (
    <div className="flex flex-col gap-5">
      <section className="saas-card p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-lg bg-[#17171A] text-white font-mono font-medium grid place-items-center text-sm shrink-0">
            {activeStudent.full_name.slice(0, 2).toUpperCase()}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <PastelBadge tone="mint">Verified Guardian Link</PastelBadge>
              <span className="font-mono text-xs text-slate-500">{activeStudent.admission_number}</span>
            </div>
            <h2 className="text-lg font-bold text-slate-900 mt-1">{activeStudent.full_name}</h2>
            <p className="text-xs text-slate-500">{activeStudent.program} · Roll {activeStudent.roll_number || 'Pending'}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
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
            <Download size={14} /> Official Marksheet PDF
          </a>
          <button type="button" className="primary-button" onClick={() => onNavigate('Messages')}>
            <MessageSquare size={14} /> Teacher &amp; Dept Messages ({conversations.length})
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatMetricTile
          label="Attendance Rate"
          value={stuAtt.length ? `${attPct}%` : '—'}
          hint={`${stuAtt.filter(a => a.status === 'absent').length} absences recorded`}
          tone="mint"
          icon={<CheckCircle2 size={18} />}
        />
        <StatMetricTile
          label="Published Results"
          value={stuMarks.length}
          hint={`${publishedExams.length} published exams`}
          tone="blue"
          icon={<FileText size={18} />}
          onClick={() => onNavigate('Exams')}
        />
        <StatMetricTile
          label="Fee Balance Due"
          value={money(outstanding)}
          hint={`${stuPayments.length} official receipts`}
          tone={outstanding > 0 ? 'cream' : 'mint'}
          icon={<WalletCards size={18} />}
          onClick={() => onNavigate('Fees & Payments')}
        />
        <StatMetricTile
          label="Notices & Assignments"
          value={notices.length}
          hint={`${assignments.filter(a => a.status === 'published').length} active assignments`}
          tone="lavender"
          icon={<Bell size={18} />}
          onClick={() => onNavigate('Notices')}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-5">
          <section className="saas-card p-5">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-[16px] font-semibold text-slate-900">Published Exam Performance</h2>
                <p className="text-xs text-slate-500">Unpublished draft marks stay hidden until release</p>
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
                    <PastelBadge tone="blue">{mk.marks}/{ex.maximum_marks}</PastelBadge>
                  </div>
                )
              })}
              {stuMarks.length === 0 && <div className="empty-row">No published examination marks yet.</div>}
            </div>
          </section>

          <section className="saas-card p-5">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-[16px] font-semibold text-slate-900">Receipts &amp; College Notices</h2>
                <p className="text-xs text-slate-500">Downloadable verified PDF receipts</p>
              </div>
            </div>
            <div className="foundation-list">
              {stuPayments.slice(0, 4).map(p => (
                <div key={p.id} className="foundation-row">
                  <span>
                    <strong>{p.receipt_number}</strong>
                    <small>{money(p.amount_paisa)} · {p.recorded_at.slice(0, 10)}</small>
                  </span>
                  <a className="outline-button" style={{ padding: '4px 10px', fontSize: 11.5 }} href={`/api/receipts/${p.id}`}>
                    <Download size={12} /> PDF
                  </a>
                </div>
              ))}
              {notices.slice(0, 2).map(n => (
                <div key={n.id} className="foundation-row">
                  <span>
                    <strong>{n.title}</strong>
                    <small>{n.category} · {n.publish_at.slice(0, 10)}</small>
                  </span>
                  <button type="button" className="text-button" onClick={() => onNavigate('Notices')}>Read</button>
                </div>
              ))}
            </div>
          </section>
        </div>

        <ProgressRingCard
          title="Student Standing Summary"
          subtitle={activeStudent.full_name}
          percentage={stuAtt.length ? attPct : feePaidPct}
          primaryLabel={stuAtt.length ? 'Attendance' : 'Fees Paid'}
          breakdown={[
            { label: 'Attendance Presence', value: attPct, tone: 'mint' },
            { label: 'Fee Clearance Ratio', value: feePaidPct, tone: 'blue' },
            { label: `Published Exams (${stuMarks.length})`, value: stuMarks.length > 0 ? 100 : 0, tone: 'lavender' },
          ]}
        />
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
  const issuedCopyIds = new Set(openLoans.map(l => l.copy_id))
  const availableCopies = copies.filter(c => !issuedCopyIds.has(c.id)).length
  const availPct = copies.length > 0 ? Math.round((availableCopies / copies.length) * 100) : 100

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatMetricTile
          label="Total Catalog Titles"
          value={books.length}
          hint={`${copies.length} total copies`}
          tone="blue"
          icon={<BookOpen size={18} />}
          onClick={() => onNavigate('Library')}
        />
        <StatMetricTile
          label="Available Copies"
          value={availableCopies}
          hint="Ready on shelf"
          tone="mint"
          icon={<CheckCircle2 size={18} />}
          onClick={() => onNavigate('Library')}
        />
        <StatMetricTile
          label="Currently Issued"
          value={openLoans.length}
          hint="Active circulation"
          tone="lavender"
          icon={<Users size={18} />}
          onClick={() => onNavigate('Library')}
        />
        <StatMetricTile
          label="Overdue Books"
          value={overdue.length}
          hint="Past return deadline"
          tone="peach"
          icon={<Clock size={18} />}
          onClick={() => onNavigate('Library')}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <section className="saas-card p-5 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-[16px] font-semibold text-slate-900">Recent Borrowing &amp; Overdue Ledger</h2>
              <p className="text-xs text-slate-500">Live transactional copy circulation</p>
            </div>
            <button type="button" className="primary-button" onClick={() => onNavigate('Library')}>
              Manage Library <ArrowRight size={14} />
            </button>
          </div>
          {loans.length === 0 ? (
            <div className="empty-row">No library circulation records yet.</div>
          ) : (
            <TableScroll>
              <table className="w-full text-left border-collapse text-[13px]">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 pr-3">Title &amp; Copy</th>
                    <th className="py-2.5 pr-3">Borrower</th>
                    <th className="py-2.5 pr-3">Issued</th>
                    <th className="py-2.5 pr-3">Due Date</th>
                    <th className="py-2.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {loans.slice(0, 8).map(ln => {
                    const cp = copies.find(c => c.id === ln.copy_id)
                    const bk = books.find(b => b.id === cp?.book_id)
                    const st = students.find(s => s.id === ln.student_id)
                    const isOverdue = !ln.returned_at && ln.due_on < today
                    return (
                      <tr key={ln.id} className="border-b border-slate-100 last:border-0">
                        <td className="py-2.5 pr-3">
                          <strong className="text-slate-900">{bk?.title ?? 'Book'}</strong>
                          <span className="block font-mono text-xs text-slate-500">{cp?.copy_number}</span>
                        </td>
                        <td className="py-2.5 pr-3 text-slate-700">{st?.full_name ?? 'Borrower'}</td>
                        <td className="py-2.5 pr-3 font-mono text-xs text-slate-600">{ln.issued_on}</td>
                        <td className="py-2.5 pr-3 font-mono text-xs text-slate-600">{ln.due_on}</td>
                        <td className="py-2.5 text-right">
                          <PastelBadge tone={ln.returned_at ? 'mint' : isOverdue ? 'peach' : 'blue'}>
                            {ln.returned_at ? 'Returned' : isOverdue ? 'Overdue' : 'On Loan'}
                          </PastelBadge>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </TableScroll>
          )}
        </section>

        <ProgressRingCard
          title="Shelf Availability"
          subtitle="Inventory health across physical copies"
          percentage={availPct}
          primaryLabel="In Shelf"
          breakdown={[
            { label: `Available (${availableCopies})`, value: availPct, tone: 'mint' },
            { label: `Issued (${openLoans.length})`, value: copies.length ? Math.round((openLoans.length / copies.length) * 100) : 0, tone: 'blue' },
            { label: `Overdue (${overdue.length})`, value: copies.length ? Math.round((overdue.length / copies.length) * 100) : 0, tone: 'peach' },
          ]}
        />
      </div>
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
    <section className="saas-card px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <span className="w-9 h-9 rounded-lg grid place-items-center bg-[#EEEDEF] text-[#17171A] border border-[#D9D7DC] shrink-0">
          <ShieldCheck size={17} />
        </span>
        <div>
          <div className="flex items-center gap-2">
            <strong className="text-[13.5px] text-slate-900">System Governance &amp; Audit</strong>
            {health && (
              <PastelBadge tone={health.databaseConnected ? 'mint' : 'peach'}>
                {health.status} · {health.latencyMs}ms
              </PastelBadge>
            )}
          </div>
          <small className="block text-xs text-slate-500">
            {auditCount} immutable audit events recorded · Asia/Kathmandu
          </small>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="outline-button" onClick={runCheck} disabled={checking}>
          <Activity size={13} /> {checking ? 'Checking…' : 'Check System Health'}
        </button>
        <button type="button" className="outline-button" onClick={onOpenAudit}>
          Audit Logs ({auditCount})
        </button>
      </div>
    </section>
  )
}

export function HrDashboard({
  staff,
  payrollItems,
  pendingLeavesCount,
  onNavigate,
}: {
  staff: { id: string; full_name: string; employee_number: string; employee_type: string; employment_status: string; department?: string | null }[]
  payrollItems: { id: string; net_paisa: number; paid_paisa: number; status: string }[]
  pendingLeavesCount: number
  onNavigate: (tab: string) => void
}) {
  const activeStaff = staff.filter(s => s.employment_status === 'active')
  const teachers = activeStaff.filter(s => s.employee_type === 'teacher')
  const pendingPayroll = payrollItems.filter(p => ['draft', 'pending_approval', 'approved', 'partially_paid'].includes(p.status))
  const totalUnpaidPaisa = pendingPayroll.reduce((sum, p) => sum + Math.max(0, p.net_paisa - p.paid_paisa), 0)
  const paidCount = payrollItems.filter(p => p.status === 'paid').length
  const paidPct = payrollItems.length > 0 ? Math.round((paidCount / payrollItems.length) * 100) : 100

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatMetricTile
          label="Active Employees"
          value={activeStaff.length}
          hint={`${staff.length} total staff records`}
          tone="blue"
          icon={<Users size={18} />}
          onClick={() => onNavigate('Teachers & Staff')}
        />
        <StatMetricTile
          label="Active Teachers"
          value={teachers.length}
          hint="Faculty roster"
          tone="mint"
          icon={<GraduationCap size={18} />}
          onClick={() => onNavigate('Teachers & Staff')}
        />
        <StatMetricTile
          label="Pending Leave Requests"
          value={pendingLeavesCount}
          hint="Awaiting HR review"
          tone="cream"
          icon={<Clock size={18} />}
          onClick={() => onNavigate('Teachers & Staff')}
        />
        <StatMetricTile
          label="Pending Payroll"
          value={money(totalUnpaidPaisa)}
          hint={`${pendingPayroll.length} unpaid payroll items`}
          tone="peach"
          icon={<Banknote size={18} />}
          onClick={() => onNavigate('Payroll')}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <section className="saas-card p-5 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-[16px] font-semibold text-slate-900">Faculty &amp; Staff Directory</h2>
              <p className="text-xs text-slate-500">Live employment records and department assignments</p>
            </div>
            <button type="button" className="primary-button" onClick={() => onNavigate('Teachers & Staff')}>
              Manage Staff <ArrowRight size={14} />
            </button>
          </div>
          {staff.length === 0 ? (
            <div className="empty-row">No staff members recorded yet.</div>
          ) : (
            <div className="foundation-list">
              {staff.slice(0, 8).map(member => (
                <div key={member.id} className="foundation-row">
                  <span>
                    <strong>{member.full_name}</strong>
                    <small>{member.employee_number} · {member.department || member.employee_type}</small>
                  </span>
                  <PastelBadge tone={member.employment_status === 'active' ? 'mint' : 'cream'}>
                    {member.employment_status.replace('_', ' ')}
                  </PastelBadge>
                </div>
              ))}
            </div>
          )}
        </section>

        <ProgressRingCard
          title="Payroll Settlement"
          subtitle="Completed vs pending salary runs"
          percentage={paidPct}
          primaryLabel="Paid"
          breakdown={[
            { label: `Paid (${paidCount})`, value: paidPct, tone: 'mint' },
            { label: `Pending (${pendingPayroll.length})`, value: payrollItems.length ? 100 - paidPct : 0, tone: 'cream' },
            { label: `Teachers (${teachers.length})`, value: activeStaff.length ? Math.round((teachers.length / activeStaff.length) * 100) : 0, tone: 'blue' },
          ]}
        />
      </div>
    </div>
  )
}

export function AdmissionsDashboard({
  admissions,
  campaignsCount,
  onNavigate,
}: {
  admissions: { id: string; application_number: string; full_name: string; desired_program: string; status: string }[]
  campaignsCount: number
  onNavigate: (tab: string) => void
}) {
  const pending = admissions.filter(a => !['approved', 'confirmed', 'rejected'].includes(a.status))
  const approved = admissions.filter(a => a.status === 'approved')
  const confirmed = admissions.filter(a => a.status === 'confirmed')
  const convPct = admissions.length > 0 ? Math.round(((approved.length + confirmed.length) / admissions.length) * 100) : 0

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatMetricTile
          label="Total Applications"
          value={admissions.length}
          hint={`${campaignsCount} admission campaigns`}
          tone="blue"
          icon={<ClipboardCheck size={18} />}
          onClick={() => onNavigate('Admissions')}
        />
        <StatMetricTile
          label="Awaiting Review"
          value={pending.length}
          hint="Pending verification"
          tone="cream"
          icon={<Clock size={18} />}
          onClick={() => onNavigate('Admissions')}
        />
        <StatMetricTile
          label="Approved (Ready)"
          value={approved.length}
          hint="Ready to enroll"
          tone="lavender"
          icon={<CheckCircle2 size={18} />}
          onClick={() => onNavigate('Admissions')}
        />
        <StatMetricTile
          label="Enrolled Students"
          value={confirmed.length}
          hint="Converted to SIS"
          tone="mint"
          icon={<GraduationCap size={18} />}
          onClick={() => onNavigate('Students')}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <section className="saas-card p-5 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-[16px] font-semibold text-slate-900">Active Admission Pipeline</h2>
              <p className="text-xs text-slate-500">Review applications and convert approved applicants</p>
            </div>
            <button type="button" className="primary-button" onClick={() => onNavigate('Admissions')}>
              Open Admissions <ArrowRight size={14} />
            </button>
          </div>
          {admissions.length === 0 ? (
            <div className="empty-row">No admission applications submitted yet.</div>
          ) : (
            <div className="foundation-list">
              {admissions.slice(0, 8).map(adm => (
                <div key={adm.id} className="foundation-row">
                  <span>
                    <strong>{adm.full_name}</strong>
                    <small>{adm.application_number} · {adm.desired_program}</small>
                  </span>
                  <PastelBadge tone={adm.status === 'confirmed' || adm.status === 'approved' ? 'mint' : adm.status === 'rejected' ? 'peach' : 'cream'}>
                    {adm.status.replace('_', ' ')}
                  </PastelBadge>
                </div>
              ))}
            </div>
          )}
        </section>

        <ProgressRingCard
          title="Conversion Rate"
          subtitle="Approved & enrolled applicants"
          percentage={convPct}
          primaryLabel="Converted"
          breakdown={[
            { label: `Enrolled (${confirmed.length})`, value: admissions.length ? Math.round((confirmed.length / admissions.length) * 100) : 0, tone: 'mint' },
            { label: `Approved (${approved.length})`, value: admissions.length ? Math.round((approved.length / admissions.length) * 100) : 0, tone: 'lavender' },
            { label: `Pending (${pending.length})`, value: admissions.length ? Math.round((pending.length / admissions.length) * 100) : 0, tone: 'cream' },
          ]}
        />
      </div>
    </div>
  )
}
