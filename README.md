# ScopeOS — Multi-Tenant Education Management Platform

ScopeOS (`https://scopeos.com.np`) is an independent, multi-tenant education management platform built with **Next.js 16 App Router**, **React 19**, **TypeScript**, **Supabase PostgreSQL**, **Supabase Auth**, **Supabase Realtime**, and **Private Object Storage**.

It supports **schools, colleges, universities, training institutes, and academies** with configurable departments, academic years, programs, semesters/terms, classes, sections, subjects, roles, currencies, and timezones. *(Hetauda City College is one tenant customer used in optional demo seed data, not the platform identity.)*

## Implemented Capabilities

- **Public Website & Legal Pages**: Responsive marketing site (`/`), guided demo/contact intake, opt-in cookie consent (`@vercel/analytics` gated), Privacy Policy (`/legal/privacy`), Terms (`/legal/terms`), Cookie Policy (`/legal/cookies`), Refund Policy (`/legal/refund`), Accessibility Statement (`/legal/accessibility`), Data Deletion/Correction Request (`/data-request`), and Email Unsubscribe (`/unsubscribe`).
- **Platform Super Admin Console**: Institution lifecycle management, 5-step guided onboarding wizard, administrator provisioning, subscription plans, contractual discounts, invoices, manual payment recording, payment reminder tracking, platform broadcasts, **Inquiries & Privacy Requests inbox**, health diagnostics, and audit log viewer.
- **Role-Based Workspaces & Custom Roles**: Configurable institutional roles with 23-module × 8-action × 5-scope permission builder alongside role dashboards (Super Admin, Principal, Institution Admin, Accounts Admin, HR Manager, Admission Officer, Teacher, Student, Parent/Guardian, Librarian).
- **Institutional Relationship Management**: Centralized configuration for teacher-class-subject assignments, student enrollments/transfers/promotions, verified parent/guardian links (with revocation history), departments, staff directory visibility, and communication/notice policies.
- **Communication & Official Notices**: Relationship-scoped Parent→Teacher directory, Teacher→Verified Guardian concern workflow, departmental directory (including Accounts/HR/Admin), study groups, full notice detail views, multi-file JPEG/PNG/WebP/PDF private attachments, version history, publishing permissions, and explicit acknowledgements.
- **Academics, Finance, HR & Library**: Admissions register, attendance & correction logs, conflict-checked timetables, assignments/rubrics, examinations & controlled result publication, PDF marksheets (`/api/marksheets/[studentId]`), fee structures, invoices, partial payments, PDF receipts (`/api/receipts/[paymentId]`), immutable reversals, double-entry accounting, payroll, and library copy/loan management.
- **ScopeOS Live (Virtual Classroom)**: Built-in scheduling, participant authorization, waiting room, raise hand, chat, and attendance-sync database workflows. **Note**: Real-time audio/video media requires configuring external WebRTC credentials (`LIVEKIT_*` or `JITSI_*`).

## Quick Start

1. Copy `.env.example` to `.env.local` and configure your Supabase URL and keys (see [ENVIRONMENT_SETUP.md](./ENVIRONMENT_SETUP.md)).
2. Apply all SQL migrations in `supabase/migrations/` in chronological order (`202612070001_*` through `202612200004_security_hardening_guards.sql`).
3. Install dependencies and verify:
   ```bash
   npm install
   npm run typecheck
   npm test
   npm run build
   npm run dev
   ```

## Documentation Index

- [DATABASE_ARCHITECTURE.md](./DATABASE_ARCHITECTURE.md)
- [SECURITY.md](./SECURITY.md)
- [ENVIRONMENT_SETUP.md](./ENVIRONMENT_SETUP.md)
- [MODULES.md](./MODULES.md)
- [TESTING.md](./TESTING.md)
- [BACKUP_AND_RECOVERY.md](./BACKUP_AND_RECOVERY.md)
- [DEMO_ACCOUNTS.md](./DEMO_ACCOUNTS.md)
