'use client'

import { useState } from 'react'
import Link from 'next/link'
import {
  ArrowRight,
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
  GraduationCap,
  KeyRound,
  Layers,
  LibraryBig,
  Lock,
  Menu,
  MessageSquare,
  ShieldCheck,
  UserCheck,
  Users,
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
  { href: '#product', label: 'Product' },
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
  { icon: UsersRound, title: 'Student Information System', desc: 'Profiles, student IDs, program/class/section placement, enrollment history, guardian linking, and transfer records.' },
  { icon: ClipboardList, title: 'Admissions & Enrollment', desc: 'Inquiry registers, admission workflows, applicant tracking, and structured conversion into active student records.' },
  { icon: ClipboardCheck, title: 'Attendance Management', desc: 'Daily and class attendance, bulk marking, correction workflows, absence visibility, and attendance reporting.' },
  { icon: CalendarDays, title: 'Timetable & Scheduling', desc: 'Academic calendars, class schedules, room/teacher allocation, and database-backed conflict prevention.' },
  { icon: FileText, title: 'Examinations & Results', desc: 'Exam setup, grading scales, marks entry, controlled publication, and marksheet exports. Unpublished results stay private.' },
  { icon: BookOpen, title: 'Assignments & Evaluation', desc: 'Assignment publishing, file attachments, deadlines, student submissions, rubric evaluation, and teacher feedback.' },
  { icon: Video, title: 'Live Classes & Meetings', desc: 'Built-in classroom scheduling, authorized joins, waiting room, chat, raise-hand, and attendance sync. WebRTC media requires LiveKit/Jitsi configuration.' },
  { icon: MessageSquare, title: 'Teacher & Parent Communication', desc: 'Relationship-scoped messaging so parents see only their child’s assigned teachers and teachers see only verified guardians.' },
  { icon: Layers, title: 'Student Learning Groups', desc: 'Institution-approved class and subject study groups with teacher/admin oversight and no unrestricted student private DMs.' },
  { icon: WalletCards, title: 'Fee Management & Accounting', desc: 'Fee structures, invoices, scholarships, payment recording, printable receipts, expenses, vouchers, and chart of accounts.' },
  { icon: Banknote, title: 'Human Resources & Payroll', desc: 'Employee records, department assignments, staff attendance, leave requests, loans/advances, payroll periods, and salary records.' },
  { icon: LibraryBig, title: 'Library Management', desc: 'Categories, book catalog, physical copy tracking, issue/return loans, overdue tracking, and student borrowing history.' },
  { icon: Bell, title: 'Notices & Official Circulars', desc: 'Full notice detail view, scanned JPEG/PNG/WebP/PDF attachments, version history, publishing permissions, and explicit acknowledgements.' },
  { icon: FileBarChart, title: 'Institutional Reports', desc: 'Operational summaries and authorized CSV/document exports across academics, attendance, finance, HR, and library.' },
  { icon: FolderLock, title: 'Private Document Management', desc: 'Signed URL upload/download for institutional files, scanned notices, and submissions—never exposed via public buckets.' },
  { icon: Bell, title: 'Notifications & Reminders', desc: 'In-app notification center for notices, messages, live classes, and academic events with read tracking and delivery logs.' },
  { icon: KeyRound, title: 'Role-Based Access Control', desc: 'Granular module permissions, data scopes, and custom institutional roles with server-side and database-level enforcement.' },
  { icon: Building2, title: 'Multi-Institution Management', desc: 'Tenant-isolated workspaces, platform-level Super Admin provisioning, subscription contracts, invoicing, and institutional monitoring.' },
]

const INSTITUTION_SOLUTIONS = [
  {
    title: 'Schools',
    desc: 'Organize grades, sections, class teachers, subject teachers, daily attendance, parent communication, notices, fees, and library operations without hardcoding grade levels.',
    items: ['Grades & multi-section structure', 'Verified parent-teacher directory', 'Daily attendance & scanned circulars'],
  },
  {
    title: 'Colleges',
    desc: 'Manage departments, multi-year programs, semesters, faculty assignments, internal assessments, examination results, fee ledgers, and staff payroll in one environment.',
    items: ['Programs, semesters & departments', 'Subject assignments & exam workflows', 'Accounts, HR & payroll coordination'],
  },
  {
    title: 'Universities',
    desc: 'Coordinate multiple departments, flexible custom roles, cross-team publishing permissions, institutional oversight, and auditable administrative records.',
    items: ['Custom role & permission builder', 'Versioned official circulars', 'Scoped administrative access'],
  },
  {
    title: 'Training Institutes & Academies',
    desc: 'Run structured cohorts, attendance tracking, assignments, live virtual classes, fee invoicing, and staff records with adaptable terminology.',
    items: ['Cohort & schedule management', 'Live classroom attendance sync', 'Multi-currency billing configuration'],
  },
]

