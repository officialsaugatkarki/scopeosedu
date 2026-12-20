'use client'

import { useState } from 'react'
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Bell,
  BookOpen,
  CalendarDays,
  ChartNoAxesCombined,
  ClipboardCheck,
  ClipboardList,
  Search,
  ShieldCheck,
  Users,
  UsersRound,
  WalletCards,
} from 'lucide-react'
import type { Student, Book, Copy, Loan } from '@/components/library-workspace'
import type { Attendance, FeeCharge, FeePayment } from '@/components/attendance-fees'
import type { Admission } from '@/components/admissions-register'
import type { Examination, ExaminationMark } from '@/components/examinations-workspace'
import type { TimetableEvent } from '@/components/timetable-workspace'
import { nepalDateKey, nepalYearMonth } from '@/lib/nepal-date'

const formatMoney = (paisa: number) =>
  `NPR ${(paisa / 100).toLocaleString('en-NP', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

const formatShortMoney = (paisa: number) => {
  const npr = paisa / 100
  if (npr >= 1_000_000) return `${(npr / 1_000_000).toFixed(1)}M`
  if (npr >= 1_000) return `${Math.round(npr / 1_000)}k`
  return String(Math.round(npr))
}

function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .map(part => part[0])
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'Y'
  )
}

/** Builds a smooth clamped cubic path across (x, y) points so values at 0 never dip below baseline. */
function buildSmoothPath(points: { x: number; y: number }[], baselineY: number) {
  if (points.length === 0) return ''
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i]
    const p1 = points[i + 1]
    const cx = (p0.x + p1.x) / 2
    const y0 = Math.min(baselineY, p0.y)
    const y1 = Math.min(baselineY, p1.y)
    d += ` C ${cx.toFixed(1)} ${y0.toFixed(1)}, ${cx.toFixed(1)} ${y1.toFixed(1)}, ${p1.x.toFixed(1)} ${y1.toFixed(1)}`
  }
  return d
}

export function LeftInstitutionalColumn({
  email,
  membership,
  accessError,
  admissions,
  admissionsError,
  timetable,
  attendance,
  charges,
  payments,
  books,
  onNavigate,
  onSignIn,
}: {
  email: string | null
  membership: { institutionId: string; role: string; institutionName: string } | null
  accessError: boolean
  admissions: Admission[]
  admissionsError: boolean
  timetable: TimetableEvent[]
  attendance: Attendance[]
  charges: FeeCharge[]
  payments: FeePayment[]
  books: Book[]
  onNavigate: (moduleName: string) => void
  onSignIn: () => void
}) {
  const role = membership?.role ?? null
  const [mode, setMode] = useState<'admissions' | 'schedule' | 'registers'>(
    role && ['admin', 'staff'].includes(role) && admissions.length > 0 ? 'admissions' : 'registers'
  )
  const [filter, setFilter] = useState('')
  const q = filter.trim().toLowerCase()
  const today = nepalDateKey()

  const upcomingEvents = timetable
    .filter(ev => ev.event_date >= today)
    .sort((a, b) => a.event_date.localeCompare(b.event_date) || a.starts_at.localeCompare(b.starts_at))

  const openChargesCount = charges.filter(charge => {
    const paid = payments
      .filter(p => p.charge_id === charge.id)
      .reduce((sum, p) => sum + p.amount_paisa, 0)
    return charge.amount_paisa - paid > 0
  }).length

  const coreRegisters = [
    {
      name: 'Admissions',
      subtitle: 'Review applications & enroll approved students',
      code: 'AD',
      badge: role && ['admin', 'staff'].includes(role) ? `${admissions.length} total` : 'Staff',
      day: String(admissions.filter(a => a.status === 'pending').length),
      unit: 'Pending',
    },
    {
      name: 'Attendance',
      subtitle: 'Record daily student presence & absences',
      code: 'AT',
      badge: role && ['admin', 'staff'].includes(role) ? 'Nepal date' : 'Staff',
      day: String(attendance.filter(r => r.attendance_date === today).length),
      unit: 'Marked',
    },
    {
      name: 'Fees & Payments',
      subtitle: 'Assign student charges & offline receipts',
      code: 'FP',
      badge: role === 'admin' ? `${payments.length} receipts` : 'Admin',
      day: String(openChargesCount),
      unit: 'Open',
    },
    {
      name: 'Library',
      subtitle: 'Manage catalogue titles & copy circulation',
      code: 'LB',
      badge: role && ['admin', 'librarian'].includes(role) ? 'Collection' : 'Librarian',
      day: String(books.length),
      unit: 'Titles',
    },
  ].filter(item => !q || item.name.toLowerCase().includes(q) || item.subtitle.toLowerCase().includes(q))

  const filteredAdmissions = admissions
    .filter(
      item =>
        !q ||
        item.full_name.toLowerCase().includes(q) ||
        item.desired_program.toLowerCase().includes(q) ||
        item.application_number.toLowerCase().includes(q)
    )
    .slice(0, 4)

  const filteredEvents = upcomingEvents
    .filter(
      ev =>
        !q ||
        ev.subject.toLowerCase().includes(q) ||
        ev.program.toLowerCase().includes(q) ||
        (ev.room ?? '').toLowerCase().includes(q)
    )
    .slice(0, 4)

  return (
    <section className="surface-card bento-left-column" aria-label="Institutional workspace queue">
      <div className="bento-card-head">
        <div>
          <h2>Institutional Feed</h2>
          <p>Membership, admissions &amp; core registers</p>
        </div>
        <button
          type="button"
          className="circle-action-btn"
          onClick={() =>
            onNavigate(mode === 'schedule' ? 'Schedule' : mode === 'admissions' ? 'Admissions' : 'Students')
          }
          aria-label="Open full register"
          title="Open full register"
        >
          <ArrowUpRight size={16} />
        </button>
      </div>

      {/* Authoritative Dark Navy Institution Status Strip */}
      <div className="institution-banner-card">
        <div className="institution-banner-top">
          <div>
            <strong>{membership?.institutionName ?? 'College workspace'}</strong>
            <small>
              {accessError
                ? 'Institutional access unavailable'
                : membership
                  ? 'Active institutional workspace'
                  : email
                    ? 'Membership required'
                    : 'Guest session'}
            </small>
          </div>
          <span className="institution-banner-pill">
            {accessError ? 'Error' : membership ? `${membership.role}` : 'Portal'}
          </span>
        </div>
        <p className="institution-banner-copy">
          {accessError
            ? 'Your institution could not be selected. Contact your administrator if this continues.'
            : membership
              ? 'All authorized registers, schedules, and student records are connected.'
              : email
                ? 'Your account does not have an active institution membership yet.'
                : 'Sign in with your institutional credentials to inspect live registers.'}
        </p>
        {!email && (
          <button type="button" className="institution-banner-action" onClick={onSignIn}>
            Sign in <ArrowRight size={13} />
          </button>
        )}
      </div>

      <label className="left-inner-search">
        <Search size={14} />
        <span className="sr-only">Filter feed</span>
        <input
          value={filter}
          onChange={e => setFilter(e.target.value)}
          placeholder="Filter applicants, classes or registers…"
        />
      </label>

      <div className="left-mode-switch" role="tablist" aria-label="Feed view">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'admissions'}
          className={mode === 'admissions' ? 'active' : ''}
          onClick={() => setMode('admissions')}
        >
          Admissions
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'schedule'}
          className={mode === 'schedule' ? 'active' : ''}
          onClick={() => setMode('schedule')}
        >
          Schedule
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'registers'}
          className={mode === 'registers' ? 'active' : ''}
          onClick={() => setMode('registers')}
        >
          Registers
        </button>
      </div>

      <div className="editorial-stack">
        {mode === 'admissions' ? (
          !role || !['admin', 'staff'].includes(role) ? (
            <div className="empty-row" style={{ padding: '24px 12px', flexDirection: 'column' }}>
              <ClipboardList size={20} />
              <span>Sign in with an authorized staff account to view recent applications.</span>
            </div>
          ) : admissionsError ? (
            <div className="empty-row">Admissions could not be loaded.</div>
          ) : filteredAdmissions.length === 0 ? (
            <div className="empty-row" style={{ padding: '24px 12px', flexDirection: 'column' }}>
              <span>No applications match or have been registered yet.</span>
              <button type="button" className="text-button" onClick={() => onNavigate('Admissions')}>
                Open Admissions <ArrowRight size={13} />
              </button>
            </div>
          ) : (
            filteredAdmissions.map(item => {
              const dt = new Date(`${item.created_at.slice(0, 10)}T12:00:00`)
              const dayNum = dt.toLocaleDateString('en', { day: '2-digit' })
              const monthShort = dt.toLocaleDateString('en', { month: 'short' })
              return (
                <button
                  type="button"
                  key={item.id}
                  className="editorial-item-card"
                  onClick={() => onNavigate('Admissions')}
                >
                  <div className="editorial-item-top">
                    <div className="avatar-cluster">
                      <span className="circle-monogram">{initials(item.full_name)}</span>
                      <span className="circle-monogram secondary">{initials(item.desired_program)}</span>
                    </div>
                    <div className="date-stamp-cluster">
                      <div className="date-stamp-text">
                        <strong className="mono">{item.application_number}</strong>
                        <small>{item.guardian_name}</small>
                      </div>
                      <span className="date-circle-badge">
                        <b>{dayNum}</b>
                        <span>{monthShort}</span>
                      </span>
                    </div>
                  </div>
                  <div className="editorial-item-title">{item.full_name}</div>
                  <div className="editorial-item-desc">
                    <span>{item.desired_program}</span>
                    <span className={`status-pill status-${item.status}`}>{item.status}</span>
                  </div>
                </button>
              )
            })
          )
        ) : mode === 'schedule' ? (
          !role || !['admin', 'staff'].includes(role) ? (
            <div className="empty-row" style={{ padding: '24px 12px', flexDirection: 'column' }}>
              <CalendarDays size={20} />
              <span>Sign in with staff access to view upcoming scheduled classes.</span>
            </div>
          ) : filteredEvents.length === 0 ? (
            <div className="empty-row" style={{ padding: '24px 12px', flexDirection: 'column' }}>
              <span>No upcoming classes or sessions scheduled.</span>
              <button type="button" className="text-button" onClick={() => onNavigate('Schedule')}>
                Open Schedule <ArrowRight size={13} />
              </button>
            </div>
          ) : (
            filteredEvents.map(ev => {
              const dt = new Date(`${ev.event_date}T12:00:00`)
              return (
                <button
                  type="button"
                  key={ev.id}
                  className="editorial-item-card"
                  onClick={() => onNavigate('Schedule')}
                >
                  <div className="editorial-item-top">
                    <div className="avatar-cluster">
                      <span className="circle-monogram">{initials(ev.subject)}</span>
                      {ev.teacher && (
                        <span className="circle-monogram secondary">{initials(ev.teacher)}</span>
                      )}
                    </div>
                    <div className="date-stamp-cluster">
                      <div className="date-stamp-text">
                        <strong className="mono">
                          {ev.starts_at.slice(0, 5)}–{ev.ends_at.slice(0, 5)}
                        </strong>
                        <small>{ev.room || 'Room TBA'}</small>
                      </div>
                      <span className="date-circle-badge">
                        <b>{dt.toLocaleDateString('en', { day: '2-digit' })}</b>
                        <span>{dt.toLocaleDateString('en', { month: 'short' })}</span>
                      </span>
                    </div>
                  </div>
                  <div className="editorial-item-title">{ev.subject}</div>
                  <div className="editorial-item-desc">
                    <span>{ev.program}</span>
                    <span className="status-pill">{ev.event_type}</span>
                  </div>
                </button>
              )
            })
          )
        ) : (
          coreRegisters.map(reg => (
            <button
              type="button"
              key={reg.name}
              className="editorial-item-card"
              onClick={() => onNavigate(reg.name)}
            >
              <div className="editorial-item-top">
                <div className="avatar-cluster">
                  <span className="circle-monogram">{reg.code}</span>
                </div>
                <div className="date-stamp-cluster">
                  <div className="date-stamp-text">
                    <strong>{reg.badge}</strong>
                    <small>Core register</small>
                  </div>
                  <span className="date-circle-badge">
                    <b>{reg.day}</b>
                    <span>{reg.unit}</span>
                  </span>
                </div>
              </div>
              <div className="editorial-item-title">{reg.name}</div>
              <div className="editorial-item-desc">
                <span>{reg.subtitle}</span>
                <ArrowRight size={14} />
              </div>
            </button>
          ))
        )}
      </div>
    </section>
  )
}

export function CollectionOverview({
  role,
  payments,
  charges = [],
  feesError,
  onOpenFees,
}: {
  role: string | null
  payments: FeePayment[]
  charges?: FeeCharge[]
  feesError: boolean
  onOpenFees?: () => void
}) {
  const nowNepal = nepalYearMonth(new Date())
  const year = nowNepal.year
  const monthly = Array.from({ length: 12 }, (_, month) =>
    payments
      .filter(payment => {
        const date = nepalYearMonth(new Date(payment.recorded_at))
        return date.year === year && date.month === month
      })
      .reduce((sum, payment) => sum + payment.amount_paisa, 0)
  )
  const max = Math.max(...monthly, 0)
  const annualTotal = monthly.reduce((sum, amount) => sum + amount, 0)
  const totalBilled = charges.reduce((sum, charge) => sum + charge.amount_paisa, 0)
  const totalAllTimeCollected = payments.reduce((sum, payment) => sum + payment.amount_paisa, 0)
  const outstanding = Math.max(0, totalBilled - totalAllTimeCollected)

  const peakIndex = max > 0 ? monthly.indexOf(max) : nowNepal.month
  const [selectedMonth, setSelectedMonth] = useState<number>(peakIndex)
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const activeMonth = monthly[selectedMonth] !== undefined ? selectedMonth : peakIndex
  const activeAmount = monthly[activeMonth] ?? 0

  const svgW = 600
  const svgH = 180
  const baseLineY = 172
  const topPad = 16
  const plotRange = baseLineY - topPad
  const points = monthly.map((val, idx) => {
    const x = ((idx + 0.5) / 12) * svgW
    const ratio = max > 0 ? val / max : 0
    const y = baseLineY - ratio * plotRange
    return { x, y }
  })
  const linePath = buildSmoothPath(points, baseLineY)
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${baseLineY} L ${points[0].x.toFixed(1)} ${baseLineY} Z`
      : ''
  const activePoint = points[activeMonth] ?? points[0]

  return (
    <section className="surface-card perf-graph-card" aria-label="Financial performance graph">
      <div className="perf-header">
        <div>
          <h2>Financial Performance</h2>
          <p>Monthly offline fee collections &amp; billing trajectory</p>
        </div>
        <div className="perf-controls">
          <span className="soft-pill-badge">
            <CalendarDays size={13} /> {year} · Nepal
          </span>
          {['super_admin', 'principal', 'admin', 'accountant'].includes(role ?? '') && onOpenFees && (
            <button
              type="button"
              className="circle-action-btn"
              onClick={onOpenFees}
              aria-label="Open Fees and Payments"
              title="Open Fees & Payments"
            >
              <ArrowUpRight size={16} />
            </button>
          )}
        </div>
      </div>

      {role !== 'admin' ? (
        <div className="empty-row" style={{ minHeight: 220, flexDirection: 'column', gap: 10 }}>
          <span className="empty-icon-circle">
            <ChartNoAxesCombined size={20} />
          </span>
          <strong style={{ color: 'var(--navy)' }}>Administrator access required</strong>
          <span>Fee collection trends and billing totals are private to institution administrators.</span>
        </div>
      ) : feesError ? (
        <div className="empty-row" style={{ minHeight: 220 }} role="alert">
          Collection data could not be loaded. Refresh the page to retry.
        </div>
      ) : (
        <>
          <div className="perf-metrics-inline">
            <div className="perf-inline-stat">
              <small>{year} Collected</small>
              <strong>{formatMoney(annualTotal)}</strong>
            </div>
            <div className="perf-inline-stat">
              <small>Total Billed</small>
              <strong>{formatMoney(totalBilled)}</strong>
            </div>
            <div className="perf-inline-stat">
              <small>Outstanding</small>
              <strong>{formatMoney(outstanding)}</strong>
            </div>
          </div>

          {max === 0 ? (
            <div className="empty-row" style={{ minHeight: 190, flexDirection: 'column', gap: 8 }}>
              <span className="empty-icon-circle">
                <ChartNoAxesCombined size={19} />
              </span>
              <strong style={{ color: 'var(--navy)' }}>No collection data for {year}</strong>
              <span>Recorded offline payments will appear along this trajectory.</span>
            </div>
          ) : (
            <>
              <div className="curve-stage">
                <div className="curve-y-axis" aria-hidden="true">
                  <span>{formatShortMoney(max)}</span>
                  <span>{formatShortMoney(max * 0.6)}</span>
                  <span>{formatShortMoney(max * 0.3)}</span>
                  <span>0</span>
                </div>

                <div className="curve-plot-area">
                  <div className="curve-ruled-bars" role="list" aria-label={`Monthly collections ${year}`}>
                    {monthly.map((amount, idx) => {
                      const heightPct = max > 0 ? Math.max(20, (amount / max) * 92) : 20
                      return (
                        <button
                          type="button"
                          key={months[idx]}
                          role="listitem"
                          className={`curve-month-hit ${idx === activeMonth ? 'active' : ''}`}
                          onClick={() => setSelectedMonth(idx)}
                          aria-label={`${months[idx]} ${year}: ${formatMoney(amount)}`}
                          title={`${months[idx]} ${year}: ${formatMoney(amount)}`}
                        >
                          <span className="curve-hatch-col" style={{ height: `${heightPct}%` }} />
                        </button>
                      )
                    })}
                  </div>

                  <svg
                    className="curve-svg-overlay"
                    viewBox={`0 0 ${svgW} ${svgH}`}
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <defs>
                      <linearGradient id="yetaCurveFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#0f213a" stopOpacity="0.14" />
                        <stop offset="100%" stopColor="#0f213a" stopOpacity="0.0" />
                      </linearGradient>
                    </defs>
                    <path d={areaPath} fill="url(#yetaCurveFill)" />
                    <path
                      d={linePath}
                      fill="none"
                      stroke="#1e3a5f"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                    />
                    {activePoint && (
                      <>
                        <circle
                          cx={activePoint.x}
                          cy={activePoint.y}
                          r="7"
                          fill="#ffffff"
                          stroke="#0f213a"
                          strokeWidth="2.5"
                        />
                        <circle cx={activePoint.x} cy={activePoint.y} r="3" fill="#0f213a" />
                      </>
                    )}
                  </svg>
                </div>

                <div className="curve-x-axis">
                  {months.map((month, idx) => (
                    <button
                      type="button"
                      key={month}
                      className={idx === activeMonth ? 'active' : ''}
                      onClick={() => setSelectedMonth(idx)}
                    >
                      {month}
                    </button>
                  ))}
                </div>
              </div>

              <div className="curve-readout-bar">
                <span>
                  {months[activeMonth]} {year}: <strong>{formatMoney(activeAmount)}</strong>
                </span>
                <span>
                  {payments.length} {payments.length === 1 ? 'receipt' : 'receipts'} recorded
                </span>
              </div>
            </>
          )}
        </>
      )}
    </section>
  )
}

