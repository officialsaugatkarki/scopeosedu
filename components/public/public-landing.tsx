'use client'

import { useState } from 'react'
import Link from 'next/link'
import {
  ArrowRight,
  ArrowUpRight,
  Banknote,
  Bell,
  BookOpen,
  Building2,
  CalendarDays,
  Check,
  ChevronDown,
  ClipboardCheck,
  ClipboardList,
  Database,
  FileBarChart,
  FileText,
  FolderLock,
  KeyRound,
  Layers,
  LibraryBig,
  Lock,
  Menu,
  MessageSquare,
  ShieldCheck,
  UserCheck,
  UsersRound,
  Video,
  WalletCards,
  X,
} from 'lucide-react'
import { ScopeOsLogo } from '@/components/public/scopeos-logo'
import { SignInModal } from '@/components/public/sign-in-modal'
import { DemoRequestModal } from '@/components/public/demo-request-modal'
import type { PublicSubscriptionPlan } from '@/lib/public-requests'
import { formatCurrencyMinor } from '@/lib/platform-commercial'

const NAV_LINKS = [
  { href: '#product', label: 'Platform' },
  { href: '#solutions', label: 'Solutions' },
  { href: '#features', label: 'Features' },
  { href: '#security', label: 'Security' },
  { href: '#pricing', label: 'Pricing' },
  { href: '#about', label: 'About' },
  { href: '#contact', label: 'Contact' },
]

const PLATFORM_AREAS = [
  { n: '01', title: 'Institutional Administration', desc: 'Configure identity, academic years, departments, programs, classes, sections, policies, and custom staff roles.' },
  { n: '02', title: 'Academic Management', desc: 'Structure subjects, teacher assignments, schedules, timetables, grading scales, and promotion workflows.' },
  { n: '03', title: 'Teachers & Faculty', desc: 'Deliver classes, manage attendance, publish assignments and rubrics, and contact verified student guardians.' },
  { n: '04', title: 'Students', desc: 'Stay focused on classes, assignments, exams, study groups, live sessions, library loans, and academic notices.' },
  { n: '05', title: 'Parents & Guardians', desc: 'Follow linked children, view published progress, acknowledge circulars, and message assigned teachers or Accounts.' },
  { n: '06', title: 'Accounts & Finance', desc: 'Manage fee structures, invoices, installments, scholarships, payments, receipts, expenses, and accounting ledgers.' },
  { n: '07', title: 'Human Resources', desc: 'Maintain staff profiles, departments, attendance, leave workflows, salary structures, and payroll records.' },
  { n: '08', title: 'Admissions', desc: 'Track prospective student inquiries, campaigns, documents, and structured enrollment conversion.' },
  { n: '09', title: 'Library Management', desc: 'Catalog books and copies, process loans and returns, track overdue items, and keep student borrowing records.' },
  { n: '10', title: 'Communication & Collaboration', desc: 'Connect authorized people using relationship-based directories, official notices, scanned attachments, and groups.' },
]

const FEATURES = [
  { icon: UsersRound, category: 'Academics', title: 'Student Information System', desc: 'Profiles, student IDs, program/class/section placement, enrollment history, guardian linking, and transfer records.' },
  { icon: ClipboardList, category: 'Academics', title: 'Admissions & Enrollment', desc: 'Inquiry registers, admission workflows, applicant tracking, and structured conversion into active student records.' },
  { icon: ClipboardCheck, category: 'Academics', title: 'Attendance Management', desc: 'Daily and class attendance, bulk marking, correction workflows, absence visibility, and attendance reporting.' },
  { icon: CalendarDays, category: 'Academics', title: 'Timetable & Scheduling', desc: 'Academic calendars, class schedules, room/teacher allocation, and database-backed conflict prevention.' },
  { icon: FileText, category: 'Academics', title: 'Examinations & Results', desc: 'Exam setup, grading scales, marks entry, controlled publication, and marksheet exports. Unpublished results stay private.' },
  { icon: BookOpen, category: 'Academics', title: 'Assignments & Evaluation', desc: 'Assignment publishing, file attachments, deadlines, student submissions, rubric evaluation, and teacher feedback.' },
  { icon: Video, category: 'Collaboration', title: 'Live Classes & Meetings', desc: 'Built-in classroom scheduling, authorized joins, waiting room, chat, raise-hand, and attendance sync. WebRTC media requires LiveKit/Jitsi configuration.' },
  { icon: MessageSquare, category: 'Collaboration', title: 'Teacher & Parent Communication', desc: 'Relationship-scoped messaging so parents see only their child’s assigned teachers and teachers see only verified guardians.' },
  { icon: Layers, category: 'Collaboration', title: 'Student Learning Groups', desc: 'Institution-approved class and subject study groups with teacher/admin oversight and no unrestricted student private DMs.' },
  { icon: WalletCards, category: 'Operations', title: 'Fee Management & Accounting', desc: 'Fee structures, invoices, scholarships, payment recording, printable receipts, expenses, vouchers, and chart of accounts.' },
  { icon: Banknote, category: 'Operations', title: 'Human Resources & Payroll', desc: 'Employee records, department assignments, staff attendance, leave requests, loans/advances, payroll periods, and salary records.' },
  { icon: LibraryBig, category: 'Operations', title: 'Library Management', desc: 'Categories, book catalog, physical copy tracking, issue/return loans, overdue tracking, and student borrowing history.' },
  { icon: Bell, category: 'Governance', title: 'Notices & Official Circulars', desc: 'Full notice detail view, scanned JPEG/PNG/WebP/PDF attachments, version history, publishing permissions, and explicit acknowledgements.' },
  { icon: FileBarChart, category: 'Operations', title: 'Institutional Reports', desc: 'Operational summaries and authorized CSV/document exports across academics, attendance, finance, HR, and library.' },
  { icon: FolderLock, category: 'Governance', title: 'Private Document Management', desc: 'Signed URL upload/download for institutional files, scanned notices, and submissions—never exposed via public buckets.' },
  { icon: Bell, category: 'Collaboration', title: 'Notifications & Reminders', desc: 'In-app notification center for notices, messages, live classes, and academic events with read tracking and delivery logs.' },
  { icon: KeyRound, category: 'Governance', title: 'Role-Based Access Control', desc: 'Granular module permissions, data scopes, and custom institutional roles with server-side and database-level enforcement.' },
  { icon: Building2, category: 'Governance', title: 'Multi-Institution Management', desc: 'Tenant-isolated workspaces, platform-level Super Admin provisioning, subscription contracts, invoicing, and institutional monitoring.' },
]

