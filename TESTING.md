# ScopeOS — Testing & Verification Guide

## Automated Test Suite

Tests run natively on Node 22+ TypeScript strip-types without extra runtime overhead:

```bash
pnpm test
```

### Covered Test Suites (`tests/`)

1. **`tests/rbac.test.ts`**:
   - Verifies role recognition and labels.
   - Verifies `super_admin`, `admin`, `accountant`, `teacher`, `student`, `parent`, and `librarian` permission boundaries.
   - Confirms students are denied private messaging (`messaging.teacher_parent`), financial writes, and admin functions.
   - Confirms accountants are isolated from private academic messaging and group management.
2. **`tests/validation-and-security.test.ts`**:
   - XSS HTML/script stripping and control character sanitization.
   - Integer paisa currency parsing and malformed/negative input rejection.
   - Quoted CSV parsing and calendar date validation.
   - Sliding-window rate limiter enforcement.
   - Dangerous executable/script extension rejection and file size/MIME limits.
3. **`tests/grading-finance-pdf.test.ts`**:
   - Nepal/HCC grade and GPA calculation across standard and custom scales.
   - Weighted scholarship candidate scoring and attendance threshold enforcement.
   - Valid PDF 1.4 binary generation for receipts and marksheets.
   - `Asia/Kathmandu` date formatting.
4. **`tests/sql-migrations-verification.test.ts`**:
   - Verifies migration integrity, absence of deprecated `auth.role()`, presence of DB-level student private messaging trigger, verified parent/student/group RLS helpers, and absence of DELETE policies on immutable financial and audit tables.

## TypeScript & Build Verification

```bash
pnpm run typecheck
pnpm run build
```

## Live End-to-End Verification Checklist (Against Deployed Supabase)

1. Sign in as `super_admin` / `admin` -> verify System Health (`/api/health`) and Audit Logs tab.
2. Create a student, link a guardian, invite/link a parent account, and verify parent only sees linked verified students.
3. Record a bulk attendance submission with an `absent` entry -> confirm parent receives a single deduplicated notification.
4. Generate an invoice, collect partial payment -> download PDF receipt -> reverse payment -> confirm immutable reversal row and updated balance.
5. Create a study group -> generate invite code -> request join as verified student -> approve as teacher -> verify Realtime chat + paginated load + verify student cannot open a private `teacher_parent` conversation.