export function DashboardMetrics({
  role,
  students,
  studentsError,
  attendance,
  attendanceError,
  payments,
  charges = [],
  feesError,
  teacherCount,
  staffError,
  onNavigate,
}: {
  role: string | null
  students: Student[]
  studentsError: boolean
  attendance: Attendance[]
  attendanceError: boolean
  payments: FeePayment[]
  charges?: FeeCharge[]
  feesError: boolean
  teacherCount: number
  staffError: boolean
  onNavigate?: (moduleName: string) => void
}) {
  const canReadStudents = ['super_admin', 'principal', 'admin', 'staff', 'academic_coordinator', 'admission_officer', 'librarian'].includes(role ?? '')
  const canReadAttendance = ['super_admin', 'principal', 'admin', 'staff', 'academic_coordinator'].includes(role ?? '')
  const canReadFees = ['super_admin', 'principal', 'admin', 'accountant'].includes(role ?? '')
  const today = nepalDateKey()

  const activeStudents = students.filter(s => s.active).length
  const totalStudents = students.length
  const activeRatio =
    canReadStudents && !studentsError && totalStudents > 0
      ? Math.round((activeStudents / totalStudents) * 100)
      : canReadStudents && activeStudents > 0
        ? 100
        : 0

  const todayRecords = attendance.filter(r => r.attendance_date === today)
  const presentToday = todayRecords.filter(r => r.status === 'present').length
  const attendancePct =
    canReadAttendance && !attendanceError && todayRecords.length > 0
      ? Math.round((presentToday / todayRecords.length) * 100)
      : null

  const totalCollected = payments.reduce((sum, p) => sum + p.amount_paisa, 0)
  const totalBilled = charges.reduce((sum, c) => sum + c.amount_paisa, 0)
  const collectionPct =
    canReadFees && !feesError && totalBilled > 0
      ? Math.min(100, Math.round((totalCollected / totalBilled) * 100))
      : null

  return (
    <section className="surface-card twin-card" aria-label="Institutional progress">
      <div className="bento-card-head">
        <div>
          <h2>Institutional Pulse</h2>
          <p>Cohort, faculty &amp; register completion</p>
        </div>
        <span className="soft-pill-badge">Live</span>
      </div>

      <div className="progress-subcard-stack">
        <button
          type="button"
          className="progress-subcard"
          onClick={() => onNavigate?.('Students')}
        >
          <div className="progress-subcard-head">
            <span className="progress-icon-title">
              <span className="progress-icon-pill">
                <UsersRound size={14} />
              </span>
              Active Students &amp; Faculty
            </span>
          </div>
          <div className="progress-value-row">
            <div className="progress-big-num">
              {canReadStudents && !studentsError ? activeStudents : '—'}
              <span>
                {' '}
                / {role === 'admin' && !staffError ? `${teacherCount} teachers` : 'faculty'}
              </span>
            </div>
            <span className="progress-tag-chip">
              {canReadStudents ? `${totalStudents} enrolled` : 'Restricted'}
            </span>
          </div>
          <div className="hatched-track" aria-hidden="true">
            <div className="hatched-fill" style={{ width: `${activeRatio}%` }} />
          </div>
        </button>

        <button
          type="button"
          className="progress-subcard"
          onClick={() => onNavigate?.(canReadFees ? 'Fees & Payments' : 'Attendance')}
        >
          <div className="progress-subcard-head">
            <span className="progress-icon-title">
              <span className="progress-icon-pill">
                {canReadFees ? <WalletCards size={14} /> : <ClipboardCheck size={14} />}
              </span>
              {canReadFees ? 'Collections & Attendance' : 'Today’s Attendance'}
            </span>
          </div>
          <div className="progress-value-row">
            <div className="progress-big-num" style={{ fontSize: canReadFees ? 21 : 25 }}>
              {canReadFees && !feesError
                ? formatMoney(totalCollected)
                : attendancePct !== null
                  ? `${attendancePct}%`
                  : '—'}
              <span>
                {canReadFees && collectionPct !== null
                  ? ` (${collectionPct}%)`
                  : canReadAttendance
                    ? ` · ${todayRecords.length} marked`
                    : ''}
              </span>
            </div>
            <span className="progress-tag-chip">
              {attendancePct !== null
                ? `${attendancePct}% present`
                : canReadAttendance
                  ? '0 marked today'
                  : 'Authorized'}
            </span>
          </div>
          <div className="hatched-track" aria-hidden="true">
            <div
              className="hatched-fill"
              style={{
                width: `${collectionPct ?? attendancePct ?? 0}%`,
              }}
            />
          </div>
        </button>
      </div>
    </section>
  )
}