const INSTITUTION_SOLUTIONS = [
  {
    code: '01',
    title: 'Schools',
    desc: 'Organize grades, sections, class teachers, subject teachers, daily attendance, parent communication, notices, fees, and library operations without hardcoding grade levels.',
    items: ['Grades & multi-section structure', 'Verified parent-teacher directory', 'Daily attendance & scanned circulars'],
  },
  {
    code: '02',
    title: 'Colleges',
    desc: 'Manage departments, multi-year programs, semesters, faculty assignments, internal assessments, examination results, fee ledgers, and staff payroll in one environment.',
    items: ['Programs, semesters & departments', 'Subject assignments & exam workflows', 'Accounts, HR & payroll coordination'],
  },
  {
    code: '03',
    title: 'Universities',
    desc: 'Coordinate multiple departments, flexible custom roles, cross-team publishing permissions, institutional oversight, and auditable administrative records.',
    items: ['Custom role & permission builder', 'Versioned official circulars', 'Scoped administrative access'],
  },
  {
    code: '04',
    title: 'Training Institutes & Academies',
    desc: 'Run structured cohorts, attendance tracking, assignments, live virtual classes, fee invoicing, and staff records with adaptable terminology.',
    items: ['Cohort & schedule management', 'Live classroom attendance sync', 'Multi-currency billing configuration'],
  },
]

const ROLE_SOLUTIONS = [
  { role: 'Principals', scope: 'Executive', desc: 'Visibility across academics, staff, notices, approvals, and institutional operations.' },
  { role: 'Administrators', scope: 'Governance', desc: 'Full configuration: academic structure, relationships, custom roles, permissions, and policies.' },
  { role: 'Teachers', scope: 'Academic', desc: 'Class rosters, attendance, assignments, exams, live classes, and verified guardian communication.' },
  { role: 'Students', scope: 'Learning', desc: 'Schedules, assignments, exams, approved study groups, live classes, and library loans.' },
  { role: 'Parents & Guardians', scope: 'Family', desc: 'Verified access to linked children, teacher directories, official notices, results, and fee records.' },
  { role: 'Accounts Departments', scope: 'Finance', desc: 'Fee structures, invoices, payments, receipts, expenses, accounting vouchers, and billing messages.' },
  { role: 'HR Departments', scope: 'Personnel', desc: 'Staff directory, department placements, attendance, leave management, and payroll administration.' },
  { role: 'Librarians', scope: 'Collection', desc: 'Catalog management, copy inventory, borrowing/returns, overdue monitoring, and library notices.' },
]

const ONBOARDING_STEPS = [
  { step: '01', title: 'Institution contacts ScopeOS', desc: 'Submit a demo or onboarding inquiry detailing your institution type, size, and structure.' },
  { step: '02', title: 'Workspace provisioned', desc: 'Our platform team verifies the institution and prepares an isolated tenant workspace.' },
  { step: '03', title: 'Primary admin invited', desc: 'ScopeOS provisions the initial institutional administrator account with secure access.' },
  { step: '04', title: 'Academic structure set', desc: 'Configure identity, years, departments, programs, classes, sections, subjects, and policies.' },
  { step: '05', title: 'Staff & roles invited', desc: 'Assign predefined templates or custom module permissions across every department.' },
  { step: '06', title: 'Relationships connected', desc: 'Enroll students, assign teachers to classes and subjects, and verify guardian links.' },
  { step: '07', title: 'Daily operations begin', desc: 'Academics, communication, notices, finance, HR, and library run in one unified system.' },
]

const SECURITY_CONTROLS = [
  { icon: Building2, title: 'Tenant isolation', desc: 'Every institutional table is scoped by institution identifier so one institution cannot read or modify another institution’s data.' },
  { icon: Database, title: 'Database-level security (RLS)', desc: 'PostgreSQL Row Level Security policies enforce access boundaries directly inside the database, independent of client code.' },
  { icon: KeyRound, title: 'Server-enforced RBAC', desc: 'Role and relationship checks run on server actions and API routes before mutations or sensitive queries execute.' },
  { icon: Lock, title: 'Secure authentication & MFA', desc: 'Powered by Supabase Auth with email recovery, session cookie hardening, optional TOTP MFA, and no public institutional signup.' },
  { icon: FolderLock, title: 'Private document storage', desc: 'Scanned notices, submissions, and institutional attachments use authenticated signed URLs with MIME and size validation.' },
  { icon: ShieldCheck, title: 'Audit logging', desc: 'Administrative actions, relationship changes, notice lifecycle transitions, and permission updates write to auditable logs.' },
  { icon: UserCheck, title: 'Verified data access controls', desc: 'Parents only access verified linked children; teachers only see assigned rosters; unpublished exam results remain hidden.' },
  { icon: Layers, title: 'Backup & recovery readiness', desc: 'Hosted PostgreSQL deployments support managed backups and point-in-time recovery according to your hosting plan.' },
]

