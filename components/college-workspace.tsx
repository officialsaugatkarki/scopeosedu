'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createSupabaseBrowserClient } from '@/lib/supabase/client'
import { AdmissionsRegister, type Admission } from '@/components/admissions-register'
import { LibraryWorkspace, StudentsWorkspace, type Student, type Book, type Copy, type Loan } from '@/components/library-workspace'
import { AttendanceWorkspace, FeesWorkspace, type Attendance, type FeeCharge, type FeePayment } from '@/components/attendance-fees'
import {
  LeftInstitutionalColumn,
  CollectionOverview,
  DashboardMetrics,
  CohortScorePanel,
} from '@/components/dashboard-overview'
import { StaffWorkspace, type StaffMember } from '@/components/staff-workspace'
import { ExaminationsWorkspace, type Examination, type ExaminationMark } from '@/components/examinations-workspace'
import { TimetableWorkspace, type TimetableEvent } from '@/components/timetable-workspace'
import { FoundationWorkspace, type FoundationData } from '@/components/foundation-workspace'
import { PayrollWorkspace, AccountingWorkspace } from '@/components/erp-payroll-accounting'
import { CampusOperationsWorkspace, NoticesWorkspace, ReportsWorkspace } from '@/components/erp-operations-modules'
import { AssignmentsWorkspace } from '@/components/assignments-workspace'
import { MessagingWorkspace } from '@/components/messaging-workspace'
import { AccountSecurityModal } from '@/components/account-security-modal'
import {
  AccountsDashboard,
  LibrarianDashboard,
  ParentDashboard,
  StudentDashboard,
  SuperAdminSystemStrip,
  TeacherDashboard,
} from '@/components/role-dashboards'
import { markNotificationRead } from '@/app/account-actions'
import { getRoleLabel, hasPermission, isAdminLikeRole, type Permission } from '@/lib/rbac-shared'
import type { ErpBundle, UserProfile } from '@/lib/erp-types'
import { nepalDateKey } from '@/lib/nepal-date'
import {
  Activity,
  ArrowRight,
  Banknote,
  BedDouble,
  Bell,
  BookOpen,
  Boxes,
  Bus,
  CalendarDays,
  ChartNoAxesCombined,
  ChevronDown,
  CircleHelp,
  ClipboardCheck,
  ClipboardList,
  FileBarChart,
  FileText,
  GraduationCap,
  Layers,
  LibraryBig,
  LogIn,
  LogOut,
  Menu,
  MessageSquare,
  Pin,
  PinOff,
  Search,
  Settings,
  ShieldCheck,
  UserCheck,
  Users,
  UsersRound,
  WalletCards,
  X,
} from 'lucide-react'

type SectionDef = {
  label: string
  icon: typeof Activity
  group?: string
  domain: 'Overview' | 'Academics' | 'Operations'
  permission?: Permission | 'student_or_parent' | 'messaging'
}

const sections: SectionDef[] = [
  { label: 'Overview', icon: Activity, group: 'WORKSPACE', domain: 'Overview' },
  { label: 'Institution setup', icon: Settings, group: 'ACADEMICS', domain: 'Academics', permission: 'system.configure' },
  { label: 'Students', icon: UsersRound, domain: 'Academics', permission: 'students.read' },
  { label: 'Admissions', icon: ClipboardList, domain: 'Academics', permission: 'admissions.read' },
  { label: 'Attendance', icon: ClipboardCheck, domain: 'Academics', permission: 'attendance.read' },
  { label: 'Exams', icon: FileText, domain: 'Academics', permission: 'exams.read' },
  { label: 'Assignments', icon: ClipboardCheck, domain: 'Academics', permission: 'assignments.read' },
  { label: 'Schedule', icon: CalendarDays, domain: 'Academics', permission: 'timetable.read' },
  { label: 'Teachers & Staff', icon: Users, domain: 'Academics', permission: 'teachers.read' },
  { label: 'Messages', icon: MessageSquare, group: 'OPERATIONS', domain: 'Operations', permission: 'messaging' },
  { label: 'Payroll', icon: Banknote, domain: 'Operations', permission: 'payroll.read' },
  { label: 'Fees & Payments', icon: WalletCards, domain: 'Operations', permission: 'finance.read' },
  { label: 'Accounting', icon: ChartNoAxesCombined, domain: 'Operations', permission: 'finance.fees.manage' },
  { label: 'Library', icon: LibraryBig, domain: 'Operations', permission: 'library.read' },
  { label: 'Notices', icon: Bell, domain: 'Operations', permission: 'notices.read' },
  { label: 'Transport', icon: Bus, domain: 'Operations', permission: 'campus_ops.manage' },
  { label: 'Hostel', icon: BedDouble, domain: 'Operations', permission: 'campus_ops.manage' },
  { label: 'Inventory', icon: Boxes, domain: 'Operations', permission: 'campus_ops.manage' },
  { label: 'Reports', icon: FileBarChart, domain: 'Operations', permission: 'reports.institutional' },
]

function canSeeSection(role: string | null, sec: SectionDef): boolean {
  if (!role) return true
  if (!sec.permission) return true
  if (sec.permission === 'messaging') return role !== 'accountant' && role !== 'librarian'
  if (role === 'student') {
    return ['Overview', 'Attendance', 'Exams', 'Assignments', 'Schedule', 'Library', 'Notices', 'Fees & Payments', 'Messages'].includes(sec.label)
  }
  if (role === 'parent') {
    return ['Overview', 'Attendance', 'Exams', 'Assignments', 'Schedule', 'Notices', 'Fees & Payments', 'Messages'].includes(sec.label)
  }
  if (sec.permission === 'student_or_parent') return false
  return hasPermission(role, sec.permission)
}