export function CohortScorePanel({
  role,
  students,
  attendance,
  exams,
  marks,
  admissions,
  payments,
  charges,
  loans,
  books,
  copies,
  onNavigate,
}: {
  role: string | null
  students: Student[]
  attendance: Attendance[]
  exams: Examination[]
  marks: ExaminationMark[]
  admissions: Admission[]
  payments: FeePayment[]
  charges: FeeCharge[]
  loans: Loan[]
  books: Book[]
  copies: Copy[]
  onNavigate: (moduleName: string) => void
}) {
  const [tab, setTab] = useState<'cohort' | 'activity'>('cohort')
  const canReadStudents = ['admin', 'staff', 'librarian'].includes(role ?? '')

  // Compute real student scores from actual marks or attendance records
  const studentRows = canReadStudents
    ? students
        .filter(s => s.active)
        .map(student => {
          const studentMarks = marks.filter(m => m.student_id === student.id)
          const scored = studentMarks.flatMap(m => {
            const ex = exams.find(e => e.id === m.examination_id)
            return ex && ex.maximum_marks > 0 ? [Math.round((m.marks / ex.maximum_marks) * 100)] : []
          })
          const att = attendance.filter(a => a.student_id === student.id)
          const attRate = att.length
            ? Math.round(
                (att.filter(a => ['present', 'late'].includes(a.status)).length / att.length) * 100
              )
            : null
          const pct = scored.length
            ? Math.round(scored.reduce((a, b) => a + b, 0) / scored.length)
            : attRate
          return { student, pct, basis: scored.length ? 'Exam avg' : attRate !== null ? 'Attendance' : 'Enrolled' }
        })
        .sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1))
        .slice(0, 4)
    : []

  const hasStudentMetrics = studentRows.some(r => r.pct !== null)

  // Real activity items if user switches to Activity or has no student metrics
  const activityItems: { id: string; title: string; detail: string; date: string; target: string }[] = []
  if (role === 'admin') {
    for (const p of payments.slice(0, 3)) {
      const ch = charges.find(c => c.id === p.charge_id)
      const st = students.find(s => s.id === ch?.student_id)
      activityItems.push({
        id: `p-${p.id}`,
        title: formatMoney(p.amount_paisa),
        detail: `${st?.full_name ?? 'Student'} · ${p.method.replace('_', ' ')}`,
        date: p.recorded_at.slice(0, 10),
        target: 'Fees & Payments',
      })
    }
  }
  if (role && ['admin', 'staff'].includes(role)) {
    for (const ad of admissions.slice(0, 2)) {
      activityItems.push({
        id: `a-${ad.id}`,
        title: `${ad.full_name} (${ad.status})`,
        detail: ad.desired_program,
        date: ad.created_at.slice(0, 10),
        target: 'Admissions',
      })
    }
  }
  if (role && ['admin', 'librarian'].includes(role)) {
    for (const ln of loans.slice(0, 2)) {
      const cp = copies.find(c => c.id === ln.copy_id)
      const bk = books.find(b => b.id === cp?.book_id)
      activityItems.push({
        id: `l-${ln.id}`,
        title: bk?.title ?? 'Library copy',
        detail: ln.returned_at ? 'Returned' : `Due ${ln.due_on}`,
        date: ln.issued_on,
        target: 'Library',
      })
    }
  }
  const recentActivity = activityItems.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4)

  return (
    <section className="surface-card twin-card" aria-label="Student cohort and institutional activity">
      <div className="bento-card-head">
        <div>
          <h2>{tab === 'cohort' ? 'Cohort Standing' : 'Recent Activity'}</h2>
          <p>{tab === 'cohort' ? 'Exam & attendance indicators' : 'Latest institutional records'}</p>
        </div>
        <div className="left-mode-switch" style={{ padding: 3 }}>
          <button
            type="button"
            className={tab === 'cohort' ? 'active' : ''}
            onClick={() => setTab('cohort')}
            style={{ padding: '4px 10px', fontSize: 11 }}
          >
            Cohort
          </button>
          <button
            type="button"
            className={tab === 'activity' ? 'active' : ''}
            onClick={() => setTab('activity')}
            style={{ padding: '4px 10px', fontSize: 11 }}
          >
            Activity
          </button>
        </div>
      </div>

      {tab === 'cohort' ? (
        !canReadStudents ? (
          <div className="empty-row" style={{ flexDirection: 'column', padding: '24px 8px' }}>
            <Users size={18} />
            <span>Sign in with authorized staff access to view student standing.</span>
          </div>
        ) : studentRows.length === 0 ? (
          <div className="empty-row" style={{ flexDirection: 'column', padding: '24px 8px' }}>
            <span>No active students registered yet.</span>
            <button type="button" className="text-button" onClick={() => onNavigate('Students')}>
              Open Students <ArrowRight size={13} />
            </button>
          </div>
        ) : (
          <div className="gauge-list">
            {studentRows.map(({ student, pct, basis }) => (
              <button
                type="button"
                key={student.id}
                className="gauge-row"
                onClick={() => onNavigate('Students')}
              >
                <span className="gauge-avatar">{initials(student.full_name)}</span>
                <div className="gauge-body">
                  <span className="gauge-name">
                    {student.full_name}{' '}
                    <span style={{ color: 'var(--muted)', fontWeight: 500, fontSize: 11 }}>
                      · {hasStudentMetrics ? basis : student.program}
                    </span>
                  </span>
                  <div className="gauge-ruler-wrap">
                    <div className="gauge-ruler-track">
                      <div
                        className="gauge-ruler-fill"
                        style={{ width: `${pct ?? 12}%`, opacity: pct === null ? 0.35 : 1 }}
                      >
                        <span className="gauge-ruler-knob" />
                      </div>
                    </div>
                    <span className="gauge-score">{pct !== null ? `${pct}%` : '—'}</span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )
      ) : recentActivity.length === 0 ? (
        <div className="empty-row" style={{ flexDirection: 'column', padding: '24px 8px' }}>
          <Activity size={18} />
          <span>
            {role
              ? 'Updates will appear here as registers are used.'
              : 'Sign in to view institutional activity.'}
          </span>
        </div>
      ) : (
        <div className="gauge-list">
          {recentActivity.map(item => (
            <button
              type="button"
              key={item.id}
              className="gauge-row"
              onClick={() => onNavigate(item.target)}
            >
              <span className="gauge-avatar">
                <Bell size={14} />
              </span>
              <div className="gauge-body">
                <span className="gauge-name">{item.title}</span>
                <span style={{ fontSize: 11, color: 'var(--muted)' }}>{item.detail}</span>
              </div>
              <span className="mono" style={{ fontSize: 10.5, color: 'var(--muted)' }}>
                {item.date}
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  )
}

export function ExecutiveDashboardCanvas({
  email,
  membership,
  accessError,
  students,
  admissions,
  attendance,
  payments,
  charges = [],
  invoicePayments = [],
  invoices = [],
  exams,
  marks,
  timetable,
  teacherCount,
  loans,
  copies,
  onNavigate,
  onSignIn,
}: {
  email: string | null
  membership: { institutionId: string; role: string; institutionName: string } | null
  accessError: boolean
  students: Student[]
  admissions: Admission[]
  attendance: Attendance[]
  payments: FeePayment[]
  charges?: FeeCharge[]
  invoicePayments?: { id: string; receipt_number: string; student_id: string; amount_paisa: number; method: string; status: string; recorded_at: string }[]
  invoices?: { id: string; total_paisa: number; paid_paisa: number; status: string }[]
  exams: Examination[]
  marks: ExaminationMark[]
  timetable: TimetableEvent[]
  teacherCount: number
  loans: Loan[]
  copies: Copy[]
  onNavigate: (tab: string) => void
  onSignIn: () => void
}) {
  const today = nepalDateKey()
  const nowNepal = nepalYearMonth(new Date())
  const year = nowNepal.year
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

  // Combine both modern invoice payments and legacy fee payments cleanly
  const allReceipts = [
    ...invoicePayments
      .filter(p => p.status === 'completed' && p.amount_paisa > 0)
      .map(p => ({ id: p.id, ref: p.receipt_number, studentId: p.student_id, amount: p.amount_paisa, date: p.recorded_at, method: p.method })),
    ...payments.map(p => ({ id: p.id, ref: `LEG-${p.id.slice(0, 6).toUpperCase()}`, studentId: '', amount: p.amount_paisa, date: p.recorded_at, method: p.method })),
  ]

  const monthlyTotals = Array.from({ length: 12 }, (_, m) =>
    allReceipts
      .filter(r => {
        const d = nepalYearMonth(new Date(r.date))
        return d.year === year && d.month === m
      })
      .reduce((s, r) => s + r.amount, 0)
  )
  const peakVal = Math.max(...monthlyTotals, 0)
  const peakIdx = peakVal > 0 ? monthlyTotals.indexOf(peakVal) : nowNepal.month
  const [activeMonth, setActiveMonth] = useState(peakIdx)

  const totalCollectedPaisa =
    invoicePayments.reduce((s, p) => s + p.amount_paisa, 0) +
    payments.reduce((s, p) => s + p.amount_paisa, 0)
  const totalBilledPaisa =
    invoices.reduce((s, i) => s + i.total_paisa, 0) +
    charges.reduce((s, c) => s + c.amount_paisa, 0)
  const collectionPct = totalBilledPaisa > 0 ? Math.min(100, Math.round((totalCollectedPaisa / totalBilledPaisa) * 100)) : 0

  const activeStudents = students.filter(s => s.active)
  const todayAttendance = attendance.filter(a => a.attendance_date === today)
  const presentToday = todayAttendance.filter(a => ['present', 'late'].includes(a.status)).length
  const attendancePct = todayAttendance.length > 0 ? Math.round((presentToday / todayAttendance.length) * 100) : 0
  const publishedExams = exams.filter(e => Boolean(e.published_at)).length
  const openLoans = loans.filter(l => !l.returned_at).length

  const programBreakdown = Array.from(
    activeStudents.reduce((map, s) => {
      map.set(s.program, (map.get(s.program) ?? 0) + 1)
      return map
    }, new Map<string, number>())
  )
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)

  const pendingAdmissions = admissions.filter(a => !['rejected', 'confirmed'].includes(a.status)).slice(0, 6)
  const upcomingTimetable = timetable.filter(t => t.event_date >= today).slice(0, 4)

  const quickDock = [
    { label: 'Students', meta: `${activeStudents.length} active`, short: 'ST', tone: '#EDF4FF', fg: '#1E40AF', target: 'Students' },
    { label: 'Admissions', meta: `${admissions.length} applications`, short: 'AD', tone: '#FEF7E6', fg: '#92400E', target: 'Admissions' },
    { label: 'Fees & Receipts', meta: formatShortMoney(totalCollectedPaisa), short: 'NP', tone: '#ECFDF5', fg: '#065F46', target: 'Fees & Payments' },
    { label: 'Attendance', meta: `${todayAttendance.length} marked today`, short: 'AT', tone: '#F3F0FF', fg: '#5B21B6', target: 'Attendance' },
    { label: 'Examinations', meta: `${publishedExams}/${exams.length} published`, short: 'EX', tone: '#FFF1EE', fg: '#9A3412', target: 'Exams' },
    { label: 'Teachers & Staff', meta: `${teacherCount} active faculty`, short: 'FC', tone: '#F1F4F9', fg: '#3E495E', target: 'Teachers & Staff' },
  ]

  if (!email) {
    return (
      <section className="navy-hero-band">
        <div className="navy-hero-top" style={{ borderBottom: 0, paddingBottom: 0 }}>
          <div>
            <span className="navy-hero-eyebrow">SCOPEOS · EDUCATION MANAGEMENT PLATFORM</span>
            <h2 className="navy-hero-title">Welcome to ScopeOS</h2>
            <p className="navy-hero-sub">
              {accessError
                ? 'Institutional membership could not be loaded for this session.'
                : 'Sign in with your administrator, principal, faculty, accounts, HR, admissions, student, guardian, or librarian credentials.'}
            </p>
          </div>
          <button type="button" className="primary-button" style={{ background: '#ffffff', color: '#101F38' }} onClick={onSignIn}>
            Sign in to workspace <ArrowRight size={15} />
          </button>
        </div>
      </section>
    )
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Row 1: Quick Capability Medallions (Ref-1 Horizontal Tile Strip) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {quickDock.map(tile => (
          <button
            key={tile.label}
            type="button"
            onClick={() => onNavigate(tile.target)}
            className="bg-white border border-[#E6EBF2] rounded-xl p-3.5 text-left hover:border-[#101F38]/30 hover:-translate-y-0.5 transition-all flex items-center gap-3 shadow-xs"
          >
            <span
              className="w-10 h-10 rounded-lg grid place-items-center text-xs font-bold shrink-0"
              style={{ backgroundColor: tile.tone, color: tile.fg }}
            >
              {tile.short}
            </span>
            <div className="min-w-0">
              <strong className="block text-[13px] font-semibold text-slate-900 truncate">{tile.label}</strong>
              <span className="block text-[11px] text-slate-500 truncate tabular-nums">{tile.meta}</span>
            </div>
          </button>
        ))}
      </div>

      {/* Row 2: 3-Column Asymmetrical Composition (Directory Spine + Operations Ledger & Bar Analytics + Audit Ring) */}
      <div className="executive-tri-grid">
        {/* Left Spine: Cohorts, Academic Programs & Upcoming Classes */}
        <aside className="bg-white border border-[#E6EBF2] rounded-2xl p-4 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-[14.5px] font-bold text-slate-900">Active Cohorts</h2>
              <p className="text-[11.5px] text-slate-500">{membership?.institutionName ?? 'Your Institution'}</p>
            </div>
            <button type="button" className="text-button" style={{ fontSize: 12 }} onClick={() => onNavigate('Students')}>
              View all
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {programBreakdown.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">No student cohorts enrolled yet.</p>
            ) : (
              programBreakdown.map(([prog, count], idx) => (
                <button
                  key={prog}
                  type="button"
                  onClick={() => onNavigate('Students')}
                  className="w-full py-2.5 flex items-center justify-between gap-2 text-left hover:bg-slate-50/70 px-1 rounded-lg transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-6 h-6 rounded-md text-[10px] font-bold grid place-items-center shrink-0"
                      style={{
                        backgroundColor: idx % 2 === 0 ? '#EDF4FF' : '#FEF7E6',
                        color: idx % 2 === 0 ? '#1E40AF' : '#92400E',
                      }}
                    >
                      {prog.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="text-[13px] font-medium text-slate-800 truncate">{prog}</span>
                  </div>
                  <span className="text-xs font-semibold text-slate-500 tabular-nums">{count}</span>
                </button>
              ))
            )}
          </div>

          <div className="pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Upcoming Sessions</span>
              <button type="button" className="text-button" style={{ fontSize: 11.5 }} onClick={() => onNavigate('Schedule')}>
                Schedule
              </button>
            </div>
            {upcomingTimetable.length === 0 ? (
              <p className="text-xs text-slate-500">No upcoming timetable sessions.</p>
            ) : (
              <div className="space-y-2">
                {upcomingTimetable.map(ev => (
                  <div key={ev.id} className="text-xs flex items-center justify-between gap-2 py-1">
                    <span className="font-medium text-slate-800 truncate">{ev.subject}</span>
                    <span className="font-mono text-[11px] text-slate-500 shrink-0">{ev.starts_at.slice(0, 5)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            className="primary-button w-full justify-center"
            onClick={() => onNavigate('Institution setup')}
          >
            Institution Setup
          </button>
        </aside>

        {/* Center Operational Stage: Admissions & Fee Ledger + Monthly Bar Trajectory */}
        <div className="flex flex-col gap-4 min-w-0">
          <section className="bg-white border border-[#E6EBF2] rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3.5">
              <div>
                <h2 className="text-[15px] font-bold text-slate-900">Admissions &amp; Live Activity</h2>
                <p className="text-xs text-slate-500">Recent applicant pipeline and fee settlements</p>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" className="outline-button" style={{ padding: '5px 11px', fontSize: 12 }} onClick={() => onNavigate('Admissions')}>
                  Admissions ({admissions.length})
                </button>
                <button type="button" className="outline-button" style={{ padding: '5px 11px', fontSize: 12 }} onClick={() => onNavigate('Fees & Payments')}>
                  Fee Ledger
                </button>
              </div>
            </div>

            {pendingAdmissions.length === 0 && allReceipts.length === 0 ? (
              <div className="empty-row">No admissions or receipt transactions recorded yet.</div>
            ) : (
              <div className="table-scroll-wrap">
                <table className="w-full text-left border-collapse text-[13px]">
                  <thead>
                    <tr className="border-b border-slate-200 text-[10.5px] uppercase tracking-wider text-slate-400">
                      <th className="py-2 pr-3">Reference</th>
                      <th className="py-2 pr-3">Person / Cohort</th>
                      <th className="py-2 pr-3">Detail</th>
                      <th className="py-2 text-right">Status / Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pendingAdmissions.slice(0, 4).map(adm => (
                      <tr key={adm.id} className="hover:bg-slate-50/60 cursor-pointer" onClick={() => onNavigate('Admissions')}>
                        <td className="py-2.5 pr-3 font-mono text-xs text-slate-500">{adm.application_number}</td>
                        <td className="py-2.5 pr-3">
                          <div className="flex items-center gap-2">
                            <span className="w-6 h-6 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold grid place-items-center shrink-0">
                              {initials(adm.full_name)}
                            </span>
                            <strong className="text-slate-900 font-medium">{adm.full_name}</strong>
                          </div>
                        </td>
                        <td className="py-2.5 pr-3 text-slate-600">{adm.desired_program}</td>
                        <td className="py-2.5 text-right">
                          <span className={`pastel-badge ${adm.status === 'approved' || adm.status === 'confirmed' ? 'pastel-badge-mint' : 'pastel-badge-cream'}`}>
                            {adm.status.replace('_', ' ')}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {allReceipts.slice(0, 3).map(rec => {
                      const stu = students.find(s => s.id === rec.studentId)
                      return (
                        <tr key={rec.id} className="hover:bg-slate-50/60 cursor-pointer" onClick={() => onNavigate('Fees & Payments')}>
                          <td className="py-2.5 pr-3 font-mono text-xs text-slate-500">{rec.ref}</td>
                          <td className="py-2.5 pr-3 font-medium text-slate-900">{stu?.full_name ?? 'Fee Payment'}</td>
                          <td className="py-2.5 pr-3 text-slate-600 capitalize">{rec.method.replace('_', ' ')}</td>
                          <td className="py-2.5 text-right font-semibold tabular-nums text-emerald-700">{formatMoney(rec.amount)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="bg-white border border-[#E6EBF2] rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-[15px] font-bold text-slate-900">Collection Statistics ({year})</h2>
                <p className="text-xs text-slate-500">
                  {months[activeMonth]}: <strong className="text-slate-900 tabular-nums">{formatMoney(monthlyTotals[activeMonth] ?? 0)}</strong> · Annual total <strong className="text-slate-900 tabular-nums">{formatMoney(monthlyTotals.reduce((a, b) => a + b, 0))}</strong>
                </p>
              </div>
              <span className="pastel-badge pastel-badge-slate">Asia/Kathmandu</span>
            </div>

            <div className="grid grid-cols-12 gap-2 items-end h-36 pt-4">
              {months.map((label, idx) => {
                const val = monthlyTotals[idx] ?? 0
                const hPct = peakVal > 0 ? Math.max(10, Math.round((val / peakVal) * 100)) : 12
                const isSelected = idx === activeMonth
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => setActiveMonth(idx)}
                    className="flex flex-col items-center gap-1.5 h-full justify-end group"
                    title={`${label}: ${formatMoney(val)}`}
                  >
                    <span className={`text-[10px] font-semibold tabular-nums ${isSelected ? 'text-slate-900' : 'text-slate-400 group-hover:text-slate-700'}`}>
                      {val > 0 ? formatShortMoney(val) : '·'}
                    </span>
                    <div
                      className="w-full max-w-[26px] rounded-t-md transition-all"
                      style={{
                        height: `${hPct}%`,
                        backgroundColor: isSelected ? '#101F38' : val > 0 ? '#D8D0BE' : '#EDF1F7',
                      }}
                    />
                    <span className={`text-[10.5px] font-mono ${isSelected ? 'font-bold text-slate-900' : 'text-slate-400'}`}>
                      {label.slice(0, 2)}
                    </span>
                  </button>
                )
              })}
            </div>
          </section>
        </div>

        {/* Right Audit & Standing Ring Column */}
        <div className="flex flex-col gap-4">
          <div className="bg-white border border-[#E6EBF2] rounded-2xl p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-[15px] font-bold text-slate-900">Institutional Standing</h3>
                <p className="text-xs text-slate-500">Live fee &amp; attendance audit</p>
              </div>
              <span className="pastel-badge pastel-badge-blue">Live</span>
            </div>

            <div className="flex items-center justify-center py-2">
              <div className="relative w-32 h-32">
                <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
                  <circle cx="60" cy="60" r="50" fill="none" stroke="#EDF1F7" strokeWidth="9" />
                  <circle
                    cx="60"
                    cy="60"
                    r="50"
                    fill="none"
                    stroke="#101F38"
                    strokeWidth="9"
                    strokeLinecap="round"
                    strokeDasharray={2 * Math.PI * 50}
                    strokeDashoffset={(2 * Math.PI * 50) * (1 - (totalBilledPaisa > 0 ? collectionPct : attendancePct) / 100)}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-2xl font-bold text-slate-900 tabular-nums">
                    {totalBilledPaisa > 0 ? collectionPct : attendancePct}%
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {totalBilledPaisa > 0 ? 'COLLECTED' : 'ATTENDANCE'}
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-3 pt-1">
              {[
                { label: `Today Attendance (${presentToday}/${todayAttendance.length || 0})`, pct: attendancePct, color: '#065F46' },
                { label: `Fee Collection (${formatShortMoney(totalCollectedPaisa)})`, pct: collectionPct, color: '#1E40AF' },
                { label: `Library Circulation (${openLoans}/${copies.length || 0})`, pct: copies.length ? Math.round((openLoans / copies.length) * 100) : 0, color: '#92400E' },
                { label: `Marks Recorded (${marks.length})`, pct: exams.length ? Math.min(100, Math.round((publishedExams / exams.length) * 100)) : 0, color: '#5B21B6' },
              ].map(row => (
                <div key={row.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700 truncate pr-2">{row.label}</span>
                    <span className="font-bold text-slate-900 tabular-nums shrink-0">{row.pct}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${row.pct}%`, backgroundColor: row.color }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