const FAQ_ITEMS = [
  {
    q: 'How does an institution get started with ScopeOS?',
    a: 'Submit a demo request using the form on this page. After verifying your institution, the ScopeOS team creates your tenant workspace and provisions your initial administrator account.',
  },
  {
    q: 'Can anyone sign up as a school or college administrator online?',
    a: 'No. ScopeOS intentionally disables unrestricted public institutional administrator registration. Every institution is onboarded directly through the ScopeOS platform owner.',
  },
  {
    q: 'How are teacher, student, and parent accounts created?',
    a: 'Once activated, your institutional administrator invites staff, configures roles and permissions, enrolls students, assigns teachers, and verifies parent/guardian links inside Institutional Configuration.',
  },
  {
    q: 'Can ScopeOS adapt to both schools (Grades 1–10) and colleges (programs/semesters)?',
    a: 'Yes. Departments, programs, academic years, semesters/terms, classes, sections, subjects, and grading scales are all configurable per institution rather than hardcoded.',
  },
  {
    q: 'How does ScopeOS protect student and institutional data?',
    a: 'Access is enforced with PostgreSQL Row Level Security, tenant isolation, relationship-based queries (for example, parent-to-child verification), private signed-URL document storage, and audit logs. We do not claim unobtained third-party certifications.',
  },
  {
    q: 'How does pricing work?',
    a: 'Pricing is managed by the ScopeOS platform team and supports monthly, quarterly, annual, or custom institutional agreements. Public plans appear in the Pricing section when published; otherwise contact us for a tailored quote.',
  },
  {
    q: 'Are live classes completely built in?',
    a: 'Scheduling, participant authorization, waiting room state, chat, raise-hand controls, and attendance sync are built into ScopeOS. Real-time audio/video media requires configuring a WebRTC provider (such as LiveKit or Jitsi) on your deployment.',
  },
  {
    q: 'Can we migrate data from existing spreadsheets or systems?',
    a: 'Core modules support structured CSV import/export workflows and guided manual onboarding. Larger migrations are scoped directly with your institution during onboarding.',
  },
  {
    q: 'How do parents see their child’s teachers?',
    a: 'When a parent relationship is verified by the institution, the parent’s communication directory automatically lists the teachers assigned to that child’s enrolled class and subjects—never unrelated teachers or other parents.',
  },
  {
    q: 'Can multiple departments manage their own permissions safely?',
    a: 'Yes. Administrators can create custom roles (such as Examination Controller, HR Assistant, or Finance Officer) with module-level view/create/edit/delete/approve/publish/export permissions and data scopes.',
  },
]

const INSTITUTION_CATEGORIES = [
  'Schools',
  'Colleges',
  'Universities',
  'Academies',
  'Training Institutes',
  'Multi-Campus Networks',
]