const ROLE_SOLUTIONS = [
  { role: 'Principals', desc: 'Executive visibility across academics, staff, notices, approvals, and institutional operations.' },
  { role: 'Administrators', desc: 'Full institutional configuration: academic structure, relationships, custom roles, permissions, and policies.' },
  { role: 'Teachers', desc: 'Class rosters, attendance, assignments, exams, live classes, and verified guardian communication.' },
  { role: 'Students', desc: 'Learning-focused workspace for schedules, assignments, exams, study groups, live classes, and library loans.' },
  { role: 'Parents & Guardians', desc: 'Verified access to linked children, teacher directories, official notices, results, and fee records.' },
  { role: 'Accounts Departments', desc: 'Fee structures, invoices, payments, receipts, expenses, accounting vouchers, and parent billing messages.' },
  { role: 'HR Departments', desc: 'Staff directory, department placements, attendance, leave management, and payroll administration.' },
  { role: 'Librarians', desc: 'Catalog management, copy inventory, borrowing/returns, overdue monitoring, and library notices.' },
]

const ONBOARDING_STEPS = [
  { step: 1, title: 'Institution contacts ScopeOS', desc: 'Submit a demo or onboarding inquiry detailing your institution type, size, and requirements.' },
  { step: 2, title: 'ScopeOS creates & activates the institution', desc: 'Our platform team verifies the institution and prepares an isolated tenant workspace.' },
  { step: 3, title: 'Initial administrator is provisioned', desc: 'ScopeOS Super Admin creates the primary institutional administrator account and sends a secure invitation.' },
  { step: 4, title: 'Administrator configures structure', desc: 'Set institutional identity, academic years, departments, programs, classes, sections, subjects, and policies.' },
  { step: 5, title: 'Staff accounts & custom roles are created', desc: 'Invite faculty and department staff with predefined templates or granular custom module permissions.' },
  { step: 6, title: 'Teachers, students & parents are connected', desc: 'Enroll students, assign teachers to classes and subjects, and verify parent/guardian relationships.' },
  { step: 7, title: 'Institution begins operating on ScopeOS', desc: 'Daily academics, communication, notices, finance, HR, and library workflows run inside one connected system.' },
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
    a: 'Access is enforced with PostgreSQL Row Level Security, tenant isolation, relationship-based queries (for example, parent-to-child verification), private signed-URL document storage, and audit logs. We do not claim third-party certifications we have not obtained.',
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
  const [openFaq, setOpenFaq] = useState<number | null>(0)

  return (
    <div className="min-h-screen bg-[#f6f7fa] text-[#161b26]">
      {/* Accessible Skip Link */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[#101f38] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>

      {/* Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-[#e6ebf2] bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-[68px] max-w-[1220px] items-center justify-between gap-4 px-5">
          <a href="#" className="shrink-0" aria-label="ScopeOS home">
            <ScopeOsLogo />
          </a>

          <nav aria-label="Primary navigation" className="hidden items-center gap-6 lg:flex">
            {NAV_LINKS.map(link => (
              <a
                key={link.href}
                href={link.href}
                className="text-[13.5px] font-medium text-[#4c566a] transition hover:text-[#101f38]"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="hidden items-center gap-2.5 lg:flex">
            <button
              type="button"
              onClick={() => setSignInOpen(true)}
              className="rounded-xl border border-[#cfd7e6] bg-white px-4 py-2 text-[13.5px] font-semibold text-[#101f38] transition hover:bg-[#f0f3f8]"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setDemoModal('demo')}
              className="rounded-xl bg-[#101f38] px-4 py-2 text-[13.5px] font-semibold text-white transition hover:bg-[#1b365d]"
            >
              Request a Demo
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(v => !v)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#dfe5ef] text-[#101f38] lg:hidden"
          >
            {mobileMenuOpen ? <X size={19} /> : <Menu size={19} />}
          </button>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <nav
            aria-label="Mobile navigation"
            className="border-t border-[#e6ebf2] bg-white px-5 py-4 lg:hidden"
          >
            <div className="flex flex-col gap-1">
              {NAV_LINKS.map(link => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg px-3 py-2 text-[14px] font-medium text-[#2d3748] hover:bg-[#f0f3f8]"
                >
                  {link.label}
                </a>
              ))}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-[#e6ebf2] pt-4">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false)
                  setSignInOpen(true)
                }}
                className="rounded-xl border border-[#cfd7e6] bg-white px-3 py-2.5 text-[13.5px] font-semibold text-[#101f38]"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false)
                  setDemoModal('demo')
                }}
                className="rounded-xl bg-[#101f38] px-3 py-2.5 text-[13.5px] font-semibold text-white"
              >
                Request a Demo
              </button>
            </div>
          </nav>
        )}
      </header>

      <main id="main-content">
        {configMissing && (
          <div
            role="status"
            className="border-b border-[#f7e3b5] bg-[#fef7e6] px-5 py-2.5 text-center text-[13px] font-medium text-[#92400e]"
          >
            Authentication services are temporarily unavailable while this deployment is being configured.
          </div>
        )}
        {authError && !configMissing && (
          <div
            role="alert"
            className="border-b border-[#f7c8c0] bg-[#fff1ee] px-5 py-2.5 text-center text-[13px] font-medium text-[#b91c1c]"
          >
            Your session could not be verified. Please sign in again to access your institutional workspace.
          </div>
        )}

        {/* Hero Section */}
        <section className="border-b border-[#e6ebf2] bg-white">
          <div className="mx-auto grid max-w-[1220px] items-center gap-12 px-5 py-16 lg:grid-cols-12 lg:py-22">
            <div className="lg:col-span-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#d6e5ff] bg-[#edf4ff] px-3.5 py-1 text-[12px] font-semibold text-[#1b365d]">
                <GraduationCap size={14} /> Multi-tenant education management platform
              </div>
              <h1 className="mt-5 text-[36px] font-bold leading-[1.12] tracking-[-0.03em] text-[#101f38] sm:text-[46px] lg:text-[50px]">
                One connected platform. Every part of education.
              </h1>
              <p className="mt-5 max-w-[540px] text-[16.5px] leading-[1.65] text-[#4c566a]">
                ScopeOS brings academic management, institutional operations, communication, finance
                and everyday learning into one connected environment.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <a
                  href="#product"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#101f38] px-5 py-3 text-[14.5px] font-semibold text-white transition hover:bg-[#1b365d]"
                >
                  Explore ScopeOS <ArrowRight size={16} />
                </a>
                <button
                  type="button"
                  onClick={() => setDemoModal('demo')}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#cfd7e6] bg-white px-5 py-3 text-[14.5px] font-semibold text-[#101f38] transition hover:bg-[#f0f3f8]"
                >
                  Request a Demo
                </button>
              </div>
              <p className="mt-6 text-[12.5px] text-[#5f6b7e]">
                Designed for schools, colleges, universities, and academies. Role-scoped workspaces
                with PostgreSQL row-level isolation.
              </p>
            </div>

            {/* Honest Product Interface Preview (NO fake metrics!) */}
            <div className="lg:col-span-6">
              <div
                className="overflow-hidden rounded-2xl border border-[#cfd7e6] bg-[#f6f7fa] shadow-[0_24px_56px_rgba(16,31,56,0.12)]"
                role="img"
                aria-label="Illustrative layout preview of the ScopeOS institutional workspace showing role navigation, relationship directory, notices, and academic modules"
              >
                <div className="flex items-center justify-between border-b border-[#dfe5ef] bg-[#101f38] px-4 py-2.5 text-white">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-white/30" />
                    <span className="h-2.5 w-2.5 rounded-full bg-white/30" />
                    <span className="h-2.5 w-2.5 rounded-full bg-white/30" />
                    <span className="ml-2 text-[11.5px] font-semibold tracking-wide text-white/90">
                      ScopeOS Workspace
                    </span>
                  </div>
                  <span className="rounded-md bg-white/10 px-2 py-0.5 text-[10.5px] font-medium text-[#c5d9f5]">
                    Interface Preview
                  </span>
                </div>

                <div className="grid sm:grid-cols-12">
                  {/* Mock Sidebar */}
                  <div className="border-b border-[#dfe5ef] bg-white p-3 sm:col-span-4 sm:border-b-0 sm:border-r">
                    <p className="px-2 pb-1.5 text-[10px] font-bold tracking-[0.09em] text-[#687385] uppercase">
                      Workspace
                    </p>
                    <div className="space-y-1 text-[12px]">
                      {[
                        { label: 'Overview', active: true },
                        { label: 'Institution Setup', active: false },
                        { label: 'Students & Parents', active: false },
                        { label: 'Teachers & Staff', active: false },
                        { label: 'Attendance & Exams', active: false },
                        { label: 'Live Classes', active: false },
                        { label: 'Messages Directory', active: false },
                        { label: 'Official Notices', active: false },
                        { label: 'Fees & Accounting', active: false },
                      ].map(item => (
                        <div
                          key={item.label}
                          className={`rounded-lg px-2.5 py-1.5 font-medium ${
                            item.active
                              ? 'bg-[#ecf2fa] text-[#101f38] font-semibold'
                              : 'text-[#5f6b7e]'
                          }`}
                        >
                          {item.label}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Mock Main Canvas */}
                  <div className="space-y-3 p-4 sm:col-span-8">
                    <div className="rounded-xl border border-[#e6ebf2] bg-white p-3.5">
                      <p className="text-[10px] font-bold tracking-[0.08em] text-[#355d91] uppercase">
                        Relationship-Connected Modules
                      </p>
                      <p className="mt-1 text-[13.5px] font-bold text-[#101f38]">
                        One assignment updates every workspace
                      </p>
                      <div className="mt-3 grid grid-cols-2 gap-2 text-[11.5px]">
                        {[
                          { label: 'Academic Roster', status: 'Synced' },
                          { label: 'Parent Directory', status: 'Verified only' },
                          { label: 'Notice Audience', status: 'Role-filtered' },
                          { label: 'Access Control', status: 'RLS enforced' },
                        ].map(cell => (
                          <div
                            key={cell.label}
                            className="rounded-lg border border-[#e6ebf2] bg-[#f8f9fc] p-2"
                          >
                            <p className="font-semibold text-[#101f38]">{cell.label}</p>
                            <p className="mt-0.5 text-[10.5px] text-[#047857] font-medium">
                              {cell.status}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="rounded-xl border border-[#e6ebf2] bg-white p-3.5">
                      <div className="flex items-center justify-between">
                        <p className="text-[12px] font-bold text-[#101f38]">Official Notice Center</p>
                        <span className="rounded-full bg-[#edf4ff] px-2 py-0.5 text-[10px] font-semibold text-[#1d4ed8]">
                          PDF &amp; Image Ready
                        </span>
                      </div>
                      <p className="mt-1 text-[11.5px] text-[#5f6b7e]">
                        Full notice view · Scanned circular attachments · Version history · Explicit
                        acknowledgements
                      </p>
                    </div>

                    <div className="rounded-xl border border-[#e6ebf2] bg-white p-3.5">
                      <p className="text-[12px] font-bold text-[#101f38]">Multi-Role Architecture</p>
                      <div className="mt-2 flex flex-wrap gap-1.5 text-[10.5px] font-semibold text-[#254879]">
                        {['Principal', 'Admin', 'Teacher', 'Student', 'Parent', 'Accounts', 'HR', 'Library'].map(r => (
                          <span
                            key={r}
                            className="rounded-md border border-[#d6e5ff] bg-[#f4f7fc] px-2 py-0.5"
                          >
                            {r}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              <p className="mt-2.5 text-center text-[11.5px] text-[#687385]">
                Illustrative interface structure — no fabricated customer metrics or institutional data shown.
              </p>
            </div>
          </div>
        </section>

        {/* Platform Overview */}
        <section id="product" className="mx-auto max-w-[1220px] px-5 py-18">
          <div className="max-w-[700px]">
            <p className="text-[11.5px] font-bold tracking-[0.1em] text-[#355d91] uppercase">
              Platform Overview
            </p>
            <h2 className="mt-2 text-[30px] font-bold tracking-[-0.025em] text-[#101f38] sm:text-[36px]">
              Ten connected departments working from shared records
            </h2>
            <p className="mt-3 text-[15.5px] leading-relaxed text-[#4c566a]">
              When an administrator updates a student enrollment, teacher assignment, or verified
              guardian link, the change flows directly into rosters, communication directories,
              notices, attendance, and authorized reports—without duplicating records across tools.
            </p>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {PLATFORM_AREAS.map(area => (
              <div
                key={area.n}
                className="rounded-2xl border border-[#e6ebf2] bg-white p-5 transition hover:border-[#cfd7e6] hover:shadow-sm"
              >
                <span className="font-mono text-[11.5px] font-semibold text-[#355d91]">
                  {area.n}
                </span>
                <h3 className="mt-2 text-[14.5px] font-bold leading-snug text-[#101f38]">
                  {area.title}
                </h3>
                <p className="mt-2 text-[12.5px] leading-relaxed text-[#5f6b7e]">{area.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Features Grid (18 Verified Features) */}
        <section id="features" className="border-y border-[#e6ebf2] bg-white py-18">
          <div className="mx-auto max-w-[1220px] px-5">
            <div className="max-w-[700px]">
              <p className="text-[11.5px] font-bold tracking-[0.1em] text-[#355d91] uppercase">
                Capabilities
              </p>
              <h2 className="mt-2 text-[30px] font-bold tracking-[-0.025em] text-[#101f38] sm:text-[36px]">
                Built for everyday institutional operations
              </h2>
              <p className="mt-3 text-[15.5px] leading-relaxed text-[#4c566a]">
                Every module below corresponds to implemented ScopeOS functionality. External
                infrastructure requirements (such as WebRTC video providers for Live Classes) are
                clearly stated.
              </p>
            </div>

            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map(feature => {
                const Icon = feature.icon
                return (
                  <div
                    key={feature.title}
                    className="rounded-2xl border border-[#e6ebf2] bg-[#f8f9fc] p-5 transition hover:bg-white hover:shadow-sm"
                  >
                    <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#ecf2fa] text-[#1b365d]">
                      <Icon size={19} />
                    </div>
                    <h3 className="mt-3.5 text-[15px] font-bold text-[#101f38]">{feature.title}</h3>
                    <p className="mt-1.5 text-[13px] leading-relaxed text-[#5f6b7e]">
                      {feature.desc}
                    </p>
                  </div>
                )
              })}
            </div>
          </div>
        </section>

        {/* Solutions by Institution & Role */}
        <section id="solutions" className="mx-auto max-w-[1220px] px-5 py-18">
          <div className="max-w-[700px]">
            <p className="text-[11.5px] font-bold tracking-[0.1em] text-[#355d91] uppercase">
              Solutions
            </p>
            <h2 className="mt-2 text-[30px] font-bold tracking-[-0.025em] text-[#101f38] sm:text-[36px]">
              Configurable for every educational structure
            </h2>
            <p className="mt-3 text-[15.5px] leading-relaxed text-[#4c566a]">
              ScopeOS is institution-independent. Schools, colleges, universities, and academies each
              define their own academic hierarchy, departments, grading scales, and policies.
            </p>
          </div>

          <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {INSTITUTION_SOLUTIONS.map(item => (
              <div
                key={item.title}
                className="flex flex-col rounded-2xl border border-[#e6ebf2] bg-white p-6"
              >
                <h3 className="text-[17px] font-bold text-[#101f38]">{item.title}</h3>
                <p className="mt-2 text-[13px] leading-relaxed text-[#4c566a]">{item.desc}</p>
                <ul className="mt-4 space-y-2 border-t border-[#e7ecf3] pt-4 text-[12.5px] text-[#2d3748]">
                  {item.items.map(point => (
                    <li key={point} className="flex items-start gap-2">
                      <Check size={14} className="mt-0.5 shrink-0 text-[#047857]" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="mt-14">
            <h3 className="text-[22px] font-bold tracking-[-0.02em] text-[#101f38]">
              Focused experiences by role
            </h3>
            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {ROLE_SOLUTIONS.map(r => (
                <div
                  key={r.role}
                  className="rounded-xl border border-[#e6ebf2] bg-white p-4"
                >
                  <p className="text-[13.5px] font-bold text-[#101f38]">{r.role}</p>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-[#5f6b7e]">{r.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section className="border-y border-[#e6ebf2] bg-white py-18">
          <div className="mx-auto max-w-[1220px] px-5">
            <div className="max-w-[680px]">
              <p className="text-[11.5px] font-bold tracking-[0.1em] text-[#355d91] uppercase">
                How It Works
              </p>
              <h2 className="mt-2 text-[30px] font-bold tracking-[-0.025em] text-[#101f38] sm:text-[36px]">
                Controlled institutional onboarding
              </h2>
              <p className="mt-3 text-[15px] leading-relaxed text-[#4c566a]">
                ScopeOS does not allow unrestricted public administrator registration. Every
                institution is verified and provisioned in a clear, auditable sequence.
              </p>
            </div>

            <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {ONBOARDING_STEPS.map(s => (
                <li
                  key={s.step}
                  className="rounded-2xl border border-[#e6ebf2] bg-[#f8f9fc] p-5"
                >
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#101f38] text-[12px] font-bold text-white">
                    {s.step}
                  </span>
                  <h3 className="mt-3 text-[14.5px] font-bold text-[#101f38]">{s.title}</h3>
                  <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#5f6b7e]">{s.desc}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Security & Privacy */}
        <section id="security" className="bg-[#101f38] py-18 text-white">
          <div className="mx-auto max-w-[1220px] px-5">
            <div className="max-w-[700px]">
              <p className="text-[11.5px] font-bold tracking-[0.1em] text-[#9fc0f2] uppercase">
                Security &amp; Privacy
              </p>
              <h2 className="mt-2 text-[30px] font-bold tracking-[-0.025em] text-white sm:text-[36px]">
                Security enforced at the database, not just the interface
              </h2>
              <p className="mt-3 text-[15px] leading-relaxed text-[#c6d4e9]">
                We document only controls implemented inside ScopeOS. We do not claim unobtained
                third-party certifications such as ISO 27001 or SOC 2.
              </p>
            </div>

            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {SECURITY_CONTROLS.map(ctrl => {
                const Icon = ctrl.icon
                return (
                  <div
                    key={ctrl.title}
                    className="rounded-2xl border border-white/12 bg-white/5 p-5"
                  >
                    <Icon size={20} className="text-[#9fc0f2]" />
                    <h3 className="mt-3 text-[14.5px] font-bold text-white">{ctrl.title}</h3>
                    <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#c6d4e9]">
                      {ctrl.desc}
                    </p>
                  </div>
                )
              })}
            </div>

            <div className="mt-8 flex flex-wrap gap-3 text-[13px]">
              <Link
                href="/legal/privacy"
                className="rounded-xl border border-white/20 px-4 py-2 font-semibold text-white hover:bg-white/10"
              >
                Privacy Policy
              </Link>
              <Link
                href="/data-request"
                className="rounded-xl border border-white/20 px-4 py-2 font-semibold text-white hover:bg-white/10"
              >
                Data Deletion &amp; Correction Request
              </Link>
            </div>
          </div>
        </section>

        {/* Pricing (Super Admin Configurable — Zero Invented Prices) */}
        <section id="pricing" className="mx-auto max-w-[1220px] px-5 py-18">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-[660px]">
              <p className="text-[11.5px] font-bold tracking-[0.1em] text-[#355d91] uppercase">
                Pricing
              </p>
              <h2 className="mt-2 text-[30px] font-bold tracking-[-0.025em] text-[#101f38] sm:text-[36px]">
                Transparent, institution-configured plans
              </h2>
              <p className="mt-3 text-[15px] leading-relaxed text-[#4c566a]">
                Subscription plans, billing cycles, currencies, and negotiated discounts are managed
                directly by the ScopeOS platform team—never hidden fees.
              </p>
            </div>
            {plans.length > 0 && (
              <div className="inline-flex rounded-xl border border-[#dfe5ef] bg-white p-1">
                <button
                  type="button"
                  onClick={() => setBillingCycle('monthly')}
                  className={`rounded-lg px-3.5 py-1.5 text-[12.5px] font-semibold transition ${
                    billingCycle === 'monthly'
                      ? 'bg-[#101f38] text-white'
                      : 'text-[#5f6b7e] hover:text-[#101f38]'
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setBillingCycle('annual')}
                  className={`rounded-lg px-3.5 py-1.5 text-[12.5px] font-semibold transition ${
                    billingCycle === 'annual'
                      ? 'bg-[#101f38] text-white'
                      : 'text-[#5f6b7e] hover:text-[#101f38]'
                  }`}
                >
                  Annual
                </button>
              </div>
            )}
          </div>

          {plans.length > 0 ? (
            <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {plans.map(plan => {
                const amount =
                  billingCycle === 'annual' ? plan.annual_price_minor : plan.monthly_price_minor
                return (
                  <div
                    key={plan.id}
                    className="flex flex-col rounded-2xl border border-[#dfe5ef] bg-white p-6"
                  >
                    <h3 className="text-[19px] font-bold text-[#101f38]">{plan.name}</h3>
                    {plan.description && (
                      <p className="mt-1 text-[13px] text-[#5f6b7e]">{plan.description}</p>
                    )}
                    <div className="mt-5 border-b border-[#e7ecf3] pb-5">
                      <p className="text-[30px] font-bold tracking-[-0.02em] text-[#101f38]">
                        {formatCurrencyMinor(amount, plan.currency_code)}
                      </p>
                      <p className="text-[12px] text-[#5f6b7e]">
                        per {billingCycle === 'annual' ? 'year' : 'month'} · {plan.trial_days > 0 ? `${plan.trial_days}-day trial available` : 'custom billing terms'}
                      </p>
                    </div>
                    <ul className="mt-5 flex-1 space-y-2 text-[13px] text-[#2d3748]">
                      <li className="flex items-center gap-2">
                        <Check size={14} className="text-[#047857]" /> Up to {plan.max_students.toLocaleString()} students
                      </li>
                      <li className="flex items-center gap-2">
                        <Check size={14} className="text-[#047857]" /> Up to {plan.max_staff.toLocaleString()} staff accounts
                      </li>
                      <li className="flex items-center gap-2">
                        <Check size={14} className="text-[#047857]" /> {plan.storage_limit_gb} GB private storage
                      </li>
                      <li className="flex items-center gap-2">
                        <Check size={14} className="text-[#047857]" /> {plan.support_level} support tier
                      </li>
                      {plan.features.slice(0, 6).map(feat => (
                        <li key={feat} className="flex items-center gap-2">
                          <Check size={14} className="text-[#047857]" /> {feat}
                        </li>
                      ))}
                    </ul>
                    <button
                      type="button"
                      onClick={() => setDemoModal('sales')}
                      className="mt-6 w-full rounded-xl bg-[#101f38] px-4 py-2.5 text-[13.5px] font-semibold text-white transition hover:bg-[#1b365d]"
                    >
                      Request this plan
                    </button>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="mt-8 grid gap-6 rounded-2xl border border-[#dfe5ef] bg-white p-8 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-8">
                <p className="inline-flex rounded-full bg-[#ecf2fa] px-3 py-1 text-[11.5px] font-semibold text-[#1b365d]">
                  Custom Institutional Pricing
                </p>
                <h3 className="mt-3 text-[24px] font-bold tracking-[-0.02em] text-[#101f38]">
                  Tailored agreements based on your institution’s size and modules
                </h3>
                <p className="mt-2 max-w-[600px] text-[14.5px] leading-relaxed text-[#4c566a]">
                  ScopeOS does not publish placeholder prices. Pricing depends on active student
                  capacity, staff accounts, storage allocation, live classroom usage, and contract
                  billing frequency (monthly, quarterly, or annual). Multi-currency invoicing and
                  contractual discounts are supported.
                </p>
              </div>
              <div className="flex flex-col gap-2.5 lg:col-span-4 lg:items-end">
                <button
                  type="button"
                  onClick={() => setDemoModal('sales')}
                  className="w-full rounded-xl bg-[#101f38] px-5 py-3 text-[14px] font-semibold text-white transition hover:bg-[#1b365d] lg:w-auto"
                >
                  Request a Custom Quote
                </button>
                <Link
                  href="/legal/refund"
                  className="text-[12.5px] font-medium text-[#254879] hover:underline"
                >
                  Review billing &amp; refund policy
                </Link>
              </div>
            </div>
          )}
        </section>

        {/* About */}
        <section id="about" className="border-t border-[#e6ebf2] bg-white py-16">
          <div className="mx-auto max-w-[1220px] px-5">
            <div className="grid gap-8 lg:grid-cols-12 lg:items-start">
              <div className="lg:col-span-5">
                <p className="text-[11.5px] font-bold tracking-[0.1em] text-[#355d91] uppercase">
                  About ScopeOS
                </p>
                <h2 className="mt-2 text-[28px] font-bold tracking-[-0.025em] text-[#101f38]">
                  Independent education infrastructure built for clarity and accountability
                </h2>
              </div>
              <div className="space-y-4 text-[14.5px] leading-relaxed text-[#4c566a] lg:col-span-7">
                <p>
                  ScopeOS is an independent multi-tenant education management platform serving
                  schools, colleges, universities, and training academies. Every participating
                  institution operates inside its own isolated workspace with configurable academic
                  structures, roles, policies, and branding.
                </p>
                <p>
                  We built ScopeOS around a simple operational principle: institutional membership
                  alone should never grant unrestricted access to everyone’s data. Relationships—who
                  teaches whom, who is a verified guardian, who manages finance, and who may publish
                  official notices—drive visibility and authorization across the entire system.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="mx-auto max-w-[920px] px-5 py-18">
          <div className="text-center">
            <p className="text-[11.5px] font-bold tracking-[0.1em] text-[#355d91] uppercase">
              FAQ
            </p>
            <h2 className="mt-2 text-[30px] font-bold tracking-[-0.025em] text-[#101f38]">
              Frequently asked questions
            </h2>
          </div>

          <div className="mt-9 divide-y divide-[#e6ebf2] rounded-2xl border border-[#e6ebf2] bg-white">
            {FAQ_ITEMS.map((item, idx) => {
              const expanded = openFaq === idx
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    aria-expanded={expanded}
                    onClick={() => setOpenFaq(expanded ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 px-6 py-4 text-left"
                  >
                    <span className="text-[14.5px] font-semibold text-[#101f38]">{item.q}</span>
                    <ChevronDown
                      size={18}
                      className={`shrink-0 text-[#5f6b7e] transition-transform ${
                        expanded ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {expanded && (
                    <div className="px-6 pb-5 text-[13.5px] leading-relaxed text-[#4c566a]">
                      {item.a}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </section>

        {/* Final CTA & Contact */}
        <section id="contact" className="mx-auto max-w-[1220px] px-5 pb-18">
          <div className="rounded-3xl bg-[#101f38] px-7 py-14 text-center text-white sm:px-14">
            <h2 className="text-[30px] font-bold tracking-[-0.025em] sm:text-[38px]">
              Bring your entire institution together.
            </h2>
            <p className="mx-auto mt-3 max-w-[560px] text-[15px] leading-relaxed text-[#c6d4e9]">
              Schedule a guided walkthrough or discuss your institution’s academic structure,
              onboarding plan, and custom pricing with the ScopeOS team.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setDemoModal('demo')}
                className="inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3 text-[14.5px] font-semibold text-[#101f38] transition hover:bg-[#edf4ff]"
              >
                Request a Demo <ArrowRight size={16} />
              </button>
              <button
                type="button"
                onClick={() => setDemoModal('contact')}
                className="rounded-xl border border-white/25 px-6 py-3 text-[14.5px] font-semibold text-white transition hover:bg-white/10"
              >
                Contact ScopeOS
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#e6ebf2] bg-white">
        <div className="mx-auto max-w-[1220px] px-5 py-14">
          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-5">
            <div className="lg:col-span-2">
              <ScopeOsLogo />
              <p className="mt-3 max-w-[360px] text-[13px] leading-relaxed text-[#5f6b7e]">
                ScopeOS (https://scopeos.com.np) is a multi-tenant education management platform for
                schools, colleges, universities, and training academies.
              </p>
              <p className="mt-3 text-[12.5px] text-[#5f6b7e]">
                Contact:{' '}
                <a href="mailto:hello@scopeos.com.np" className="font-semibold text-[#1b365d] hover:underline">
                  hello@scopeos.com.np
                </a>
                <br />
                Privacy:{' '}
                <a href="mailto:privacy@scopeos.com.np" className="font-semibold text-[#1b365d] hover:underline">
                  privacy@scopeos.com.np
                </a>
              </p>
            </div>

            <div>
              <h3 className="text-[12px] font-bold tracking-[0.08em] text-[#101f38] uppercase">
                Platform
              </h3>
              <ul className="mt-3 space-y-2 text-[13px] text-[#5f6b7e]">
                <li><a href="#product" className="hover:text-[#101f38] hover:underline">Product</a></li>
                <li><a href="#solutions" className="hover:text-[#101f38] hover:underline">Solutions</a></li>
                <li><a href="#features" className="hover:text-[#101f38] hover:underline">Features</a></li>
                <li><a href="#security" className="hover:text-[#101f38] hover:underline">Security</a></li>
                <li><a href="#pricing" className="hover:text-[#101f38] hover:underline">Pricing</a></li>
              </ul>
            </div>

            <div>
              <h3 className="text-[12px] font-bold tracking-[0.08em] text-[#101f38] uppercase">
                Company
              </h3>
              <ul className="mt-3 space-y-2 text-[13px] text-[#5f6b7e]">
                <li><a href="#about" className="hover:text-[#101f38] hover:underline">About ScopeOS</a></li>
                <li>
                  <button
                    type="button"
                    onClick={() => setDemoModal('contact')}
                    className="hover:text-[#101f38] hover:underline"
                  >
                    Contact
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setDemoModal('demo')}
                    className="hover:text-[#101f38] hover:underline"
                  >
                    Request a Demo
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setSignInOpen(true)}
                    className="hover:text-[#101f38] hover:underline"
                  >
                    Sign In
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-[12px] font-bold tracking-[0.08em] text-[#101f38] uppercase">
                Legal &amp; Trust
              </h3>
              <ul className="mt-3 space-y-2 text-[13px] text-[#5f6b7e]">
                <li><Link href="/legal/privacy" className="hover:text-[#101f38] hover:underline">Privacy Policy</Link></li>
                <li><Link href="/legal/terms" className="hover:text-[#101f38] hover:underline">Terms &amp; Conditions</Link></li>
                <li><Link href="/legal/cookies" className="hover:text-[#101f38] hover:underline">Cookie Policy</Link></li>
                <li><Link href="/legal/refund" className="hover:text-[#101f38] hover:underline">Refund Policy</Link></li>
                <li><Link href="/data-request" className="hover:text-[#101f38] hover:underline">Data Deletion Request</Link></li>
                <li><Link href="/legal/accessibility" className="hover:text-[#101f38] hover:underline">Accessibility Statement</Link></li>
                <li><Link href="/unsubscribe" className="hover:text-[#101f38] hover:underline">Email Unsubscribe</Link></li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-[#e6ebf2] pt-6 text-[12.5px] text-[#5f6b7e]">
            <p>© {new Date().getFullYear()} ScopeOS. All rights reserved.</p>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new Event('scopeos:open-cookie-settings'))}
              className="font-medium text-[#254879] hover:underline"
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
