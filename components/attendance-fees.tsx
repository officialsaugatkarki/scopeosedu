'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ClipboardCheck,
  Clock3,
  Download,
  Plus,
  Printer,
  RotateCcw,
  Search,
  WalletCards,
  X,
} from 'lucide-react'
import {
  createFeeCharge,
  recordOfflinePayment,
  saveAttendance,
  saveBulkAttendance,
} from '@/app/attendance-fee-actions'
import {
  bulkAssignClassFees,
  createExpenseCategory,
  createFeeCategory,
  createFeeScholarship,
  createFeeStructure,
  generateStudentInvoice,
  payStudentInvoice,
  recordInstitutionalExpense,
  reverseStudentInvoicePayment,
} from '@/app/erp-actions'
import { PrivateFileUpload, openPrivateFile } from '@/components/private-file-upload'
import { hasPermission } from '@/lib/rbac-shared'
import type { Student } from '@/components/library-workspace'
import type {
  BankCashAccount,
  ExpenseCategory,
  FeeCategory,
  FeeInvoice,
  FeeInvoicePayment,
  FeeScholarship,
  FeeStructure,
  InstitutionalExpense,
} from '@/lib/erp-types'
import { nepalDateKey } from '@/lib/nepal-date'

export type Attendance = {
  id: string
  student_id: string
  attendance_date: string
  status: string
  class_id?: string | null
  section_id?: string | null
  subject_id?: string | null
}
export type FeeCharge = {
  id: string
  student_id: string
  description: string
  category: string
  amount_paisa: number
  due_date: string
  created_at: string
}
export type FeePayment = {
  id: string
  charge_id: string
  amount_paisa: number
  method: string
  recorded_at: string
}

type BaseProps = {
  email: string | null
  institutionId: string | null
  role: string | null
  students: Student[]
  loadError: boolean
  onSignIn: () => void
  onBack: () => void
}