export function PublicLandingPage({
  plans = [],
  authError = false,
  configMissing = false,
}: {
  plans?: PublicSubscriptionPlan[]
  authError?: boolean
  configMissing?: boolean
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [signInOpen, setSignInOpen] = useState(false)
  const [demoModal, setDemoModal] = useState<'demo' | 'contact' | 'sales' | null>(null)
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly')
  const [solutionTab, setSolutionTab] = useState<'institutions' | 'roles'>('institutions')
  const [openFaq, setOpenFaq] = useState<number | null>(0)

  return (
    <div className="min-h-screen scopeos-glass-bg text-[#17171A]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-[#17171A] focus:px-5 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>

      {/* Floating Frosted Glass Header (Artboard 00_Public_Website.svg) */}
      <div className="sticky top-0 z-30 px-3 sm:px-6 pt-3">
        <header className="glass-panel mx-auto flex h-[68px] max-w-[1332px] items-center justify-between gap-4 rounded-[26px] px-5 sm:px-7">
          <a href="#" className="shrink-0" aria-label="ScopeOS home">
            <ScopeOsLogo />
          </a>

          <nav aria-label="Primary navigation" className="hidden items-center gap-6 lg:flex">
            {NAV_LINKS.map(link => (
              <a
                key={link.href}
                href={link.href}
                className="text-[13.5px] font-medium text-[#5D5B62] transition-colors hover:text-[#17171A]"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="hidden items-center gap-2.5 lg:flex">
            <button
              type="button"
              onClick={() => setSignInOpen(true)}
              className="rounded-full border border-white/90 bg-white/75 px-4 py-2 text-[13px] font-semibold text-[#29292D] shadow-[0_4px_14px_rgba(23,23,26,0.05)] transition hover:bg-white"
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => setDemoModal('demo')}
              className="rounded-full bg-[#17171A] px-5 py-2 text-[13px] font-semibold text-white shadow-[0_6px_18px_rgba(23,23,26,0.16)] transition hover:bg-[#29292D]"
            >
              Request demo
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(v => !v)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/90 bg-white/75 text-[#17171A] lg:hidden"
          >
            {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </header>

        {mobileMenuOpen && (
          <nav
            aria-label="Mobile navigation"
            className="glass-readable mx-auto mt-2 max-w-[1332px] rounded-[22px] p-5 lg:hidden"
          >
            <div className="flex flex-col divide-y divide-[#DEDDE0]/60">
              {NAV_LINKS.map(link => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="py-3 text-[15px] font-medium text-[#29292D] hover:text-[#17171A]"
                >
                  {link.label}
                </a>
              ))}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false)
                  setSignInOpen(true)
                }}
                className="rounded-full border border-[#D9D7DC] bg-white px-4 py-2.5 text-[13.5px] font-semibold text-[#17171A]"
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false)
                  setDemoModal('demo')
                }}
                className="rounded-full bg-[#17171A] px-4 py-2.5 text-[13.5px] font-semibold text-white"
              >
                Request demo
              </button>
            </div>
          </nav>
        )}
      </div>

      <main id="main-content" className="relative z-10">
        {configMissing && (
          <div
            role="status"
            className="mx-auto mt-4 max-w-[1332px] px-5"
          >
            <div className="rounded-2xl border border-[#E8DAC0] bg-[#FAF6EE]/95 px-5 py-3 text-center text-[13.5px] font-medium text-[#7A5416]">
              Authentication services are temporarily unavailable while this deployment is being configured.
            </div>
          </div>
        )}
        {authError && !configMissing && (
          <div
            role="alert"
            className="mx-auto mt-4 max-w-[1332px] px-5"
          >
            <div className="rounded-2xl border border-[#E8CDCD] bg-[#FCF4F4]/95 px-5 py-3 text-center text-[13.5px] font-medium text-[#7D2C2C]">
              Your session could not be verified. Please sign in again to access your institutional workspace.
            </div>
          </div>
        )}

        {/* Hero Section (00_Public_Website.svg + 10_Mobile_Public_Website.svg) */}
        <section className="mx-auto max-w-[1332px] px-5 pt-12 pb-16 sm:px-8 lg:pt-16 lg:pb-22">
          <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-10">
            {/* Left Copy Column */}
            <div className="lg:col-span-5">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#77757D]">
                A more connected way to run education
              </p>
              <h1 className="mt-5 text-[42px] font-semibold leading-[1.04] tracking-[-0.035em] text-[#17171A] sm:text-[54px] lg:text-[60px]">
                One connected platform. Every part of education.
              </h1>
              <p className="mt-6 max-w-[440px] text-[16px] leading-[1.6] text-[#77757D]">
                One considered workspace for institutional operations, academics, finance, communication, and the relationships between them.
              </p>

              <div className="mt-9 flex flex-wrap items-center gap-3">
                <a
                  href="#product"
                  className="inline-flex items-center gap-2 rounded-full bg-[#17171A] px-6 py-3 text-[14px] font-semibold text-white shadow-[0_10px_26px_rgba(23,23,26,0.18)] transition hover:bg-[#29292D]"
                >
                  Explore ScopeOS <ArrowUpRight size={15} />
                </a>
                <button
                  type="button"
                  onClick={() => setDemoModal('demo')}
                  className="inline-flex items-center gap-2 rounded-full border border-white/95 bg-white/75 backdrop-blur-md px-6 py-3 text-[14px] font-semibold text-[#29292D] shadow-[0_6px_20px_rgba(23,23,26,0.06)] transition hover:bg-white"
                >
                  Request a demo
                </button>
              </div>

              <div className="mt-9 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-[#77757D]">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck size={14} className="text-[#29292D]" strokeWidth={1.75} />
                  Tenant-isolated architecture
                </span>
                <span className="hidden sm:inline text-[#D9D7DC]">/</span>
                <span>Role &amp; relationship-based access</span>
              </div>
            </div>

            {/* Right Layered Frosted Glass Workspace Preview (Artboard 00_Public_Website.svg) */}
            <div className="lg:col-span-7">
              <div className="glass-panel rounded-[30px] p-4 sm:p-5">
                {/* Inner Top Bar */}
                <div className="glass-panel-soft rounded-[18px] px-4 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#D6D4D9]" />
                    <span className="h-2.5 w-2.5 rounded-full bg-[#D6D4D9]" />
                    <span className="h-2.5 w-2.5 rounded-full bg-[#D6D4D9]" />
                    <span className="ml-2 text-[12.5px] font-semibold text-[#55545A]">
                      ScopeOS Workspace
                    </span>
                  </div>
                  <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#8B8990]">
                    Illustrative preview
                  </span>
                </div>

                {/* Inner Shell Grid */}
                <div className="mt-4 grid gap-4 md:grid-cols-12">
                  {/* Mini Glass Sidebar */}
                  <div className="hidden md:flex md:col-span-4 lg:col-span-3 glass-panel-soft rounded-[20px] p-3 flex-col gap-1 text-[12.5px]">
                    {[
                      { label: 'Overview', active: true },
                      { label: 'Institution setup' },
                      { label: 'Students & parents' },
                      { label: 'Teachers & staff' },
                      { label: 'Attendance & exams' },
                      { label: 'Messages' },
                      { label: 'Official notices' },
                      { label: 'Fees & accounting' },
                    ].map(item => (
                      <div
                        key={item.label}
                        className={`rounded-[10px] px-3 py-2 truncate ${
                          item.active
                            ? 'bg-white/95 font-semibold text-[#17171A] shadow-xs'
                            : 'text-[#5C5A61]'
                        }`}
                      >
                        {item.label}
                      </div>
                    ))}
                  </div>

                  {/* Mini Main Dashboard */}
                  <div className="md:col-span-8 lg:col-span-9 flex flex-col gap-3.5">
                    <p className="text-[17px] font-semibold tracking-[-0.02em] text-[#17171A] px-1">
                      Institution overview
                    </p>

                    <div className="grid grid-cols-3 gap-3">
                      {[
                        { label: 'Students', value: 'SIS', hint: 'Active records' },
                        { label: 'Faculty', value: 'RBAC', hint: 'Scoped rosters' },
                        { label: 'Attendance', value: 'Daily', hint: 'Live registers' },
                      ].map(kpi => (
                        <div key={kpi.label} className="glass-panel rounded-[16px] p-3.5">
                          <span className="block text-[10px] font-bold uppercase tracking-[0.09em] text-[#929098]">
                            {kpi.label}
                          </span>
                          <strong className="mt-2 block text-[20px] font-semibold tracking-[-0.02em] text-[#29292D]">
                            {kpi.value}
                          </strong>
                          <span className="block text-[11px] text-[#77757D] mt-0.5 truncate">
                            {kpi.hint}
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* Smooth Monochrome Activity Preview */}
                    <div className="glass-panel rounded-[18px] p-4">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[13px] font-semibold text-[#29292D]">
                          Institution activity
                        </span>
                        <span className="text-[11px] font-medium text-[#77757D]">
                          Connected modules
                        </span>
                      </div>
                      <svg viewBox="0 0 360 92" className="w-full h-[84px]" aria-hidden="true">
                        <defs>
                          <linearGradient id="glassHeroCurve" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#29292D" stopOpacity="0.14" />
                            <stop offset="100%" stopColor="#29292D" stopOpacity="0.0" />
                          </linearGradient>
                        </defs>
                        <line x1="10" y1="22" x2="350" y2="22" stroke="#DEDDE0" strokeDasharray="3 6" />
                        <line x1="10" y1="48" x2="350" y2="48" stroke="#DEDDE0" strokeDasharray="3 6" />
                        <line x1="10" y1="74" x2="350" y2="74" stroke="#DEDDE0" strokeDasharray="3 6" />
                        <path
                          d="M12 72 C52 58 76 64 108 44 S162 56 196 36 S250 46 286 24 S326 30 348 16 L348 84 L12 84 Z"
                          fill="url(#glassHeroCurve)"
                        />
                        <path
                          d="M12 72 C52 58 76 64 108 44 S162 56 196 36 S250 46 286 24 S326 30 348 16"
                          fill="none"
                          stroke="#29292D"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                        />
                      </svg>
                    </div>

                    {/* Needs Your Attention Preview */}
                    <div className="glass-panel rounded-[16px] p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <strong className="block text-[13px] font-semibold text-[#17171A]">
                          Needs your attention
                        </strong>
                        <p className="text-[12px] text-[#77757D] mt-0.5 truncate">
                          Approvals · Open invoices · Verified guardian links
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full bg-[#17171A] px-3 py-1 text-[11px] font-semibold text-white">
                        Live data
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Mobile Stacked Feature Cards (Artboard 10_Mobile_Public_Website.svg) */}
          <div className="mt-10 grid gap-3 sm:grid-cols-3 lg:hidden">
            {[
              { title: 'Built around real school workflows', desc: 'Admissions, academics, finance and communication in one workspace.' },
              { title: 'Role-based access', desc: 'Administrators · Teachers · Students · Guardians see what they need.' },
              { title: 'Request an institutional demo', desc: 'Explore how ScopeOS fits your institution’s structure.' },
            ].map(card => (
              <div key={card.title} className="glass-panel rounded-[20px] p-5">
                <h2 className="text-[15.5px] font-semibold text-[#17171A]">{card.title}</h2>
                <p className="mt-1.5 text-[13.5px] text-[#77757D] leading-relaxed">{card.desc}</p>
              </div>
            ))}
          </div>

          {/* Quiet Category Strip */}
          <div className="mt-14 border-t border-[#D9D7DC]/70 pt-6 flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
            <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#8B8990]">
              Built around how institutions actually work
            </span>
            <div className="flex flex-wrap items-center gap-x-7 gap-y-2 text-[13.5px] font-medium text-[#5D5B62]">
              {INSTITUTION_CATEGORIES.map(item => (
                <span key={item}>{item}</span>
              ))}
            </div>
          </div>
        </section>

        {/* Section 1: Platform Overview */}
        <section id="product" className="mx-auto max-w-[1332px] px-5 py-16 sm:px-8 lg:py-22">
          <div className="grid gap-10 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#77757D]">
                01 / Platform Overview
              </p>
              <h2 className="mt-3 text-[34px] font-semibold leading-[1.08] tracking-[-0.03em] text-[#17171A] sm:text-[42px]">
                Academics, operations and communication.
              </h2>
              <p className="mt-4 max-w-[42ch] text-[15.5px] leading-[1.65] text-[#77757D]">
                Connected records. Clear responsibilities. A calmer daily workflow across every department in your institution.
              </p>
            </div>
            <div className="lg:col-span-7">
              <div className="glass-readable rounded-[26px] p-5 sm:p-7 divide-y divide-[#DEDDE0]/70">
                {PLATFORM_AREAS.map(area => (
                  <div
                    key={area.n}
                    className="grid gap-2 py-4 sm:grid-cols-12 sm:items-baseline sm:gap-5 first:pt-1 last:pb-1"
                  >
                    <span className="font-mono text-[12px] text-[#8B8990] sm:col-span-1">
                      {area.n}
                    </span>
                    <h3 className="text-[15px] font-semibold text-[#17171A] sm:col-span-4">
                      {area.title}
                    </h3>
                    <p className="text-[14px] leading-relaxed text-[#5D5B62] sm:col-span-7">
                      {area.desc}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: Solutions */}
        <section id="solutions" className="mx-auto max-w-[1332px] px-5 py-16 sm:px-8 lg:py-22">
          <div className="flex flex-wrap items-end justify-between gap-6 mb-8">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#77757D]">
                02 / Solutions
              </p>
              <h2 className="mt-2 text-[32px] font-semibold leading-[1.1] tracking-[-0.03em] text-[#17171A] sm:text-[40px]">
                Purpose-built for every campus and role.
              </h2>
            </div>
            <div className="glass-panel-soft inline-flex rounded-full p-1">
              <button
                type="button"
                onClick={() => setSolutionTab('institutions')}
                className={`rounded-full px-5 py-2 text-[13.5px] font-semibold transition ${
                  solutionTab === 'institutions'
                    ? 'bg-white text-[#17171A] shadow-xs'
                    : 'text-[#5D5B62] hover:text-[#17171A]'
                }`}
              >
                By institution
              </button>
              <button
                type="button"
                onClick={() => setSolutionTab('roles')}
                className={`rounded-full px-5 py-2 text-[13.5px] font-semibold transition ${
                  solutionTab === 'roles'
                    ? 'bg-white text-[#17171A] shadow-xs'
                    : 'text-[#5D5B62] hover:text-[#17171A]'
                }`}
              >
                By role
              </button>
            </div>
          </div>

          {solutionTab === 'institutions' ? (
            <div className="grid gap-5 md:grid-cols-2">
              {INSTITUTION_SOLUTIONS.map(item => (
                <div key={item.title} className="glass-panel rounded-[24px] p-7">
                  <span className="font-mono text-[11.5px] text-[#8B8990]">{item.code}</span>
                  <h3 className="mt-2 text-[22px] font-semibold tracking-[-0.02em] text-[#17171A]">
                    {item.title}
                  </h3>
                  <p className="mt-2.5 text-[14.5px] leading-relaxed text-[#5D5B62]">{item.desc}</p>
                  <ul className="mt-5 space-y-2 text-[14px] text-[#29292D]">
                    {item.items.map(point => (
                      <li key={point} className="flex items-center gap-2.5">
                        <Check size={14} className="shrink-0 text-[#17171A]" />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          ) : (
            <div className="glass-readable rounded-[26px] p-5 sm:p-7 divide-y divide-[#DEDDE0]/70">
              {ROLE_SOLUTIONS.map(row => (
                <div key={row.role} className="grid gap-2 py-4 sm:grid-cols-12 sm:items-center sm:gap-5 first:pt-1 last:pb-1">
                  <span className="text-[11px] font-bold uppercase tracking-[0.09em] text-[#8B8990] sm:col-span-2">
                    {row.scope}
                  </span>
                  <h3 className="text-[15.5px] font-semibold text-[#17171A] sm:col-span-3">{row.role}</h3>
                  <p className="text-[14px] text-[#5D5B62] sm:col-span-7">{row.desc}</p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Section 3: Complete Module Index */}
        <section id="features" className="mx-auto max-w-[1332px] px-5 py-16 sm:px-8 lg:py-22">
          <div className="max-w-[660px] mb-10">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#77757D]">
              03 / Features &amp; Connected Modules
            </p>
            <h2 className="mt-2 text-[32px] font-semibold leading-[1.1] tracking-[-0.03em] text-[#17171A] sm:text-[40px]">
              Eighteen integrated capabilities, engineered as one system.
            </h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(feat => {
              const Icon = feat.icon
              return (
                <article
                  key={feat.title}
                  className="glass-panel rounded-[22px] p-6 transition hover:-translate-y-0.5 hover:bg-white/85"
                >
                  <div className="flex items-center justify-between">
                    <span className="w-10 h-10 rounded-xl bg-white/85 border border-white grid place-items-center text-[#17171A] shadow-xs">
                      <Icon size={18} strokeWidth={1.65} />
                    </span>
                    <span className="text-[10.5px] font-bold uppercase tracking-[0.09em] text-[#8B8990]">
                      {feat.category}
                    </span>
                  </div>
                  <h3 className="mt-4 text-[16px] font-semibold text-[#17171A]">{feat.title}</h3>
                  <p className="mt-2 text-[14px] leading-relaxed text-[#5D5B62]">{feat.desc}</p>
                </article>
              )
            })}
          </div>
        </section>

        {/* Section 4: Obsidian Security Band */}
        <section id="security" className="mx-auto max-w-[1332px] px-5 py-16 sm:px-8">
          <div className="glass-dark rounded-[30px] p-7 sm:p-12">
            <div className="grid gap-10 lg:grid-cols-12">
              <div className="lg:col-span-4">
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#B5B3BA]">
                  04 / Security &amp; Permissions
                </p>
                <h2 className="mt-3 text-[32px] font-semibold leading-[1.08] tracking-[-0.03em] text-white sm:text-[38px]">
                  Authorization enforced at the database layer.
                </h2>
                <p className="mt-4 text-[14.5px] leading-[1.65] text-[#C7C5CB]">
                  Every query, mutation, and document download is verified against tenant scope, institutional role, and verified relationship links.
                </p>
                <p className="mt-5 rounded-2xl border border-white/15 bg-white/5 p-4 text-[13px] leading-relaxed text-[#D2D0D5]">
                  Honest disclosure: We rely on open PostgreSQL RLS, server-side RBAC, MFA, signed storage, and audit logs. We do not claim unobtained third-party certifications.
                </p>
              </div>
              <div className="lg:col-span-8 grid gap-4 sm:grid-cols-2">
                {SECURITY_CONTROLS.map(ctrl => {
                  const Icon = ctrl.icon
                  return (
                    <div key={ctrl.title} className="rounded-2xl border border-white/12 bg-white/6 p-5">
                      <div className="flex items-center gap-2.5">
                        <Icon size={16} strokeWidth={1.7} className="text-white" />
                        <h3 className="text-[15px] font-semibold text-white">{ctrl.title}</h3>
                      </div>
                      <p className="mt-2 text-[13.5px] leading-relaxed text-[#C7C5CB]">{ctrl.desc}</p>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Section 5: Onboarding */}
        <section className="mx-auto max-w-[1332px] px-5 py-16 sm:px-8">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#77757D]">
            05 / Onboarding Process
          </p>
          <h2 className="mt-2 text-[30px] font-semibold tracking-[-0.03em] text-[#17171A] sm:text-[38px]">
            Guided activation from inquiry to daily operation.
          </h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {ONBOARDING_STEPS.map(item => (
              <div key={item.step} className="glass-panel-soft rounded-[20px] p-5">
                <span className="font-mono text-[12px] font-semibold text-[#77757D]">{item.step}</span>
                <h3 className="mt-2 text-[15px] font-semibold text-[#17171A]">{item.title}</h3>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#5D5B62]">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Section 6: Pricing */}
        <section id="pricing" className="mx-auto max-w-[1332px] px-5 py-16 sm:px-8">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#77757D]">
                06 / Pricing
              </p>
              <h2 className="mt-2 text-[32px] font-semibold tracking-[-0.03em] text-[#17171A] sm:text-[40px]">
                Structured institutional agreements.
              </h2>
              <p className="mt-2 max-w-[58ch] text-[15px] text-[#77757D]">
                Every plan includes isolated tenant storage, database-level security, and guided institutional onboarding.
              </p>
            </div>
            {plans.length > 0 && (
              <div className="glass-panel-soft inline-flex rounded-full p-1">
                <button
                  type="button"
                  onClick={() => setBillingCycle('monthly')}
                  className={`rounded-full px-4 py-1.5 text-[13px] font-semibold ${
                    billingCycle === 'monthly' ? 'bg-white text-[#17171A] shadow-xs' : 'text-[#5D5B62]'
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setBillingCycle('annual')}
                  className={`rounded-full px-4 py-1.5 text-[13px] font-semibold ${
                    billingCycle === 'annual' ? 'bg-white text-[#17171A] shadow-xs' : 'text-[#5D5B62]'
                  }`}
                >
                  Annual
                </button>
              </div>
            )}
          </div>

          {plans.length > 0 ? (
            <div className="mt-9 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {plans.map(plan => {
                const amountMinor = billingCycle === 'annual' ? plan.annual_price_minor : plan.monthly_price_minor
                return (
                  <div key={plan.id} className="glass-panel flex flex-col rounded-[24px] p-7">
                    <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#77757D]">{plan.code}</p>
                    <h3 className="mt-2 text-[24px] font-semibold text-[#17171A]">{plan.name}</h3>
                    {plan.description && <p className="mt-1.5 text-[14px] text-[#5D5B62]">{plan.description}</p>}
                    <div className="mt-6 border-t border-b border-[#DEDDE0]/70 py-5">
                      <span className="text-[32px] font-semibold tracking-[-0.03em] text-[#17171A] tabular-nums">
                        {formatCurrencyMinor(amountMinor, plan.currency_code)}
                      </span>
                      <span className="ml-1.5 text-[13.5px] text-[#77757D]">
                        / {billingCycle === 'annual' ? 'year' : 'month'}
                      </span>
                    </div>
                    <ul className="mt-5 flex-1 space-y-2.5 text-[14px] text-[#29292D]">
                      <li>Up to {plan.max_students.toLocaleString()} students</li>
                      <li>Up to {plan.max_staff.toLocaleString()} staff accounts</li>
                      <li>{plan.storage_limit_gb} GB private storage</li>
                      {plan.features.slice(0, 5).map(f => (
                        <li key={f} className="flex items-start gap-2">
                          <Check size={14} className="mt-1 shrink-0 text-[#17171A]" />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                    <button
                      type="button"
                      onClick={() => setDemoModal('sales')}
                      className="mt-7 inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#17171A] px-5 py-3 text-[13.5px] font-semibold text-white hover:bg-[#29292D] transition"
                    >
                      Inquire about {plan.name} <ArrowUpRight size={14} />
                    </button>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="glass-readable mt-9 grid gap-6 rounded-[26px] p-8 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-8">
                <h3 className="text-[24px] font-semibold tracking-[-0.02em] text-[#17171A]">
                  Custom institutional pricing based on student capacity &amp; modules.
                </h3>
                <p className="mt-2 text-[15px] leading-relaxed text-[#5D5B62]">
                  Contact our team to receive a tailored monthly, quarterly, or annual agreement suited to your school, college, university, or training institute.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 lg:col-span-4 lg:justify-end">
                <button
                  type="button"
                  onClick={() => setDemoModal('sales')}
                  className="rounded-full bg-[#17171A] px-6 py-3 text-[13.5px] font-semibold text-white hover:bg-[#29292D]"
                >
                  Request pricing quote
                </button>
                <Link
                  href="/legal/refund"
                  className="text-[13.5px] font-medium text-[#5D5B62] hover:text-[#17171A] hover:underline"
                >
                  Billing &amp; refund policy
                </Link>
              </div>
            </div>
          )}
        </section>

        {/* Section 7: About */}
        <section id="about" className="mx-auto max-w-[1332px] px-5 py-16 sm:px-8">
          <div className="glass-panel rounded-[26px] p-8 sm:p-11 grid gap-8 lg:grid-cols-12 lg:items-start">
            <div className="lg:col-span-5">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#77757D]">
                07 / About ScopeOS
              </p>
              <h2 className="mt-2 text-[28px] font-semibold leading-[1.15] tracking-[-0.025em] text-[#17171A] sm:text-[34px]">
                Independent education infrastructure built for clarity and accountability.
              </h2>
            </div>
            <div className="space-y-4 text-[15.5px] leading-[1.7] text-[#5D5B62] lg:col-span-7">
              <p>
                ScopeOS is an independent multi-tenant education management platform serving schools, colleges, universities, and training academies. Every participating institution operates inside its own isolated workspace with configurable academic structures, roles, policies, and branding.
              </p>
              <p>
                We built ScopeOS around a simple operational principle: institutional membership alone should never grant unrestricted access to everyone’s data. Relationships—who teaches whom, who is a verified guardian, who manages finance, and who may publish official notices—drive visibility and authorization across the entire system.
              </p>
            </div>
          </div>
        </section>

        {/* Section 8: FAQ */}
        <section className="mx-auto max-w-[940px] px-5 py-16 sm:px-8">
          <div className="text-center">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#77757D]">
              08 / FAQ
            </p>
            <h2 className="mt-2 text-[32px] font-semibold tracking-[-0.03em] text-[#17171A]">
              Frequently asked questions
            </h2>
          </div>

          <div className="glass-readable mt-9 divide-y divide-[#DEDDE0]/70 rounded-[24px] overflow-hidden">
            {FAQ_ITEMS.map((item, idx) => {
              const expanded = openFaq === idx
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    aria-expanded={expanded}
                    onClick={() => setOpenFaq(expanded ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left"
                  >
                    <span className="text-[15.5px] font-semibold text-[#17171A]">{item.q}</span>
                    <ChevronDown
                      size={18}
                      className={`shrink-0 text-[#77757D] transition-transform duration-200 ${
                        expanded ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {expanded && (
                    <div className="px-6 pb-5 text-[14.5px] leading-[1.65] text-[#5D5B62]">
                      {item.a}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </section>

        {/* Section 9: Final CTA */}
        <section id="contact" className="mx-auto max-w-[1332px] px-5 pb-16 sm:px-8">
          <div className="glass-dark rounded-[30px] px-8 py-16 text-center text-white sm:px-16">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#B5B3BA]">
              Get started
            </p>
            <h2 className="mt-3 text-[34px] font-semibold leading-[1.08] tracking-[-0.03em] sm:text-[46px]">
              Bring your entire institution together.
            </h2>
            <p className="mx-auto mt-4 max-w-[540px] text-[15.5px] leading-relaxed text-[#C7C5CB]">
              Schedule a guided walkthrough or discuss your institution’s academic structure, onboarding plan, and custom pricing with the ScopeOS team.
            </p>
            <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setDemoModal('demo')}
                className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-[14px] font-semibold text-[#17171A] transition hover:bg-[#EEEDEF]"
              >
                Request a demo <ArrowRight size={15} />
              </button>
              <button
                type="button"
                onClick={() => setDemoModal('contact')}
                className="rounded-full border border-white/25 px-6 py-3 text-[14px] font-semibold text-white transition hover:bg-white/10"
              >
                Contact ScopeOS
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="relative z-10 border-t border-[#D9D7DC]/70 bg-white/45 backdrop-blur-md">
        <div className="mx-auto max-w-[1332px] px-5 py-14 sm:px-8">
          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-5">
            <div className="lg:col-span-2">
              <ScopeOsLogo />
              <p className="mt-4 max-w-[360px] text-[14px] leading-relaxed text-[#5D5B62]">
                Institutional management, thoughtfully connected. ScopeOS (https://scopeos.com.np) serves schools, colleges, universities, and training academies.
              </p>
              <p className="mt-4 text-[13.5px] text-[#5D5B62]">
                Contact:{' '}
                <a href="mailto:hello@scopeos.com.np" className="font-semibold text-[#17171A] hover:underline">
                  hello@scopeos.com.np
                </a>
                <br />
                Privacy:{' '}
                <a href="mailto:privacy@scopeos.com.np" className="font-semibold text-[#17171A] hover:underline">
                  privacy@scopeos.com.np
                </a>
              </p>
            </div>

            <div>
              <h3 className="text-[11px] font-bold tracking-[0.12em] text-[#77757D] uppercase">
                Platform
              </h3>
              <ul className="mt-3.5 space-y-2.5 text-[14px] text-[#5D5B62]">
                <li><a href="#product" className="hover:text-[#17171A]">Platform</a></li>
                <li><a href="#solutions" className="hover:text-[#17171A]">Solutions</a></li>
                <li><a href="#features" className="hover:text-[#17171A]">Features</a></li>
                <li><a href="#security" className="hover:text-[#17171A]">Security</a></li>
                <li><a href="#pricing" className="hover:text-[#17171A]">Pricing</a></li>
              </ul>
            </div>

            <div>
              <h3 className="text-[11px] font-bold tracking-[0.12em] text-[#77757D] uppercase">
                Company
              </h3>
              <ul className="mt-3.5 space-y-2.5 text-[14px] text-[#5D5B62]">
                <li><a href="#about" className="hover:text-[#17171A]">About ScopeOS</a></li>
                <li>
                  <button type="button" onClick={() => setDemoModal('contact')} className="hover:text-[#17171A]">
                    Contact
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => setDemoModal('demo')} className="hover:text-[#17171A]">
                    Request a demo
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => setSignInOpen(true)} className="hover:text-[#17171A]">
                    Sign in
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-[11px] font-bold tracking-[0.12em] text-[#77757D] uppercase">
                Legal &amp; Trust
              </h3>
              <ul className="mt-3.5 space-y-2.5 text-[14px] text-[#5D5B62]">
                <li><Link href="/legal/privacy" className="hover:text-[#17171A]">Privacy Policy</Link></li>
                <li><Link href="/legal/terms" className="hover:text-[#17171A]">Terms &amp; Conditions</Link></li>
                <li><Link href="/legal/cookies" className="hover:text-[#17171A]">Cookie Policy</Link></li>
                <li><Link href="/legal/refund" className="hover:text-[#17171A]">Refund Policy</Link></li>
                <li><Link href="/data-request" className="hover:text-[#17171A]">Data Deletion Request</Link></li>
                <li><Link href="/legal/accessibility" className="hover:text-[#17171A]">Accessibility Statement</Link></li>
                <li><Link href="/unsubscribe" className="hover:text-[#17171A]">Email Unsubscribe</Link></li>
              </ul>
            </div>
          </div>

          <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-[#D9D7DC]/70 pt-6 text-[13px] text-[#77757D]">
            <p>© {new Date().getFullYear()} ScopeOS. All rights reserved.</p>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new Event('scopeos:open-cookie-settings'))}
              className="font-medium text-[#17171A] hover:underline"
            >
              Manage cookie preferences
            </button>
          </div>
        </div>
      </footer>

      {signInOpen && <SignInModal onClose={() => setSignInOpen(false)} />}
      {demoModal && <DemoRequestModal initialType={demoModal} onClose={() => setDemoModal(null)} />}
    </div>
  )
}
