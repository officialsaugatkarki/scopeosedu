# ScopeOS — Institutional Management System (Hetauda City College)

ScopeOS is a centralized, security-hardened College Management System built with **Next.js 16 App Router**, **TypeScript**, **Supabase PostgreSQL**, **Supabase Auth**, **Supabase Realtime**, and **Private Object Storage**, configured for **Hetauda City College (HCC)** (`Asia/Kathmandu`, `NPR`) while supporting multi-tenant institutional isolation via `institution_id`.

## Key Capabilities

- **Role-Based Portals & Dashboards**: Dedicated dashboards for Super Administrator, College Administrator, Accounts Administrator, Teacher, Student, Parent / Guardian, and Librarian.
- **Administration & SIS**: Student registration, CSV import/export, academic progression (promotion, transfer, graduation), teacher & staff directory, class/section/subject setup, admissions lifecycle, and immutable audit logs.
- **Accounts & Finance**: Fee categories, structures, bulk class billing, scholarships, immutable fee receipts with downloadable PDF receipts (`/api/receipts/[paymentId]`), controlled payment reversals, expense categories, expense ledger with supporting document uploads, double-entry general ledger, and payroll.
- **Attendance & Academics**: Class/section/subject attendance register with bulk submission, correction audit logs, automated deduplicated parent absence alerts, conflict-checked timetables, examinations (theory + practical + internal + assignment), Nepal GPA grading, controlled result publication, and downloadable PDF marksheets (`/api/marksheets/[studentId]`).
- **Practical Evaluations & Assignments**: Rubrics, projects, practical exams, recorded video submissions, versioned submission history (non-overwriting), teacher feedback, and weighted scholarship evaluation support reports.
- **Communication & Messaging**: Teacher-managed study groups with expiring/revocable invite codes and teacher membership approval, authorized teacher-parent channels, paginated message history, Supabase Realtime updates, and strict DB + application enforcement blocking student-to-student private messaging.
- **Library & Campus Operations**: Book catalogue, copy-level inventory with transactional row locking, student and teacher borrowing, overdue fines, notices with targeting/expiration, transport, hostel, and asset inventory.

## Quick Start

1. Review [ENVIRONMENT_SETUP.md](./ENVIRONMENT_SETUP.md) and configure `.env.local`.
2. Apply SQL migrations in `supabase/migrations/` in chronological order (`202612070001_*` through `202612100005_*`).
3. Install dependencies and start the server:
   ```bash
   pnpm install
   pnpm run typecheck
   pnpm test
   pnpm run build
   pnpm run dev
   ```

## Documentation Index

- [DATABASE_ARCHITECTURE.md](./DATABASE_ARCHITECTURE.md)
- [SECURITY.md](./SECURITY.md)
- [ENVIRONMENT_SETUP.md](./ENVIRONMENT_SETUP.md)
- [MODULES.md](./MODULES.md)
- [TESTING.md](./TESTING.md)
- [BACKUP_AND_RECOVERY.md](./BACKUP_AND_RECOVERY.md)