function SignIn({ onClose }: { onClose: () => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [mfaFactorId, setMfaFactorId] = useState('')
  const [mfaCode, setMfaCode] = useState('')
  const [mode, setMode] = useState<'login' | 'forgot' | 'mfa'>('login')
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setInfo('')
    try {
      const client = createSupabaseBrowserClient()
      if (mode === 'forgot') {
        const { error: resetErr } = await client.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}/auth/reset-password`,
        })
        await fetch('/api/auth/session-event', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ event: 'password_reset_request', email: email.trim() }),
        }).catch(() => {})
        if (resetErr) setError('Unable to send reset link. Please wait and try again.')
        else setInfo('If that email is registered, a password reset link has been sent.')
      } else if (mode === 'mfa') {
        const { data: challenge, error: chErr } = await client.auth.mfa.challenge({ factorId: mfaFactorId })
        if (chErr || !challenge) {
          setError('Could not initiate MFA challenge.')
        } else {
          const { error: verErr } = await client.auth.mfa.verify({
            factorId: mfaFactorId,
            challengeId: challenge.id,
            code: mfaCode.trim(),
          })
          if (verErr) setError('Invalid authenticator code.')
          else {
            await fetch('/api/auth/session-event', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ event: 'login_success', email: email.trim() }),
            }).catch(() => {})
            window.location.reload()
          }
        }
      } else {
        const { error: signErr } = await client.auth.signInWithPassword({
          email: email.trim(),
          password,
        })
        if (signErr) {
          await fetch('/api/auth/session-event', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ event: 'login_failed', email: email.trim() }),
          }).catch(() => {})
          setError(
            signErr.code === 'email_not_confirmed'
              ? 'Please confirm your email address before signing in.'
              : signErr.status === 429
                ? 'Too many attempts. Please wait and try again.'
                : signErr.code === 'invalid_credentials'
                  ? 'Invalid email or password.'
                  : 'Unable to sign in. Please try again.'
          )
        } else {
          const { data: aal } = await client.auth.mfa.getAuthenticatorAssuranceLevel()
          if (aal && aal.nextLevel === 'aal2' && aal.currentLevel !== 'aal2') {
            const { data: factors } = await client.auth.mfa.listFactors()
            const totp = factors?.totp?.[0]
            if (totp) {
              setMfaFactorId(totp.id)
              setMode('mfa')
              setBusy(false)
              return
            }
          }
          await fetch('/api/auth/session-event', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ event: 'login_success', email: email.trim() }),
          }).catch(() => {})
          window.location.reload()
        }
      }
    } catch {
      setError('Unable to connect. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section className="login-panel" role="dialog" aria-modal="true" aria-labelledby="login-title" onClick={e => e.stopPropagation()}>
        <button type="button" className="icon-button close" onClick={onClose} aria-label="Close sign in">
          <X size={18} />
        </button>
        <div className="login-mark"><GraduationCap size={22} /></div>
        <p className="eyebrow">HETAUDA CITY COLLEGE · YETAOS</p>
        <h2 id="login-title">
          {mode === 'forgot' ? 'Reset password' : mode === 'mfa' ? 'Two-Factor Verification' : 'Sign in to your account'}
        </h2>
        <p className="login-copy">
          {mode === 'forgot'
            ? 'Enter your institutional email address to receive a secure password recovery link.'
            : mode === 'mfa'
              ? 'Enter the 6-digit code from your authenticator app.'
              : 'Accounts are provisioned and invited by Hetauda City College administration.'}
        </p>

        <form onSubmit={submit} className="login-form">
          {mode === 'mfa' ? (
            <>
              <label htmlFor="mfa-code">Authenticator code</label>
              <input
                id="mfa-code"
                value={mfaCode}
                onChange={e => setMfaCode(e.target.value)}
                placeholder="123456"
                required
                autoFocus
              />
            </>
          ) : (
            <>
              <label htmlFor="email">Email address</label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="you@hcc.edu.np"
              />
              {mode === 'login' && (
                <>
                  <label htmlFor="password">Password</label>
                  <input
                    id="password"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="Enter your password"
                  />
                </>
              )}
            </>
          )}

          {error && <p className="form-error" role="alert">{error}</p>}
          {info && <p className="admission-message" role="status">{info}</p>}

          <button type="submit" className="primary-button login-button" disabled={busy}>
            {busy ? 'Please wait…' : mode === 'forgot' ? 'Send reset link' : mode === 'mfa' ? 'Verify code' : 'Sign in'}{' '}
            <ArrowRight size={15} />
          </button>
        </form>

        <button
          type="button"
          className="text-button auth-switch"
          onClick={() => {
            setMode(mode === 'login' ? 'forgot' : 'login')
            setError('')
            setInfo('')
          }}
        >
          {mode === 'login' ? 'Forgot password? Recover account' : 'Back to sign in'}
        </button>
        <p className="login-note">
          <ShieldCheck size={14} /> Controlled institutional onboarding · No self-assigned admin access.
        </p>
      </section>
    </div>
  )
}

type Membership = { institutionId: string; role: string; institutionName: string }

export function CollegeWorkspace({
  currentUserId,
  currentProfile,
  email,
  membership,
  accessError,
  admissions,
  admissionsError,
  students,
  studentsError,
  books,
  copies,
  loans,
  libraryError,
  attendance,
  charges,
  payments,
  attendanceError,
  feesError,
  staff,
  staffError,
  exams,
  marks,
  examinationsError,
  timetable,
  timetableError,
  foundation,
  erp,
}: {
  currentUserId: string | null
  currentProfile: UserProfile | null
  email: string | null
  membership: Membership | null
  accessError: boolean
  admissions: Admission[]
  admissionsError: boolean
  students: Student[]
  studentsError: boolean
  books: Book[]
  copies: Copy[]
  loans: Loan[]
  libraryError: boolean
  attendance: Attendance[]
  charges: FeeCharge[]
  payments: FeePayment[]
  attendanceError: boolean
  feesError: boolean
  staff: StaffMember[]
  staffError: boolean
  exams: Examination[]
  marks: ExaminationMark[]
  examinationsError: boolean
  timetable: TimetableEvent[]
  timetableError: boolean
  foundation?: FoundationData
  erp: ErpBundle
}) {
  const router = useRouter()
  const [selected, setSelected] = useState('Overview')
  const [sidebarPinned, setSidebarPinned] = useState(false)
  const [loginOpen, setLoginOpen] = useState(false)
  const [securityModalOpen, setSecurityModalOpen] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchFocused, setSearchFocused] = useState(false)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const mainRef = useRef<HTMLElement>(null)

  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        searchInputRef.current?.focus()
      }
      if (event.key === 'Escape') {
        setSearchFocused(false)
        setDrawerOpen(false)
        setNotifOpen(false)
        setAccountOpen(false)
        setSearchQuery('')
        searchInputRef.current?.blur()
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [])

  async function signOut() {
    await fetch('/api/auth/session-event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event: 'logout', institutionId: membership?.institutionId }),
    }).catch(() => {})
    const client = createSupabaseBrowserClient()
    await client.auth.signOut()
    window.location.reload()
  }

  const navigate = (name: string) => {
    setSelected(name)
    setDrawerOpen(false)
    setNotifOpen(false)
    setAccountOpen(false)
    setSearchFocused(false)
    setSearchQuery('')
    mainRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const role = membership?.role ?? null
  const isAdminLike = isAdminLikeRole(role)
  const visibleSections = useMemo(() => sections.filter(sec => canSeeSection(role, sec)), [role])
  const currentSection = visibleSections.find(item => item.label === selected) ?? visibleSections[0] ?? sections[0]
  const activeDomain = selected === 'Institution setup' ? 'Setup' : currentSection.domain

  const pendingAdmissions = admissions.filter(a => !['approved', 'confirmed', 'rejected'].includes(a.status)).length
  const activeStudentCount = students.filter(s => s.active).length
  const activeTeacherCount = staff.filter(member => member.employee_type === 'teacher' && member.employment_status === 'active').length
  const openLoans = loans.filter(loan => !loan.returned_at)
  const today = nepalDateKey()
  const overdueLoansCount = openLoans.filter(loan => loan.due_on < today).length
  const overdueInvoicesCount = erp.invoices.filter(i => i.status === 'overdue').length
  const pendingPayrollCount = erp.payrollItems.filter(p => ['draft', 'pending_approval'].includes(p.status)).length
  const unreadInApp = (erp.inAppNotifications ?? []).filter(n => !n.read_at)

  const navCounts: Record<string, string | null> = {
    Students: hasPermission(role, 'students.read') && !studentsError ? String(activeStudentCount) : null,
    Admissions: hasPermission(role, 'admissions.read') && !admissionsError && pendingAdmissions > 0 ? String(pendingAdmissions) : null,
    'Teachers & Staff': hasPermission(role, 'teachers.read') && !staffError ? String(staff.length) : null,
    Payroll: hasPermission(role, 'payroll.read') && pendingPayrollCount > 0 ? String(pendingPayrollCount) : null,
    'Fees & Payments': hasPermission(role, 'finance.read') && !feesError && erp.invoices.filter(i => i.status !== 'paid').length > 0
      ? String(erp.invoices.filter(i => i.status !== 'paid').length)
      : null,
    Library: hasPermission(role, 'library.read') && !libraryError && openLoans.length > 0 ? String(openLoans.length) : null,
    Assignments: (erp.assignments ?? []).filter(a => a.status === 'published').length > 0
      ? String((erp.assignments ?? []).filter(a => a.status === 'published').length)
      : null,
    Messages: (erp.conversations ?? []).length > 0 ? String((erp.conversations ?? []).length) : null,
    Notices: erp.notices.length > 0 ? String(erp.notices.length) : null,
  }

  const notifications = useMemo(() => {
    const list: { id: string; dbId?: string; title: string; detail: string; target: string; unread?: boolean; icon: typeof Bell }[] = []
    for (const n of (erp.inAppNotifications ?? []).slice(0, 6)) {
      list.push({
        id: `inapp-${n.id}`,
        dbId: n.id,
        title: n.title,
        detail: n.body,
        target: n.link_module || 'Overview',
        unread: !n.read_at,
        icon: Bell,
      })
    }
    if (hasPermission(role, 'admissions.read') && pendingAdmissions > 0) {
      list.push({
        id: 'notif-adm',
        title: `${pendingAdmissions} application${pendingAdmissions === 1 ? '' : 's'} in pipeline`,
        detail: 'Admissions awaiting review or confirmation',
        target: 'Admissions',
        icon: ClipboardList,
      })
    }
    if (hasPermission(role, 'finance.read') && overdueInvoicesCount > 0) {
      list.push({
        id: 'notif-inv',
        title: `${overdueInvoicesCount} overdue fee invoice${overdueInvoicesCount === 1 ? '' : 's'}`,
        detail: 'Student fee dues past deadline',
        target: 'Fees & Payments',
        icon: WalletCards,
      })
    }
    if (hasPermission(role, 'library.read') && overdueLoansCount > 0) {
      list.push({
        id: 'notif-lib',
        title: `${overdueLoansCount} overdue library book${overdueLoansCount === 1 ? '' : 's'}`,
        detail: 'Issued copies past due return date',
        target: 'Library',
        icon: BookOpen,
      })
    }
    return list
  }, [erp.inAppNotifications, role, pendingAdmissions, overdueInvoicesCount, overdueLoansCount])

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) {
      return {
        modules: [] as SectionDef[],
        records: [] as { id: string; title: string; subtitle: string; tag: string; target: string }[],
      }
    }
    const matchedModules = visibleSections.filter(item => item.label.toLowerCase().includes(q))
    const records: { id: string; title: string; subtitle: string; tag: string; target: string }[] = []

    if (hasPermission(role, 'students.read') || role === 'student' || role === 'parent') {
      for (const s of students) {
        if (s.full_name.toLowerCase().includes(q) || s.admission_number.toLowerCase().includes(q) || s.program.toLowerCase().includes(q)) {
          records.push({ id: `stu-${s.id}`, title: s.full_name, subtitle: `${s.admission_number} · ${s.program}`, tag: 'Student', target: 'Students' })
        }
        if (records.length >= 5) break
      }
    }
    if (hasPermission(role, 'teachers.read')) {
      for (const person of staff) {
        if (person.full_name.toLowerCase().includes(q) || person.employee_number.toLowerCase().includes(q)) {
          records.push({ id: `stf-${person.id}`, title: person.full_name, subtitle: `${person.employee_number} · ${person.department ?? person.employee_type}`, tag: 'Staff', target: 'Teachers & Staff' })
        }
        if (records.length >= 8) break
      }
    }
    if (hasPermission(role, 'finance.read') || role === 'student' || role === 'parent') {
      for (const inv of erp.invoices) {
        if (inv.invoice_number.toLowerCase().includes(q)) {
          records.push({ id: `inv-${inv.id}`, title: inv.invoice_number, subtitle: `${inv.status} · Due ${inv.due_date}`, tag: 'Invoice', target: 'Fees & Payments' })
        }
      }
      for (const p of erp.invoicePayments ?? []) {
        if (p.receipt_number.toLowerCase().includes(q)) {
          records.push({ id: `rcp-${p.id}`, title: p.receipt_number, subtitle: `Receipt · ${p.method}`, tag: 'Receipt', target: 'Fees & Payments' })
        }
      }
    }
    if (hasPermission(role, 'library.read')) {
      for (const b of books) {
        if (b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q)) {
          records.push({ id: `bk-${b.id}`, title: b.title, subtitle: b.author, tag: 'Book', target: 'Library' })
        }
      }
    }
    if (hasPermission(role, 'assignments.read')) {
      for (const a of erp.assignments ?? []) {
        if (a.title.toLowerCase().includes(q)) {
          records.push({ id: `asg-${a.id}`, title: a.title, subtitle: a.assessment_type.replace('_', ' '), tag: 'Assignment', target: 'Assignments' })
        }
      }
    }
    for (const n of erp.notices) {
      if (n.title.toLowerCase().includes(q)) {
        records.push({ id: `ntc-${n.id}`, title: n.title, subtitle: n.category, tag: 'Notice', target: 'Notices' })
      }
    }
    if (foundation?.guardians) {
      for (const g of foundation.guardians) {
        if (g.full_name.toLowerCase().includes(q)) {
          records.push({ id: `grd-${g.id}`, title: g.full_name, subtitle: g.relationship || 'Guardian', tag: 'Parent', target: 'Institution setup' })
        }
      }
    }
    if (foundation?.subjects) {
      for (const sub of foundation.subjects) {
        if (sub.name.toLowerCase().includes(q) || sub.code.toLowerCase().includes(q)) {
          records.push({ id: `sub-${sub.id}`, title: `${sub.code} · ${sub.name}`, subtitle: 'Subject', tag: 'Subject', target: 'Institution setup' })
        }
      }
    }
    return { modules: matchedModules.slice(0, 5), records: records.slice(0, 15) }
  }, [searchQuery, visibleSections, role, students, staff, erp.invoices, erp.invoicePayments, books, erp.assignments, erp.notices, foundation])

  const domainSubModules =
    currentSection.domain === 'Academics'
      ? visibleSections.filter(s => s.domain === 'Academics')
      : currentSection.domain === 'Operations'
        ? visibleSections.filter(s => s.domain === 'Operations')
        : []

  const myStudentRecord = students.find(s => s.user_id === currentUserId) ?? (role === 'student' && students.length === 1 ? students[0] : null)

  return (
    <div className="yeta-shell">
      <header className="floating-topbar">
        <div className="brand-cluster">
          <button type="button" className="mobile-menu-trigger" onClick={() => setDrawerOpen(true)} aria-label="Open navigation">
            <Menu size={18} />
          </button>

          <button type="button" className="brand-trigger" onClick={() => navigate('Overview')}>
            <span className="brand-mark-badge"><GraduationCap size={19} /></span>
            <span className="brand-text">
              <strong>YetaOS</strong>
              <small>Hetauda City College</small>
            </span>
          </button>

          <div className="institution-pill" title={membership?.institutionName || 'Hetauda City College'}>
            <span className="institution-pill-dot">{membership?.institutionName.charAt(0).toUpperCase() || 'H'}</span>
            <span>{membership?.institutionName || 'Hetauda City College'}</span>
          </div>
        </div>

        <nav className="floating-nav-pills" aria-label="Primary workspace navigation">
          <button type="button" className={`floating-nav-pill ${activeDomain === 'Overview' ? 'active' : ''}`} onClick={() => navigate('Overview')}>
            <Activity size={14} /> Overview
          </button>
          {visibleSections.some(s => s.domain === 'Academics') && (
            <button
              type="button"
              className={`floating-nav-pill ${activeDomain === 'Academics' ? 'active' : ''}`}
              onClick={() => navigate(visibleSections.find(s => s.domain === 'Academics' && s.label !== 'Institution setup')?.label ?? 'Attendance')}
            >
              <GraduationCap size={14} /> Academics
            </button>
          )}
          {visibleSections.some(s => s.domain === 'Operations') && (
            <button
              type="button"
              className={`floating-nav-pill ${activeDomain === 'Operations' ? 'active' : ''}`}
              onClick={() => navigate(visibleSections.find(s => s.domain === 'Operations')?.label ?? 'Notices')}
            >
              <Layers size={14} /> Operations
            </button>
          )}
          {hasPermission(role, 'system.configure') && (
            <button type="button" className={`floating-nav-pill ${activeDomain === 'Setup' ? 'active' : ''}`} onClick={() => navigate('Institution setup')}>
              <Settings size={14} /> Setup
            </button>
          )}
        </nav>

        <div className="topbar-right-cluster">
          <div className="header-search-wrap">
            <label className="header-search">
              <Search size={14} />
              <span className="sr-only">Global search</span>
              <input
                ref={searchInputRef}
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                onChange={e => { setSearchQuery(e.target.value); setSearchFocused(true) }}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    const first = searchResults.modules[0]?.label ?? searchResults.records[0]?.target
                    if (first) navigate(first)
                  }
                }}
                placeholder="Global search… (⌘K)"
              />
            </label>
            {searchFocused && searchQuery.trim().length > 0 && (
              <div className="search-popover" role="listbox" aria-label="Search results">
                {searchResults.modules.length === 0 && searchResults.records.length === 0 ? (
                  <div className="empty-row" style={{ padding: '16px 10px' }}>No matches for &ldquo;{searchQuery.trim()}&rdquo;.</div>
                ) : (
                  <>
                    {searchResults.modules.length > 0 && (
                      <>
                        <div className="search-group-label">Modules</div>
                        {searchResults.modules.map(mod => (
                          <button type="button" key={mod.label} className="search-result-item" onMouseDown={() => navigate(mod.label)}>
                            <span><strong>{mod.label}</strong><small>{mod.domain}</small></span>
                            <span className="search-result-tag">Open</span>
                          </button>
                        ))}
                      </>
                    )}
                    {searchResults.records.length > 0 && (
                      <>
                        <div className="search-group-label">Records</div>
                        {searchResults.records.map(rec => (
                          <button type="button" key={rec.id} className="search-result-item" onMouseDown={() => navigate(rec.target)}>
                            <span><strong>{rec.title}</strong><small>{rec.subtitle}</small></span>
                            <span className="search-result-tag">{rec.tag}</span>
                          </button>
                        ))}
                      </>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          <div className="header-popover-wrap">
            <button
              type="button"
              className={`floating-circle-btn ${notifOpen ? 'active' : ''}`}
              onClick={() => { setNotifOpen(prev => !prev); setAccountOpen(false) }}
              aria-label="Notifications"
              aria-expanded={notifOpen}
            >
              <Bell size={16} />
              {(unreadInApp.length > 0 || notifications.length > 0) && <span className="notif-badge-dot" />}
            </button>
            {notifOpen && (
              <div className="header-popover" role="region" aria-label="Notifications">
                <div className="header-popover-head">
                  <strong>Notifications</strong>
                  {membership && unreadInApp.length > 0 ? (
                    <button
                      type="button"
                      className="text-button"
                      style={{ fontSize: 11 }}
                      onClick={() => markNotificationRead(membership.institutionId, 'all').then(() => router.refresh())}
                    >
                      Mark all read
                    </button>
                  ) : (
                    <span>{notifications.length} active</span>
                  )}
                </div>
                {notifications.length === 0 ? (
                  <div className="empty-row" style={{ padding: '18px 10px' }}>No pending alerts right now.</div>
                ) : (
                  notifications.map(n => {
                    const Icon = n.icon
                    return (
                      <button
                        type="button"
                        key={n.id}
                        className="notif-item"
                        style={{ background: n.unread ? 'var(--navy-soft)' : undefined }}
                        onClick={() => {
                          if (n.dbId && membership) {
                            markNotificationRead(membership.institutionId, n.dbId).then(() => router.refresh())
                          }
                          navigate(n.target)
                        }}
                      >
                        <span className="progress-icon-pill" style={{ flexShrink: 0 }}><Icon size={14} /></span>
                        <span><strong>{n.title}</strong><small>{n.detail}</small></span>
                      </button>
                    )
                  })
                )}
              </div>
            )}
          </div>

          <div className="header-popover-wrap">
            <button
              type="button"
              className="floating-profile-pill"
              onClick={() => {
                if (!email) setLoginOpen(true)
                else { setAccountOpen(prev => !prev); setNotifOpen(false) }
              }}
              aria-expanded={email ? accountOpen : undefined}
            >
              <span className="profile-avatar-circle">{email ? email[0].toUpperCase() : 'G'}</span>
              <span className="profile-pill-copy">
                <strong>{email ? (membership ? getRoleLabel(membership.role) : 'Account') : 'Guest access'}</strong>
                <small>{email || 'Sign in'}</small>
              </span>
              {email ? <ChevronDown size={13} /> : <LogIn size={13} />}
            </button>

            {accountOpen && email && (
              <div className="header-popover" style={{ width: 260 }} role="menu">
                <div className="header-popover-head" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 2 }}>
                  <strong>{currentProfile?.full_name || membership?.institutionName || 'Account'}</strong>
                  <span>{email}</span>
                </div>
                <div style={{ paddingTop: 6, display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <button
                    type="button"
                    className="notif-item"
                    onClick={() => { setAccountOpen(false); setSecurityModalOpen(true) }}
                  >
                    <UserCheck size={15} />
                    <span><strong>Profile, Password &amp; MFA</strong><small>Security &amp; session settings</small></span>
                  </button>
                  {hasPermission(role, 'system.configure') && (
                    <button type="button" className="notif-item" onClick={() => navigate('Institution setup')}>
                      <Settings size={15} />
                      <span><strong>Institution setup</strong><small>Configuration &amp; roles</small></span>
                    </button>
                  )}
                  <button type="button" className="notif-item" onClick={signOut}>
                    <LogOut size={15} />
                    <span><strong>Sign out</strong><small>End current session</small></span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="workspace-frame">
        <div className={`sidebar-slot ${sidebarPinned ? 'pinned' : ''}`}>
          <aside className="hover-sidebar" aria-label="YetaOS module navigation">
            <div className="sidebar-top-bar">
              <span className="sidebar-rail-label">Workspace</span>
              <button
                type="button"
                className={`sidebar-pin-btn ${sidebarPinned ? 'active' : ''}`}
                onClick={() => setSidebarPinned(prev => !prev)}
                aria-label={sidebarPinned ? 'Unpin sidebar' : 'Pin sidebar expanded'}
              >
                {sidebarPinned ? <PinOff size={14} /> : <Pin size={14} />}
              </button>
            </div>

            <nav className="sidebar-scroll" aria-label="Module navigation">
              {visibleSections.map(({ label, icon: Icon, group }, index) => (
                <div key={label}>
                  {group && <p className={`sidebar-group-heading ${index === 0 ? 'first' : ''}`}>{group}</p>}
                  <button
                    type="button"
                    className={`sidebar-nav-btn ${selected === label ? 'active' : ''}`}
                    onClick={() => navigate(label)}
                    aria-label={label}
                    title={sidebarPinned ? undefined : label}
                    aria-current={selected === label ? 'page' : undefined}
                  >
                    <Icon size={17} />
                    <span className="sidebar-nav-label">{label}</span>
                    {navCounts[label] && (
                      <>
                        <span className="sidebar-nav-badge">{navCounts[label]}</span>
                        <span className="sidebar-compact-dot" aria-hidden="true" />
                      </>
                    )}
                  </button>
                </div>
              ))}
            </nav>

            <div className="sidebar-footer">
              <div className="sidebar-help-box" title="Hetauda City College Support">
                <CircleHelp size={16} style={{ color: 'var(--slate-accent)', flexShrink: 0 }} />
                <div className="sidebar-help-copy">
                  <strong>Need assistance?</strong>
                  <small>HCC Administration</small>
                </div>
              </div>
            </div>
          </aside>
        </div>

        <main className="main-workspace" ref={mainRef}>
          {domainSubModules.length > 0 && (
            <nav className="contextual-subnav" aria-label={`${currentSection.domain} modules`}>
              {domainSubModules.map(({ label, icon: Icon }) => (
                <button type="button" key={label} className={`subnav-chip ${selected === label ? 'active' : ''}`} onClick={() => navigate(label)}>
                  <Icon size={14} />
                  <span>{label}</span>
                  {navCounts[label] && <span className="mono" style={{ fontSize: 10.5, opacity: 0.75 }}>{navCounts[label]}</span>}
                </button>
              ))}
            </nav>
          )}

          {selected === 'Overview' ? (
            <>
              <div className="editorial-header">
                <div className="editorial-title-block">
                  <h1>{role ? `${getRoleLabel(role)} Dashboard` : 'YetaOS Institutional Portal'}</h1>
                  <p>{membership?.institutionName ?? 'Hetauda City College'} · {today} Nepal Time</p>
                </div>
                <div className="editorial-controls">
                  {hasPermission(role, 'system.configure') && (
                    <button type="button" className="outline-button" onClick={() => navigate('Institution setup')}>
                      <Settings size={14} /> Setup
                    </button>
                  )}
                  <button
                    type="button"
                    className="primary-button"
                    onClick={() => (email ? navigate(role === 'student' || role === 'parent' ? 'Assignments' : role === 'librarian' ? 'Library' : 'Reports') : setLoginOpen(true))}
                  >
                    {email ? (
                      <>
                        <FileBarChart size={15} /> {role === 'student' || role === 'parent' ? 'Assignments' : role === 'librarian' ? 'Open Library' : 'View reports'}
                      </>
                    ) : (
                      <>Sign in <ArrowRight size={15} /></>
                    )}
                  </button>
                </div>
              </div>

              {role === 'accountant' ? (
                <AccountsDashboard
                  payments={payments}
                  invoicePayments={erp.invoicePayments ?? []}
                  invoices={erp.invoices}
                  charges={charges}
                  expenses={erp.expenses ?? []}
                  students={students}
                  onNavigate={navigate}
                />
              ) : role === 'teacher' ? (
                <TeacherDashboard
                  timetable={timetable}
                  assignments={erp.assignments ?? []}
                  submissions={erp.submissions ?? []}
                  evaluations={erp.evaluations ?? []}
                  exams={exams}
                  studyGroups={erp.studyGroups ?? []}
                  conversations={erp.conversations ?? []}
                  students={students}
                  onNavigate={navigate}
                />
              ) : role === 'student' ? (
                <StudentDashboard
                  student={myStudentRecord}
                  attendance={attendance}
                  timetable={timetable}
                  assignments={erp.assignments ?? []}
                  submissions={erp.submissions ?? []}
                  evaluations={erp.evaluations ?? []}
                  exams={exams}
                  marks={marks}
                  invoices={erp.invoices}
                  invoicePayments={erp.invoicePayments ?? []}
                  notices={erp.notices}
                  conversations={erp.conversations ?? []}
                  onNavigate={navigate}
                />
              ) : role === 'parent' ? (
                <ParentDashboard
                  linkedStudents={students}
                  attendance={attendance}
                  exams={exams}
                  marks={marks}
                  invoices={erp.invoices}
                  invoicePayments={erp.invoicePayments ?? []}
                  notices={erp.notices}
                  assignments={erp.assignments ?? []}
                  conversations={erp.conversations ?? []}
                  onNavigate={navigate}
                />
              ) : role === 'librarian' ? (
                <LibrarianDashboard
                  books={books}
                  copies={copies}
                  loans={loans}
                  students={students}
                  onNavigate={navigate}
                />
              ) : (
                <>
                  {isAdminLike && membership && (
                    <SuperAdminSystemStrip
                      institutionId={membership.institutionId}
                      auditCount={erp.auditLogs.length}
                      onOpenAudit={() => navigate('Institution setup')}
                    />
                  )}
                  <div className="bento-grid">
                    <LeftInstitutionalColumn
                      email={email}
                      membership={membership}
                      accessError={accessError}
                      admissions={admissions}
                      admissionsError={admissionsError}
                      timetable={timetable}
                      attendance={attendance}
                      charges={charges}
                      payments={payments}
                      books={books}
                      onNavigate={navigate}
                      onSignIn={() => setLoginOpen(true)}
                    />
                    <div className="bento-right-column">
                      <CollectionOverview
                        role={isAdminLike ? 'admin' : role}
                        payments={payments}
                        charges={charges}
                        feesError={feesError}
                        onOpenFees={() => navigate('Fees & Payments')}
                      />
                      <div className="bento-bottom-twin">
                        <DashboardMetrics
                          role={isAdminLike ? 'admin' : role}
                          students={students}
                          studentsError={studentsError}
                          attendance={attendance}
                          attendanceError={attendanceError}
                          payments={payments}
                          charges={charges}
                          feesError={feesError}
                          teacherCount={activeTeacherCount}
                          staffError={staffError}
                          onNavigate={navigate}
                        />
                        <CohortScorePanel
                          role={isAdminLike ? 'admin' : role}
                          students={students}
                          attendance={attendance}
                          exams={exams}
                          marks={marks}
                          admissions={admissions}
                          payments={payments}
                          charges={charges}
                          loans={loans}
                          books={books}
                          copies={copies}
                          onNavigate={navigate}
                        />
                      </div>
                    </div>
                  </div>
                </>
              )}
            </>
          ) : selected === 'Institution setup' ? (
            foundation ? (
              <FoundationWorkspace {...foundation} />
            ) : (
              <section className="module-empty panel">
                <span className="module-icon"><Settings size={22} /></span>
                <h2>Sign in to manage your institution</h2>
                <p>Foundation records are available to authorized institutional administrators.</p>
                {!email && <button type="button" className="primary-button" onClick={() => setLoginOpen(true)}>Sign in <ArrowRight size={15} /></button>}
              </section>
            )
          ) : selected === 'Admissions' ? (
            <AdmissionsRegister
              email={email}
              institutionId={membership?.institutionId ?? null}
              role={role}
              applications={admissions}
              campaigns={erp.campaigns}
              convertedIds={students.flatMap(student => (student.admission_application_id ? [student.admission_application_id] : []))}
              loadError={admissionsError}
              onSignIn={() => setLoginOpen(true)}
              onBack={() => navigate('Overview')}
            />
          ) : selected === 'Library' ? (
            <LibraryWorkspace
              email={email}
              institutionId={membership?.institutionId ?? null}
              role={role}
              books={books}
              copies={copies}
              loans={loans}
              students={students}
              staff={staff}
              categories={erp.libraryCategories ?? []}
              loadError={libraryError}
              onSignIn={() => setLoginOpen(true)}
              onBack={() => navigate('Overview')}
            />
          ) : selected === 'Attendance' ? (
            <AttendanceWorkspace
              email={email}
              institutionId={membership?.institutionId ?? null}
              role={role}
              students={students}
              records={attendance}
              classes={foundation?.classes ?? []}
              sections={foundation?.sections ?? []}
              subjects={foundation?.subjects ?? []}
              loadError={attendanceError}
              onSignIn={() => setLoginOpen(true)}
              onBack={() => navigate('Overview')}
            />
          ) : selected === 'Fees & Payments' ? (
            <FeesWorkspace
              email={email}
              institutionId={membership?.institutionId ?? null}
              role={role}
              students={students}
              classes={foundation?.classes ?? []}
              charges={charges}
              payments={payments}
              invoices={erp.invoices}
              invoicePayments={erp.invoicePayments ?? []}
              feeStructures={erp.feeStructures}
              feeCategories={erp.feeCategories ?? []}
              scholarships={erp.scholarships}
              expenseCategories={erp.expenseCategories ?? []}
              expenses={erp.expenses ?? []}
              bankAccounts={erp.bankAccounts}
              loadError={feesError}
              onSignIn={() => setLoginOpen(true)}
              onBack={() => navigate('Overview')}
            />
          ) : selected === 'Payroll' ? (
            <PayrollWorkspace
              email={email}
              institutionId={membership?.institutionId ?? null}
              role={role}
              staff={staff}
              salaryStructures={erp.salaryStructures}
              loansAdvances={erp.loansAdvances}
              periods={erp.payrollPeriods}
              items={erp.payrollItems}
              payments={erp.salaryPayments}
              staffAttendance={erp.staffAttendance}
              bankAccounts={erp.bankAccounts}
              onSignIn={() => setLoginOpen(true)}
              onBack={() => navigate('Overview')}
            />
          ) : selected === 'Accounting' ? (
            <AccountingWorkspace
              email={email}
              institutionId={membership?.institutionId ?? null}
              role={role}
              coa={erp.coa}
              bankAccounts={erp.bankAccounts}
              vouchers={erp.vouchers}
              journalLines={erp.journalLines}
              bankTransactions={erp.bankTransactions}
              onSignIn={() => setLoginOpen(true)}
              onBack={() => navigate('Overview')}
            />
          ) : selected === 'Exams' ? (
            <ExaminationsWorkspace
              email={email}
              institutionId={membership?.institutionId ?? null}
              role={role}
              exams={exams}
              marks={marks}
              students={students}
              gradingScales={erp.gradingScales}
              loadError={examinationsError}
              onSignIn={() => setLoginOpen(true)}
              onBack={() => navigate('Overview')}
            />
          ) : selected === 'Assignments' ? (
            <AssignmentsWorkspace
              email={email}
              institutionId={membership?.institutionId ?? null}
              role={role}
              currentUserId={currentUserId}
              students={students}
              classes={foundation?.classes ?? []}
              subjects={foundation?.subjects ?? []}
              groups={erp.studyGroups ?? []}
              assignments={erp.assignments ?? []}
              rubrics={erp.rubrics ?? []}
              rubricCriteria={erp.rubricCriteria ?? []}
              submissions={erp.submissions ?? []}
              evaluations={erp.evaluations ?? []}
              scholarshipConfigs={erp.scholarshipConfigs ?? []}
              attendance={attendance}
              exams={exams}
              marks={marks}
              onSignIn={() => setLoginOpen(true)}
              onBack={() => navigate('Overview')}
            />
          ) : selected === 'Messages' ? (
            <MessagingWorkspace
              email={email}
              institutionId={membership?.institutionId ?? null}
              role={role}
              currentUserId={currentUserId}
              studyGroups={erp.studyGroups ?? []}
              invitations={erp.groupInvitations ?? []}
              memberships={erp.groupMemberships ?? []}
              conversations={erp.conversations ?? []}
              students={students}
              guardians={foundation?.guardians ?? []}
              guardianLinks={foundation?.guardianLinks ?? []}
              onSignIn={() => setLoginOpen(true)}
              onBack={() => navigate('Overview')}
            />
          ) : selected === 'Schedule' ? (
            <TimetableWorkspace
              email={email}
              institutionId={membership?.institutionId ?? null}
              role={role}
              events={timetable}
              classes={foundation?.classes ?? []}
              sections={foundation?.sections ?? []}
              subjects={foundation?.subjects ?? []}
              teachers={staff.filter(s => s.employee_type === 'teacher')}
              loadError={timetableError}
              onSignIn={() => setLoginOpen(true)}
              onBack={() => navigate('Overview')}
            />
          ) : selected === 'Teachers & Staff' ? (
            <StaffWorkspace
              email={email}
              institutionId={membership?.institutionId ?? null}
              role={role}
              records={staff}
              loadError={staffError}
              onSignIn={() => setLoginOpen(true)}
              onBack={() => navigate('Overview')}
            />
          ) : selected === 'Students' ? (
            <StudentsWorkspace
              students={students}
              email={email}
              institutionId={membership?.institutionId ?? null}
              role={role}
              loadError={studentsError}
              onSignIn={() => setLoginOpen(true)}
              onBack={() => navigate('Overview')}
              records={attendance}
              exams={exams}
              marks={marks}
              enrollments={erp.enrollments}
              invoices={erp.invoices}
              studentNotes={erp.studentNotes}
              academicYears={foundation?.years ?? []}
              programs={foundation?.programs ?? []}
              classes={foundation?.classes ?? []}
              sections={foundation?.sections ?? []}
            />
          ) : selected === 'Notices' ? (
            <NoticesWorkspace
              email={email}
              institutionId={membership?.institutionId ?? null}
              role={role}
              notices={erp.notices}
              onSignIn={() => setLoginOpen(true)}
              onBack={() => navigate('Overview')}
            />
          ) : selected === 'Transport' || selected === 'Hostel' || selected === 'Inventory' ? (
            <CampusOperationsWorkspace
              key={selected}
              initialTab={selected === 'Transport' ? 'transport' : selected === 'Hostel' ? 'hostel' : 'inventory'}
              email={email}
              institutionId={membership?.institutionId ?? null}
              role={role}
              students={students}
              erp={erp}
              onSignIn={() => setLoginOpen(true)}
              onBack={() => navigate('Overview')}
            />
          ) : (
            <ReportsWorkspace
              role={role}
              students={students}
              admissions={admissions}
              attendance={attendance}
              staff={staff}
              charges={charges}
              payments={payments}
              books={books}
              copies={copies}
              loans={loans}
              exams={exams}
              marks={marks}
              erp={erp}
              onBack={() => navigate('Overview')}
            />
          )}

          <footer className="page-footer">
            <span>© YetaOS · Hetauda City College (HCC)</span>
            <span><ShieldCheck size={14} /> Tenant-scoped · RBAC &amp; RLS verified · Asia/Kathmandu</span>
          </footer>
        </main>
      </div>

      {drawerOpen && (
        <>
          <div className="module-drawer-backdrop" onClick={() => setDrawerOpen(false)} aria-hidden="true" />
          <aside className="module-drawer" aria-label="Full module directory">
            <div className="drawer-head">
              <div className="brand-trigger" style={{ padding: 0 }}>
                <span className="brand-mark-badge" style={{ width: 32, height: 32, borderRadius: 10 }}><GraduationCap size={17} /></span>
                <span className="brand-text">
                  <strong style={{ fontSize: 15 }}>YetaOS</strong>
                  <small>{membership?.institutionName || 'Hetauda City College'}</small>
                </span>
              </div>
              <button type="button" className="icon-button" onClick={() => setDrawerOpen(false)} aria-label="Close directory">
                <X size={16} />
              </button>
            </div>
            {visibleSections.map(({ label, icon: Icon, group }) => (
              <div key={label}>
                {group && <p className="drawer-group-title">{group}</p>}
                <button type="button" className={`drawer-nav-item ${selected === label ? 'active' : ''}`} onClick={() => navigate(label)}>
                  <Icon size={16} />
                  <span>{label}</span>
                  {navCounts[label] && <span className="drawer-count">{navCounts[label]}</span>}
                </button>
              </div>
            ))}
          </aside>
        </>
      )}

      {loginOpen && <SignIn onClose={() => setLoginOpen(false)} />}
      {securityModalOpen && email && (
        <AccountSecurityModal
          institutionId={membership?.institutionId ?? null}
          email={email}
          roleLabel={membership ? getRoleLabel(membership.role) : 'User'}
          profile={currentProfile}
          onClose={() => setSecurityModalOpen(false)}
        />
      )}
    </div>
  )
}
