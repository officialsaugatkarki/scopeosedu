# ScopeOS — Demo Accounts & Seeding Guide

All dashboards, tables, reports, and badges in **ScopeOS** (https://scopeos.com.np) query the real Supabase PostgreSQL database (no fake frontend statistics). To test every role end-to-end, create the role accounts below in Supabase Auth and run the idempotent seed script [`supabase/seed_hcc_demo.sql`](file:///Users/aaryankarki_01/Downloads/project%20(1)/supabase/seed_hcc_demo.sql).

## 1. Demo Role Accounts

| Role | Display Name | Recommended Demo Email | Password | Primary Capabilities to Verify |
|---|---|---|---|---|
| **Super Admin** | Ramesh Prasad Dhakal | `superadmin@hcc.edu.np` | `<set in Supabase Auth>` | Full platform config, user & role provisioning, audit logs, health telemetry |
| **Principal** | Dr. Keshav Raj Gautam | `principal@hcc.edu.np` | `<set in Supabase Auth>` | Institutional executive oversight, reports, approvals, admissions |
| **College Admin** | Sita Kumari Thapa | `admin@hcc.edu.np` | `<set in Supabase Auth>` | Students, teachers, admissions, classes/sections, timetable, notices |
| **Accounts Admin** | Bikash Subedi | `accounts@hcc.edu.np` | `<set in Supabase Auth>` | Fee invoices, partial payments, PDF receipts, reversals, expenses, GL & Payroll (blocked from unrelated student/teacher messages) |
| **HR Manager** | Nirmala Shrestha | `hr@hcc.edu.np` | `<set in Supabase Auth>` | Staff directory, employment status, leave review, salary structures, payroll runs |
| **Admission Officer** | Dipak KC | `admissions@hcc.edu.np` | `<set in Supabase Auth>` | Admission campaigns, applicant pipeline, approvals, student enrollment conversion |
| **Teacher** | Prakash Adhikari | `teacher@hcc.edu.np` | `<set in Supabase Auth>` | Assigned classes, attendance, marks, assignments/rubrics, study groups, verified parent concern alerts |
| **Student** | Aarav Karki (`HCC-2083-001`) | `student@hcc.edu.np` | `<set in Supabase Auth>` | Personal timetable, attendance, published marksheets, NPR 20k invoice / receipts, assignment upload, study group chat (1:1 student DM blocked) |
| **Parent / Guardian** | Hari Bahadur Karki | `parent@hcc.edu.np` | `<set in Supabase Auth>` | Verified access ONLY to linked student Aarav Karki (attendance alerts, published results, fee balances & PDF receipts, teacher channel) |
| **Librarian** | Sunita Lama | `librarian@hcc.edu.np` | `<set in Supabase Auth>` | Books catalog, copy inventory, transactional issue/return, overdue tracking |

> **Important Security Note**: Never ship demo credentials or auto-fill admin passwords into production client bundles. Create these accounts via Supabase Auth Dashboard (`Authentication -> Users -> Add User`, or via `inviteUser` in Institution Setup -> User Accounts) **before** executing `supabase/seed_hcc_demo.sql`, OR re-run `supabase/seed_hcc_demo.sql` anytime after creating the auth users—it automatically binds their `auth.users.id` to `institution_memberships`, `user_profiles`, `students`, `guardians`, and `institution_staff`.

## 2. Included Demo Seed Data (`supabase/seed_hcc_demo.sql`)

- **Institution**: Hetauda City College (`hetauda-city-college`), timezone `Asia/Kathmandu`, currency `NPR`.
- **Academic Structure**: Academic Year `2083 BS (2026-2027)`, `BSc CSIT Semester I` (`CSIT-1`, `Section A`), `BBS First Year` (`BBS-1`, `Morning Section`), subjects `CSC-109` and `MGT-211`.
- **Financial Reconciliation Walkthrough (Ready to Verify)**:
  - Student `Aarav Karki` invoice `INV-2083-0001`: Total **NPR 20,000.00**.
  - Payment 1: **NPR 8,000.00** (`RCP-2083-DEMO01`, completed).
  - Payment 2: **NPR 7,000.00** (`RCP-2083-DEMO02`, marked `reversed`) + immutable reversal entry `REV-RCP-2083-DEMO02` (**-NPR 7,000.00**).
  - Payment 3: **NPR 5,000.00** (`RCP-2083-DEMO03`, completed).
  - Net Paid: **NPR 13,000.00** | Remaining Outstanding Balance: **NPR 7,000.00** (`partially_paid`).
- **Examinations**: One published exam (`First Terminal Examination 2083`) and one unpublished exam (`Practical Viva Assessment (Draft)`) so you can verify students/parents only see published results.
- **Assignments & Groups**: One practical project with a 4-criterion evaluation rubric, one active teacher-managed study group (`BSc CSIT Sem I — DBMS Lab`), and one verified teacher-parent channel.