const money = (paisa: number) =>
  `NPR ${(paisa / 100).toLocaleString('en-NP', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

function Access({ email, type, onSignIn }: { email: string | null; type: string; onSignIn: () => void }) {
  return (
    <section className="module-empty panel">
      <span className="module-icon">
        {type === 'Attendance' ? <ClipboardCheck size={22} /> : <WalletCards size={22} />}
      </span>
      <h2>{email ? `${type} access is unavailable` : `Sign in to access ${type.toLowerCase()}`}</h2>
      <p>
        {type === 'Attendance'
          ? 'An active teacher, staff, or administrator membership is required.'
          : 'An active accounts administrator membership is required.'}
      </p>
      {!email && (
        <button type="button" className="primary-button" onClick={onSignIn}>
          Sign in <ArrowRight size={15} />
        </button>
      )}
    </section>
  )
}

export function AttendanceWorkspace({
  email,
  institutionId,
  role,
  students,
  records,
  classes = [],
  sections = [],
  subjects = [],
  loadError,
  onSignIn,
  onBack,
}: BaseProps & {
  records: Attendance[]
  classes?: { id: string; name: string }[]
  sections?: { id: string; class_id: string; code: string }[]
  subjects?: { id: string; code: string; name: string }[]
}) {
  const router = useRouter()
  const [date, setDate] = useState(() => nepalDateKey())
  const [program, setProgram] = useState('')
  const [classId, setClassId] = useState('')
  const [sectionId, setSectionId] = useState('')
  const [subjectId, setSubjectId] = useState('')
  const [search, setSearch] = useState('')
  const [viewTab, setViewTab] = useState<'register' | 'reports'>('register')
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState('')

  const canMark = hasPermission(role, 'attendance.mark')
  const allowed = Boolean(email && institutionId && (canMark || hasPermission(role, 'attendance.read') || role === 'student' || role === 'parent'))

  const active = students.filter(student => {
    if (!student.active) return false
    if (program && student.program !== program) return false
    const stAny = student as Student & { class_id?: string | null; section_id?: string | null }
    if (classId && stAny.class_id !== classId) return false
    if (sectionId && stAny.section_id !== sectionId) return false
    return true
  })
  const programs = [...new Set(students.filter(student => student.active).map(student => student.program))].sort()
  const currentDate = date || nepalDateKey()
  const selectedDate = new Date(`${currentDate}T12:00:00`)
  const monthStart = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1)
  const calendarStart = new Date(
    selectedDate.getFullYear(),
    selectedDate.getMonth(),
    1 - ((monthStart.getDay() + 6) % 7)
  )
  const calendarDays = Array.from({ length: 42 }, (_, index) => {
    const day = new Date(calendarStart)
    day.setDate(day.getDate() + index)
    return day
  })
  const monthKey = `${selectedDate.getFullYear()}-${String(selectedDate.getMonth() + 1).padStart(2, '0')}`
  const dateKey = (value: Date) =>
    `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`
  const dayRecords = records.filter(
    record => record.attendance_date === date && active.some(student => student.id === record.student_id)
  )
  const monthRecords = records.filter(
    record => record.attendance_date.startsWith(monthKey) && active.some(student => student.id === record.student_id)
  )
  const studentsForStatus = (status: string | string[]) =>
    active.filter(student => {
      const record = dayRecords.find(item => item.student_id === student.id)
      return record && (Array.isArray(status) ? status.includes(record.status) : record.status === status)
    })

  const presentStudents = studentsForStatus('present')
  const absentStudents = studentsForStatus('absent')
  const delayedStudents = studentsForStatus(['late', 'excused'])
  const statusGroups = [
    { title: 'Attendance', status: 'Present', students: presentStudents, className: 'attendance-present' },
    { title: 'Absences', status: 'Absent', students: absentStudents, className: 'attendance-absent' },
    { title: 'Delayed', status: 'Late or excused', students: delayedStudents, className: 'attendance-delayed' },
  ]

  const filteredActive = active.filter(student => {
    const q = search.trim().toLowerCase()
    return !q || student.full_name.toLowerCase().includes(q) || student.admission_number.toLowerCase().includes(q)
  })

  async function mark(student: string, status: string) {
    if (!institutionId || !canMark || busy || !status) return
    const form = new FormData()
    form.set('student', student)
    form.set('date', date)
    form.set('status', status)
    if (classId) form.set('classId', classId)
    if (sectionId) form.set('sectionId', sectionId)
    if (subjectId) form.set('subjectId', subjectId)
    setBusy(student)
    setMessage('')
    try {
      const result = await saveAttendance(institutionId, form)
      setMessage(result.error || 'Attendance saved.')
      if (!result.error) router.refresh()
    } catch {
      setMessage('Attendance could not be saved.')
    } finally {
      setBusy('')
    }
  }

  async function markAllStatus(status: 'present' | 'absent') {
    if (!institutionId || !canMark || busy || filteredActive.length === 0) return
    setBusy('bulk')
    setMessage('')
    try {
      const res = await saveBulkAttendance(institutionId, {
        date,
        classId: classId || null,
        sectionId: sectionId || null,
        subjectId: subjectId || null,
        entries: filteredActive.map(s => ({ studentId: s.id, status })),
      })
      setMessage(res.error || `Marked ${res.count ?? filteredActive.length} students as ${status}.`)
      if (!res.error) router.refresh()
    } finally {
      setBusy('')
    }
  }

  function shiftMonth(amount: number) {
    const next = new Date(selectedDate)
    next.setMonth(next.getMonth() + amount)
    setDate(dateKey(next))
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="page-eyebrow">
            <span>Academics</span>
            <span>/</span>
            <span>Attendance</span>
          </div>
          <div className="title-line">
            <h1>Attendance</h1>
            <span className="live-badge">
              <span /> REGISTER
            </span>
          </div>
          <p>Class, section, and subject-aware attendance marking with bulk submission and automatic parent absence alerts.</p>
        </div>
        <div className="library-actions">
          {allowed && (
            <div className="library-tabs">
              <button type="button" aria-pressed={viewTab === 'register'} onClick={() => setViewTab('register')}>
                Daily Register
              </button>
              <button type="button" aria-pressed={viewTab === 'reports'} onClick={() => setViewTab('reports')}>
                Percentage Report
              </button>
            </div>
          )}
          <button type="button" className="outline-button" onClick={onBack}>
            Back to overview
          </button>
        </div>
      </div>

      {!allowed ? (
        <Access email={email} type="Attendance" onSignIn={onSignIn} />
      ) : loadError ? (
        <div className="empty-row panel" role="alert">
          Attendance records could not be loaded.
        </div>
      ) : viewTab === 'reports' ? (
        <section className="panel">
          <div className="library-toolbar">
            <div>
              <h2>Student &amp; Cohort Attendance Percentage</h2>
              <p>Live calculation from {records.length} recorded attendance entries</p>
            </div>
          </div>
          <div className="admission-table-wrap">
            <table className="admission-table">
              <thead>
                <tr>
                  <th>STUDENT</th>
                  <th>PROGRAM</th>
                  <th>PRESENT / LATE</th>
                  <th>ABSENT</th>
                  <th>EXCUSED</th>
                  <th>PERCENTAGE</th>
                </tr>
              </thead>
              <tbody>
                {filteredActive.map(st => {
                  const stRecs = records.filter(r => r.student_id === st.id)
                  const pCount = stRecs.filter(r => ['present', 'late'].includes(r.status)).length
                  const aCount = stRecs.filter(r => r.status === 'absent').length
                  const eCount = stRecs.filter(r => r.status === 'excused').length
                  const pct = stRecs.length ? Math.round((pCount / stRecs.length) * 100) : null
                  return (
                    <tr key={st.id}>
                      <td><strong>{st.full_name}</strong><small className="mono">{st.admission_number}</small></td>
                      <td>{st.program}</td>
                      <td className="tabular">{pCount}</td>
                      <td className="tabular">{aCount}</td>
                      <td className="tabular">{eCount}</td>
                      <td>
                        <span className={`status-pill ${pct === null ? '' : pct >= 75 ? 'status-approved' : 'status-rejected'}`}>
                          {pct !== null ? `${pct}%` : 'No records'}
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <>
          <div className="attendance-reference-layout">
            <section className="panel attendance-calendar-panel">
              <div className="attendance-calendar-toolbar">
                <div className="attendance-month-switch">
                  <button type="button" className="calendar-nav" aria-label="Previous month" onClick={() => shiftMonth(-1)}>
                    <ArrowLeft size={14} />
                  </button>
                  <h2>{selectedDate.toLocaleDateString('en', { month: 'long', year: 'numeric' })}</h2>
                  <button type="button" className="calendar-nav" aria-label="Next month" onClick={() => shiftMonth(1)}>
                    <ArrowRight size={14} />
                  </button>
                </div>
                <label className="attendance-program-filter">
                  Program
                  <select value={program} onChange={event => setProgram(event.target.value)}>
                    <option value="">All programs</option>
                    {programs.map(item => <option key={item}>{item}</option>)}
                  </select>
                </label>
              </div>

              {(classes.length > 0 || subjects.length > 0) && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 8, marginBottom: 12 }}>
                  {classes.length > 0 && (
                    <select className="register-select" value={classId} onChange={e => { setClassId(e.target.value); setSectionId('') }}>
                      <option value="">All classes</option>
                      {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  )}
                  {sections.length > 0 && (
                    <select className="register-select" value={sectionId} onChange={e => setSectionId(e.target.value)}>
                      <option value="">All sections</option>
                      {sections.filter(s => !classId || s.class_id === classId).map(s => <option key={s.id} value={s.id}>Sec {s.code}</option>)}
                    </select>
                  )}
                  {subjects.length > 0 && (
                    <select className="register-select" value={subjectId} onChange={e => setSubjectId(e.target.value)}>
                      <option value="">General / Daily</option>
                      {subjects.map(s => <option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}
                    </select>
                  )}
                </div>
              )}

              <div className="attendance-calendar-grid">
                {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((label, index) => (
                  <span className="attendance-weekday" key={`${label}-${index}`}>{label}</span>
                ))}
                {calendarDays.map(day => {
                  const key = dateKey(day)
                  const count = monthRecords.filter(record => record.attendance_date === key).length
                  return (
                    <button
                      type="button"
                      key={key}
                      className={`attendance-date ${day.getMonth() === selectedDate.getMonth() ? '' : 'outside-month'} ${key === date ? 'selected' : ''} ${key === dateKey(new Date()) ? 'today' : ''}`}
                      onClick={() => setDate(key)}
                      aria-pressed={key === date}
                    >
                      <span>{day.getDate()}</span>
                      {count > 0 && <i />}
                    </button>
                  )
                })}
              </div>

              <div className="attendance-summary-list">
                <div className="attendance-summary-chip">
                  <span className="summary-check"><Check size={14} /></span>
                  <div>
                    <strong>{presentStudents.length}/{active.length}</strong>
                    <small>Present</small>
                  </div>
                </div>
                <div className="attendance-summary-chip">
                  <span className="summary-check"><X size={14} /></span>
                  <div>
                    <strong>{absentStudents.length}/{active.length}</strong>
                    <small>Absent</small>
                  </div>
                </div>
                <div className="attendance-summary-chip">
                  <span className="summary-check"><Clock3 size={14} /></span>
                  <div>
                    <strong>{delayedStudents.length}/{active.length}</strong>
                    <small>Late / Excused</small>
                  </div>
                </div>
              </div>
            </section>

            <div className="attendance-status-columns">
              {statusGroups.map(group => (
                <section className={`panel attendance-status-card ${group.className}`} key={group.title}>
                  <div className="attendance-status-heading">
                    <h2>{group.title}</h2>
                    <span>{group.students.length}</span>
                  </div>
                  <p className="attendance-status-subtitle">{group.status}</p>
                  <div className="attendance-student-list">
                    {group.students.length ? (
                      group.students.slice(0, 10).map(student => (
                        <div className="attendance-student-row" key={student.id}>
                          <span className="attendance-initials">
                            {student.full_name.split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase()}
                          </span>
                          <strong>{student.full_name}</strong>
                          <span className="attendance-status-word">
                            {group.status === 'Present' ? <Check size={12} /> : group.status === 'Absent' ? <X size={12} /> : <Clock3 size={12} />}
                          </span>
                        </div>
                      ))
                    ) : (
                      <p className="attendance-list-empty">No students recorded.</p>
                    )}
                  </div>
                </section>
              ))}
            </div>
          </div>

          {message && (
            <p className="admission-message" role="status">
              {message}
            </p>
          )}

          <section className="panel attendance-register-panel">
            <div className="library-toolbar">
              <div>
                <h2>Daily register</h2>
                <p>
                  {dayRecords.length} marked on <span className="mono">{date}</span>
                </p>
              </div>
              <div className="register-filters">
                {canMark && filteredActive.length > 0 && (
                  <button
                    type="button"
                    className="primary-button"
                    disabled={Boolean(busy)}
                    onClick={() => markAllStatus('present')}
                  >
                    <Check size={14} /> Mark all present ({filteredActive.length})
                  </button>
                )}
                <label className="library-search">
                  <Search size={15} />
                  <span className="sr-only">Filter students</span>
                  <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search student or ID" />
                </label>
                <label className="attendance-date-picker">
                  Date
                  <input type="date" value={date} onChange={event => setDate(event.target.value)} />
                </label>
              </div>
            </div>

            {filteredActive.length === 0 ? (
              <div className="empty-row">
                {active.length ? 'No students match your search.' : 'No active students in this register.'}
              </div>
            ) : (
              <div className="admission-table-wrap">
                <table className="admission-table">
                  <thead>
                    <tr>
                      <th>STUDENT</th>
                      <th>PROGRAM</th>
                      <th>STATUS</th>
                      <th>{canMark ? 'UPDATE' : 'RECORD'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredActive.map(student => {
                      const record = dayRecords.find(item => item.student_id === student.id)
                      const statusClass =
                        record?.status === 'present'
                          ? 'status-approved'
                          : record?.status === 'absent'
                            ? 'status-rejected'
                            : record?.status
                              ? 'status-pending'
                              : ''
                      return (
                        <tr key={student.id}>
                          <td>
                            <strong>{student.full_name}</strong>
                            <small className="mono">{student.admission_number}</small>
                          </td>
                          <td>{student.program}</td>
                          <td>
                            <span className={`status-pill ${statusClass}`}>{record?.status || 'Not marked'}</span>
                          </td>
                          <td>
                            {canMark ? (
                              <select
                                className="register-select"
                                aria-label={`Attendance for ${student.full_name}`}
                                value={record?.status ?? ''}
                                disabled={Boolean(busy) || !date}
                                onChange={event => mark(student.id, event.target.value)}
                              >
                                <option value="">Not marked</option>
                                <option value="present">Present</option>
                                <option value="absent">Absent</option>
                                <option value="late">Late</option>
                                <option value="excused">Excused</option>
                              </select>
                            ) : (
                              <span className="mono">{record?.status || '—'}</span>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </>
  )
}

export function FeesWorkspace({
  email,
  institutionId,
  role,
  students,
  classes = [],
  charges,
  payments,
  invoices = [],
  invoicePayments = [],
  feeStructures = [],
  feeCategories = [],
  scholarships = [],
  expenseCategories = [],
  expenses = [],
  bankAccounts = [],
  loadError,
  onSignIn,
  onBack,
}: BaseProps & {
  classes?: { id: string; name: string }[]
  charges: FeeCharge[]
  payments: FeePayment[]
  invoices?: FeeInvoice[]
  invoicePayments?: FeeInvoicePayment[]
  feeStructures?: FeeStructure[]
  feeCategories?: FeeCategory[]
  scholarships?: FeeScholarship[]
  expenseCategories?: ExpenseCategory[]
  expenses?: InstitutionalExpense[]
  bankAccounts?: BankCashAccount[]
}) {
  const router = useRouter()
  const [dialog, setDialog] = useState<
    'charge' | 'payment' | 'invoice' | 'invoice_pay' | 'structure' | 'bulk_class' | 'expense' | 'scholarship' | 'fee_cat' | 'exp_cat' | null
  >(null)
  const [chargeId, setChargeId] = useState('')
  const [selectedInvoice, setSelectedInvoice] = useState<FeeInvoice | null>(null)
  const [requestId, setRequestId] = useState('')
  const [expenseFileId, setExpenseFileId] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [tab, setTab] = useState<'invoices' | 'receipts' | 'expenses' | 'charges' | 'structures' | 'scholarships'>(
    'invoices'
  )
  const [search, setSearch] = useState('')

  const canManageFees = hasPermission(role, 'finance.fees.manage')
  const canReverse = hasPermission(role, 'finance.payments.reverse')
  const isSelfPortal = role === 'student' || role === 'parent'
  const allowed = Boolean(email && institutionId && (canManageFees || hasPermission(role, 'finance.read') || isSelfPortal))

  const balance = (charge: FeeCharge) =>
    charge.amount_paisa -
    payments.filter(payment => payment.charge_id === charge.id).reduce((sum, payment) => sum + payment.amount_paisa, 0)

  const totalInvoiced = invoices.reduce((s, i) => s + i.total_paisa, 0)
  const totalInvoicePaid = invoices.reduce((s, i) => s + i.paid_paisa, 0)
  const totalExpenses = expenses.filter(e => e.status === 'posted').reduce((s, e) => s + e.amount_paisa, 0)

  const query = search.trim().toLowerCase()
  const filteredInvoices = invoices.filter(inv => {
    if (!query) return true
    const st = students.find(s => s.id === inv.student_id)
    return [inv.invoice_number, st?.full_name, st?.admission_number, inv.status].some(v => v?.toLowerCase().includes(query))
  })
  const filteredInvoicePayments = invoicePayments.filter(p => {
    if (!query) return true
    const st = students.find(s => s.id === p.student_id)
    return [p.receipt_number, st?.full_name, st?.admission_number, p.method].some(v => v?.toLowerCase().includes(query))
  })
  const filteredCharges = charges.filter(charge => {
    if (!query) return true
    const student = students.find(s => s.id === charge.student_id)
    return [student?.full_name, student?.admission_number, charge.description, charge.category].some(v => v?.toLowerCase().includes(query))
  })

  function openPayment(id: string) {
    setChargeId(id)
    setRequestId(crypto.randomUUID())
    setMessage('')
    setDialog('payment')
  }

  function openInvoicePay(inv: FeeInvoice) {
    setSelectedInvoice(inv)
    setRequestId(crypto.randomUUID())
    setMessage('')
    setDialog('invoice_pay')
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!institutionId || !dialog || busy) return
    setBusy(true)
    setMessage('')
    try {
      const fd = new FormData(event.currentTarget)
      if (dialog === 'expense' && expenseFileId) fd.set('supportingFileId', expenseFileId)
      const result =
        dialog === 'charge'
          ? await createFeeCharge(institutionId, fd)
          : dialog === 'payment'
            ? await recordOfflinePayment(institutionId, fd)
            : dialog === 'invoice'
              ? await generateStudentInvoice(institutionId, fd)
              : dialog === 'invoice_pay'
                ? await payStudentInvoice(institutionId, fd)
                : dialog === 'bulk_class'
                  ? await bulkAssignClassFees(institutionId, fd)
                  : dialog === 'expense'
                    ? await recordInstitutionalExpense(institutionId, fd)
                    : dialog === 'scholarship'
                      ? await createFeeScholarship(institutionId, fd)
                      : dialog === 'fee_cat'
                        ? await createFeeCategory(institutionId, fd)
                        : dialog === 'exp_cat'
                          ? await createExpenseCategory(institutionId, fd)
                          : await createFeeStructure(institutionId, fd)
      if (result.error) setMessage(result.error)
      else {
        const msgText =
          dialog === 'invoice'
            ? 'Invoice generated.'
            : dialog === 'invoice_pay'
              ? `Payment recorded. Receipt ${(result as { receiptNumber?: string }).receiptNumber ?? ''} ready for PDF download.`
              : dialog === 'bulk_class'
                ? `Bulk class fee assigned to ${(result as { count?: number }).count ?? 0} students.`
                : dialog === 'expense'
                  ? 'Institutional expense posted to ledger.'
                  : 'Financial record saved.'
        setMessage(msgText)
        setExpenseFileId('')
        setDialog(null)
        router.refresh()
      }
    } catch {
      setMessage('The request could not be completed. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  async function handleReversePayment(paymentId: string) {
    if (!institutionId || busy) return
    const reason = window.prompt('Enter authorized reversal reason (original payment remains in immutable ledger):')
    if (!reason || !reason.trim()) return
    setBusy(true)
    const res = await reverseStudentInvoicePayment(institutionId, paymentId, reason)
    setBusy(false)
    setMessage(res.error || 'Payment reversed cleanly via ledger adjustment entry.')
    if (!res.error) router.refresh()
  }

  const selectedCharge = charges.find(item => item.id === chargeId)

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="page-eyebrow">
            <span>Operations</span>
            <span>/</span>
            <span>Fees, Receipts &amp; Expenses</span>
          </div>
          <div className="title-line">
            <h1>Fees, Payments &amp; Expenses</h1>
            <span className="live-badge">
              <span /> IMMUTABLE LEDGER
            </span>
          </div>
          <p>Fee structures, bulk class billing, immutable receipts, controlled reversals, and institutional expense accounting.</p>
        </div>
        {canManageFees && !loadError ? (
          <div className="library-actions">
            <a className="outline-button" href={`/api/exports/financial-collections?institutionId=${encodeURIComponent(institutionId!)}`}>
              <Download size={14} /> Collections CSV
            </a>
            <button type="button" className="outline-button" onClick={() => setDialog('expense')}>
              <Plus size={14} /> Record expense
            </button>
            <button type="button" className="outline-button" onClick={() => setDialog('bulk_class')}>
              <Plus size={14} /> Bulk class fee
            </button>
            <button type="button" className="primary-button" onClick={() => setDialog('invoice')}>
              <Plus size={15} /> Generate invoice
            </button>
          </div>
        ) : (
          <button type="button" className="outline-button" onClick={onBack}>
            Back to overview
          </button>
        )}
      </div>

      {!allowed ? (
        <Access email={email} type="Fees" onSignIn={onSignIn} />
      ) : loadError ? (
        <div className="empty-row panel" role="alert">Fee records could not be loaded.</div>
      ) : (
        <>
          <div className="metrics library-metrics">
            <article className="metric">
              <div className="metric-top"><span>Invoiced billing</span><WalletCards size={16} /></div>
              <strong className="tabular">{money(totalInvoiced)}</strong>
              <small>{invoices.length} invoices</small>
            </article>
            <article className="metric">
              <div className="metric-top"><span>Collected</span></div>
              <strong className="tabular">{money(totalInvoicePaid)}</strong>
              <small>{invoicePayments.filter(p => p.status === 'completed' && p.amount_paisa > 0).length} completed receipts</small>
            </article>
            <article className="metric">
              <div className="metric-top"><span>Outstanding dues</span></div>
              <strong className="tabular">{money(Math.max(0, totalInvoiced - totalInvoicePaid))}</strong>
              <small>{invoices.filter(i => i.status !== 'paid').length} open invoices</small>
            </article>
            <article className="metric">
              <div className="metric-top"><span>Posted expenses</span></div>
              <strong className="tabular">{money(totalExpenses)}</strong>
              <small>{expenses.length} expense records</small>
            </article>
          </div>

          {message && !dialog && <p className="admission-message" role="status">{message}</p>}

          <section className="panel">
            <div className="library-toolbar">
              <div className="library-tabs" aria-label="Fee views">
                <button type="button" aria-pressed={tab === 'invoices'} onClick={() => setTab('invoices')}>
                  Invoices ({invoices.length})
                </button>
                <button type="button" aria-pressed={tab === 'receipts'} onClick={() => setTab('receipts')}>
                  Receipts ({invoicePayments.length})
                </button>
                {canManageFees && (
                  <button type="button" aria-pressed={tab === 'expenses'} onClick={() => setTab('expenses')}>
                    Expenses ({expenses.length})
                  </button>
                )}
                <button type="button" aria-pressed={tab === 'charges'} onClick={() => setTab('charges')}>
                  Direct charges ({charges.length})
                </button>
                {canManageFees && (
                  <>
                    <button type="button" aria-pressed={tab === 'structures'} onClick={() => setTab('structures')}>
                      Structures &amp; Categories
                    </button>
                    <button type="button" aria-pressed={tab === 'scholarships'} onClick={() => setTab('scholarships')}>
                      Scholarships ({scholarships.length})
                    </button>
                  </>
                )}
              </div>
              <label className="library-search">
                <Search size={15} />
                <span className="sr-only">Search fee records</span>
                <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search invoice, receipt or student" />
              </label>
            </div>

            {tab === 'invoices' ? (
              filteredInvoices.length === 0 ? (
                <div className="empty-row">No invoices found.</div>
              ) : (
                <div className="admission-table-wrap">
                  <table className="admission-table">
                    <thead>
                      <tr>
                        <th>INVOICE NO</th>
                        <th>STUDENT</th>
                        <th>DUE DATE</th>
                        <th>TOTAL</th>
                        <th>PAID</th>
                        <th>BALANCE</th>
                        <th>STATUS</th>
                        <th>ACTIONS</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredInvoices.map(inv => {
                        const st = students.find(s => s.id === inv.student_id)
                        const rem = Math.max(0, inv.total_paisa - inv.paid_paisa)
                        return (
                          <tr key={inv.id}>
                            <td className="mono"><strong>{inv.invoice_number}</strong></td>
                            <td>
                              <strong>{st?.full_name ?? 'Student'}</strong>
                              <small className="mono">{st?.admission_number}</small>
                            </td>
                            <td className="mono">{inv.due_date}</td>
                            <td className="tabular">{money(inv.total_paisa)}</td>
                            <td className="tabular">{money(inv.paid_paisa)}</td>
                            <td className="tabular"><strong>{money(rem)}</strong></td>
                            <td>
                              <span className={`status-pill ${inv.status === 'paid' ? 'status-approved' : inv.status === 'overdue' ? 'status-rejected' : 'status-pending'}`}>
                                {inv.status}
                              </span>
                            </td>
                            <td>
                              <div className="review-actions">
                                {canManageFees && rem > 0 && (
                                  <button type="button" onClick={() => openInvoicePay(inv)}>Collect</button>
                                )}
                                <button type="button" onClick={() => window.print()} title="Print"><Printer size={12} /></button>
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )
            ) : tab === 'receipts' ? (
              <div className="admission-table-wrap">
                {filteredInvoicePayments.length === 0 && payments.length === 0 ? (
                  <div className="empty-row">No payment receipts recorded yet.</div>
                ) : (
                  <table className="admission-table">
                    <thead>
                      <tr>
                        <th>RECEIPT NO</th>
                        <th>STUDENT</th>
                        <th>DATE</th>
                        <th>METHOD</th>
                        <th>AMOUNT</th>
                        <th>STATUS</th>
                        <th>ACTIONS</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredInvoicePayments.map(p => {
                        const st = students.find(s => s.id === p.student_id)
                        return (
                          <tr key={p.id}>
                            <td className="mono"><strong>{p.receipt_number}</strong></td>
                            <td><strong>{st?.full_name ?? 'Student'}</strong><small className="mono">{st?.admission_number}</small></td>
                            <td className="mono">{p.recorded_at.slice(0, 10)}</td>
                            <td style={{ textTransform: 'capitalize' }}>{p.method.replace('_', ' ')}</td>
                            <td className="tabular"><strong>{money(p.amount_paisa)}</strong></td>
                            <td>
                              <span className={`status-pill ${p.status === 'completed' ? 'status-approved' : 'status-rejected'}`}>
                                {p.status}
                              </span>
                            </td>
                            <td>
                              <div className="review-actions">
                                <a className="outline-button" style={{ padding: '4px 10px', fontSize: 11 }} href={`/api/receipts/${p.id}`}>
                                  <Download size={11} /> PDF
                                </a>
                                {canReverse && p.status === 'completed' && p.amount_paisa > 0 && (
                                  <button type="button" onClick={() => handleReversePayment(p.id)}>
                                    <RotateCcw size={11} /> Reverse
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                      {payments.map(payment => {
                        const charge = charges.find(item => item.id === payment.charge_id)
                        const student = students.find(item => item.id === charge?.student_id)
                        return (
                          <tr key={payment.id}>
                            <td className="mono">RCP-{payment.id.slice(0, 8).toUpperCase()}</td>
                            <td><strong>{student?.full_name || 'Student'}</strong><small>{charge?.description}</small></td>
                            <td className="mono">{payment.recorded_at.slice(0, 10)}</td>
                            <td style={{ textTransform: 'capitalize' }}>{payment.method.replace('_', ' ')}</td>
                            <td className="tabular"><strong>{money(payment.amount_paisa)}</strong></td>
                            <td><span className="status-pill status-approved">completed</span></td>
                            <td>
                              <a className="outline-button" style={{ padding: '4px 10px', fontSize: 11 }} href={`/api/receipts/${payment.id}`}>
                                <Download size={11} /> PDF
                              </a>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            ) : tab === 'expenses' ? (
              <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <strong>Expense Ledger ({expenses.length}) · {expenseCategories.length} categories</strong>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button type="button" className="outline-button" onClick={() => setDialog('exp_cat')}>+ Expense category</button>
                    <a className="outline-button" href={`/api/exports/expenses?institutionId=${encodeURIComponent(institutionId!)}`}>
                      <Download size={13} /> Export CSV
                    </a>
                  </div>
                </div>
                {expenses.length === 0 ? (
                  <div className="empty-row">No institutional expenses recorded yet.</div>
                ) : (
                  <div className="admission-table-wrap">
                    <table className="admission-table">
                      <thead>
                        <tr><th>EXPENSE NO</th><th>DATE</th><th>CATEGORY</th><th>DESCRIPTION / VENDOR</th><th>METHOD</th><th>AMOUNT</th><th>DOC</th></tr>
                      </thead>
                      <tbody>
                        {expenses.map(exp => (
                          <tr key={exp.id}>
                            <td className="mono"><strong>{exp.expense_number}</strong></td>
                            <td className="mono">{exp.expense_date}</td>
                            <td>{exp.category_name}</td>
                            <td><strong>{exp.description}</strong>{exp.vendor_name && <small>{exp.vendor_name}</small>}</td>
                            <td style={{ textTransform: 'capitalize' }}>{exp.payment_method.replace('_', ' ')}</td>
                            <td className="tabular"><strong>{money(exp.amount_paisa)}</strong></td>
                            <td>
                              {exp.supporting_file_id ? (
                                <button type="button" className="text-button" onClick={() => openPrivateFile(exp.supporting_file_id!)}>View</button>
                              ) : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ) : tab === 'charges' ? (
              <div className="admission-table-wrap">
                {filteredCharges.length === 0 ? (
                  <div className="empty-row">No direct fee charges assigned.</div>
                ) : (
                  <table className="admission-table">
                    <thead><tr><th>STUDENT</th><th>FEE</th><th>DUE DATE</th><th>CHARGE</th><th>OUTSTANDING</th><th>ACTION</th></tr></thead>
                    <tbody>
                      {filteredCharges.map(charge => {
                        const student = students.find(item => item.id === charge.student_id)
                        const remaining = balance(charge)
                        return (
                          <tr key={charge.id}>
                            <td><strong>{student?.full_name || 'Student'}</strong><small className="mono">{student?.admission_number}</small></td>
                            <td>{charge.description}<small style={{ textTransform: 'capitalize' }}>{charge.category}</small></td>
                            <td className="mono">{charge.due_date}</td>
                            <td className="tabular">{money(charge.amount_paisa)}</td>
                            <td className="tabular">{remaining === 0 ? <span className="status-pill status-approved">Settled</span> : <strong>{money(remaining)}</strong>}</td>
                            <td>{canManageFees && remaining > 0 && <button type="button" className="outline-button" onClick={() => openPayment(charge.id)}>Pay</button>}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            ) : tab === 'structures' ? (
              <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                  <strong>Fee Categories ({feeCategories.length}) &amp; Structures ({feeStructures.length})</strong>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button type="button" className="outline-button" onClick={() => setDialog('fee_cat')}>+ Fee category</button>
                    <button type="button" className="outline-button" onClick={() => setDialog('structure')}>+ Fee structure</button>
                    <button type="button" className="outline-button" onClick={() => setDialog('charge')}>+ Direct charge</button>
                  </div>
                </div>
                <div className="admission-table-wrap">
                  <table className="admission-table">
                    <thead><tr><th>FEE STRUCTURE</th><th>CATEGORY</th><th>FREQUENCY</th><th>AMOUNT</th><th>STATUS</th></tr></thead>
                    <tbody>
                      {feeStructures.map(fs => (
                        <tr key={fs.id}>
                          <td><strong>{fs.name}</strong></td>
                          <td style={{ textTransform: 'capitalize' }}>{fs.category}</td>
                          <td style={{ textTransform: 'capitalize' }}>{fs.frequency.replace('_', ' ')}</td>
                          <td className="tabular"><strong>{money(fs.amount_paisa)}</strong></td>
                          <td><span className="status-pill status-approved">{fs.active ? 'Active' : 'Inactive'}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>Approved Scholarships &amp; Fee Waivers ({scholarships.length})</strong>
                  <button type="button" className="outline-button" onClick={() => setDialog('scholarship')}>+ Grant scholarship</button>
                </div>
                <div className="admission-table-wrap">
                  <table className="admission-table">
                    <thead><tr><th>STUDENT</th><th>SCHOLARSHIP</th><th>TYPE</th><th>VALUE</th><th>STATUS</th></tr></thead>
                    <tbody>
                      {scholarships.map(sc => {
                        const st = students.find(s => s.id === sc.student_id)
                        return (
                          <tr key={sc.id}>
                            <td><strong>{st?.full_name ?? 'Student'}</strong></td>
                            <td>{sc.title}</td>
                            <td style={{ textTransform: 'capitalize' }}>{sc.scholarship_type.replace('_', ' ')}</td>
                            <td className="tabular">{sc.discount_kind === 'percent' ? `${sc.discount_value}%` : money(sc.discount_value)}</td>
                            <td><span className="status-pill status-approved">{sc.status}</span></td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>
        </>
      )}

      {dialog && canManageFees && (
        <div className="modal-backdrop" onClick={() => !busy && setDialog(null)}>
          <section className="admission-dialog" role="dialog" aria-modal="true" onClick={event => event.stopPropagation()}>
            <button type="button" className="icon-button close" aria-label="Close form" disabled={busy} onClick={() => setDialog(null)}>
              <X size={18} />
            </button>
            <p className="eyebrow">ACCOUNTS &amp; BILLING</p>
            <h2>
              {dialog === 'invoice'
                ? 'Generate student invoice'
                : dialog === 'invoice_pay'
                  ? `Collect payment · ${selectedInvoice?.invoice_number}`
                  : dialog === 'bulk_class'
                    ? 'Bulk assign class fee'
                    : dialog === 'expense'
                      ? 'Record institutional expense'
                      : dialog === 'scholarship'
                        ? 'Assign student scholarship'
                        : dialog === 'fee_cat'
                          ? 'Create fee category'
                          : dialog === 'exp_cat'
                            ? 'Create expense category'
                            : dialog === 'structure'
                              ? 'Create fee structure'
                              : dialog === 'charge'
                                ? 'Assign a student fee'
                                : 'Record offline payment'}
            </h2>
            <form className="admission-form" onSubmit={submit}>
              <div className="admission-fields">
                {dialog === 'invoice' && (
                  <>
                    <label className="field-wide">
                      Student
                      <select name="studentId" required defaultValue="">
                        <option value="" disabled>Select a student</option>
                        {students.filter(s => s.active).map(s => <option key={s.id} value={s.id}>{s.full_name} — {s.admission_number}</option>)}
                      </select>
                    </label>
                    <label className="field-wide">Fee description<input name="description" required maxLength={160} placeholder="Term Tuition Fee" /></label>
                    <label>
                      Category
                      <select name="category" defaultValue="tuition">
                        {feeCategories.map(c => <option key={c.id} value={c.code.toLowerCase()}>{c.name}</option>)}
                        <option value="tuition">Tuition</option>
                        <option value="admission">Admission</option>
                        <option value="examination">Examination</option>
                        <option value="practical">Practical</option>
                        <option value="library">Library</option>
                        <option value="transportation">Transportation</option>
                        <option value="miscellaneous">Miscellaneous</option>
                      </select>
                    </label>
                    <label>Due date<input name="dueDate" type="date" required /></label>
                    <label>Subtotal (NPR)<input name="amount" type="number" step="0.01" min="0.01" required /></label>
                    <label>Scholarship / Discount (NPR)<input name="discount" type="number" step="0.01" defaultValue="0" /></label>
                    <label>Fine (NPR)<input name="fine" type="number" step="0.01" defaultValue="0" /></label>
                  </>
                )}

                {dialog === 'bulk_class' && (
                  <>
                    <label className="field-wide">
                      Target class
                      <select name="classId" required defaultValue="">
                        <option value="" disabled>Select class</option>
                        {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                    </label>
                    <label className="field-wide">Fee description<input name="description" required placeholder="Semester Tuition Fee" /></label>
                    <label>Category<input name="category" required defaultValue="tuition" /></label>
                    <label>Due date<input name="dueDate" type="date" required /></label>
                    <label>Amount per student (NPR)<input name="amount" type="number" step="0.01" min="0.01" required /></label>
                  </>
                )}

                {dialog === 'invoice_pay' && selectedInvoice && (
                  <>
                    <input type="hidden" name="invoiceId" value={selectedInvoice.id} />
                    <input type="hidden" name="request" value={requestId} />
                    <label>
                      Amount (NPR)
                      <input name="amount" type="number" step="0.01" defaultValue={((selectedInvoice.total_paisa - selectedInvoice.paid_paisa) / 100).toFixed(2)} required />
                    </label>
                    <label>
                      Method
                      <select name="method" defaultValue="cash">
                        <option value="cash">Cash</option>
                        <option value="bank_transfer">Bank transfer</option>
                        <option value="cheque">Cheque</option>
                        <option value="qr">QR / Digital</option>
                        <option value="online">Online</option>
                      </select>
                    </label>
                    <label>
                      Deposit Account
                      <select name="bankAccountId" defaultValue={bankAccounts[0]?.id ?? ''}>
                        {bankAccounts.map(b => <option key={b.id} value={b.id}>{b.account_name}</option>)}
                      </select>
                    </label>
                    <label>Reference<input name="reference" maxLength={80} placeholder="Optional bank/TXN ref" /></label>
                    <label className="field-wide">Notes<input name="notes" maxLength={300} /></label>
                  </>
                )}

                {dialog === 'expense' && (
                  <>
                    <label>
                      Expense category
                      <select name="categoryName" required defaultValue={expenseCategories[0]?.name ?? 'Utilities & Internet'}>
                        {expenseCategories.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
                        <option value="Administrative Expenses">Administrative Expenses</option>
                      </select>
                    </label>
                    <label>Expense date<input name="expenseDate" type="date" defaultValue={nepalDateKey()} required /></label>
                    <label>Amount (NPR)<input name="amount" type="number" step="0.01" min="0.01" required /></label>
                    <label>
                      Payment method
                      <select name="paymentMethod" defaultValue="bank_transfer">
                        <option value="cash">Cash</option>
                        <option value="bank_transfer">Bank transfer</option>
                        <option value="cheque">Cheque</option>
                        <option value="digital">Digital</option>
                      </select>
                    </label>
                    <label>
                      Source Bank / Cash Account
                      <select name="bankAccountId" defaultValue={bankAccounts[0]?.id ?? ''}>
                        {bankAccounts.map(b => <option key={b.id} value={b.id}>{b.account_name}</option>)}
                      </select>
                    </label>
                    <label>Vendor / Payee<input name="vendorName" maxLength={140} /></label>
                    <label className="field-wide">Description<input name="description" required maxLength={400} /></label>
                    {institutionId && (
                      <div className="field-wide">
                        <PrivateFileUpload
                          institutionId={institutionId}
                          entityType="expense_doc"
                          label="Upload supporting invoice/bill"
                          onUploaded={f => setExpenseFileId(f.fileId)}
                        />
                      </div>
                    )}
                  </>
                )}

                {dialog === 'scholarship' && (
                  <>
                    <label className="field-wide">
                      Student
                      <select name="studentId" required defaultValue="">
                        <option value="" disabled>Select student</option>
                        {students.filter(s => s.active).map(s => <option key={s.id} value={s.id}>{s.full_name} — {s.admission_number}</option>)}
                      </select>
                    </label>
                    <label className="field-wide">Scholarship title<input name="title" required placeholder="Merit Scholarship 50%" /></label>
                    <label>
                      Type
                      <select name="scholarshipType" defaultValue="merit">
                        <option value="merit">Academic Merit</option>
                        <option value="need_based">Need Based</option>
                        <option value="staff_ward">Staff Ward</option>
                        <option value="sports">Sports / Co-curricular</option>
                      </select>
                    </label>
                    <label>
                      Discount kind
                      <select name="discountKind" defaultValue="percent">
                        <option value="percent">Percentage (%)</option>
                        <option value="fixed">Fixed Amount (NPR)</option>
                      </select>
                    </label>
                    <label>Value<input name="discountValue" type="number" step="0.01" min="0.01" required /></label>
                  </>
                )}

                {(dialog === 'fee_cat' || dialog === 'exp_cat') && (
                  <>
                    <label>Code<input name="code" required maxLength={24} placeholder="MISC" /></label>
                    <label>Name<input name="name" required maxLength={120} /></label>
                    <label className="field-wide">Description<input name="description" maxLength={300} /></label>
                  </>
                )}

                {dialog === 'structure' && (
                  <>
                    <label className="field-wide">Structure name<input name="name" required placeholder="BBA Semester Tuition" /></label>
                    <label>Category<input name="category" required defaultValue="tuition" /></label>
                    <label>
                      Frequency
                      <select name="frequency" defaultValue="monthly">
                        <option value="monthly">Monthly</option>
                        <option value="semester">Semester</option>
                        <option value="annual">Annual</option>
                        <option value="one_time">One-time</option>
                      </select>
                    </label>
                    <label>Amount (NPR)<input name="amount" type="number" step="0.01" min="0.01" required /></label>
                  </>
                )}

                {dialog === 'charge' && (
                  <>
                    <label className="field-wide">
                      Student
                      <select name="student" required defaultValue="">
                        <option value="" disabled>Select a student</option>
                        {students.filter(student => student.active).map(student => (
                          <option key={student.id} value={student.id}>{student.full_name} — {student.admission_number}</option>
                        ))}
                      </select>
                    </label>
                    <label className="field-wide">Description<input name="description" maxLength={150} required /></label>
                    <label>Category<input name="category" required defaultValue="tuition" /></label>
                    <label>Due date<input name="due" type="date" required /></label>
                    <label>Amount (NPR)<input name="amount" type="number" min="0.01" step="0.01" required /></label>
                  </>
                )}

                {dialog === 'payment' && (
                  <>
                    <input type="hidden" name="charge" value={chargeId} />
                    <input type="hidden" name="request" value={requestId} />
                    <label>
                      Method
                      <select name="method" defaultValue="cash">
                        <option value="cash">Cash</option>
                        <option value="bank_transfer">Bank transfer</option>
                        <option value="qr">QR payment</option>
                      </select>
                    </label>
                    <label>
                      Amount (NPR)
                      <input name="amount" type="number" min="0.01" step="0.01" defaultValue={selectedCharge ? (balance(selectedCharge) / 100).toFixed(2) : ''} required />
                    </label>
                  </>
                )}
              </div>
              {message && <p className="form-error" role="alert">{message}</p>}
              <div className="dialog-actions">
                <button type="button" className="outline-button" disabled={busy} onClick={() => setDialog(null)}>Cancel</button>
                <button type="submit" className="primary-button" disabled={busy}>{busy ? 'Saving…' : 'Confirm'}</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  )
}
