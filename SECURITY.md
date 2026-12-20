# ScopeOS — Security Architecture

## 1. Centralized RBAC & Server-Side Authorization

- **Single Source of Truth**: Permissions are defined in `lib/rbac-shared.ts` (`hasPermission`, `hasAnyPermission`, `isAdminLikeRole`) and enforced server-side in `lib/auth-context.ts` (`getAuthorizedContext`).
- **Account Lifecycle Enforcement**: `getAuthorizedContext` verifies both an active `institution_memberships` row and `user_profiles.account_status === 'active'`. Deactivated or suspended users are rejected immediately across Server Actions and API routes.
- **No Client-Only Auth**: UI visibility is convenience only; every Server Action and `/api/*` route performs independent authentication, role, and tenant checks.
- **No Service-Role Key Exposure**: `SUPABASE_SERVICE_ROLE_KEY` is used exclusively in server-only `lib/supabase/admin.ts` for controlled administrative invitations and unauthenticated login-failure logging.

## 2. Row Level Security (RLS) & Database Boundaries

- RLS is enabled on every table in `public` (`supabase/migrations/202612100005_rls_and_indexes.sql`).
- Deprecated `auth.role()` is avoided; all policies target `TO authenticated` combined with tenant and ownership predicates.
- **Parent-Student Verification**: `public.is_verified_parent_of(institution_id, student_id)` requires both `guardians.verified_at IS NOT NULL` and `student_guardians.verified_at IS NOT NULL`. Parents cannot self-link to students.
- **Student Self-Isolation**: `public.is_student_self(institution_id, student_id)` restricts students to their own profile, attendance, published marks, fees, and submissions.
- **Unpublished Results Protection**: `examinations` and `examination_marks` policies hide unpublished results (`published_at IS NULL`) from students and parents.
- **Student Private Messaging Prohibition**: Enforced in three layers:
  1. Database trigger `guard_conversation_participant` rejects inserting a `student` into a `teacher_parent` conversation.
  2. Server Action `startTeacherParentConversation` and `sendChatMessage` reject student direct messaging.
  3. RBAC matrix denies `messaging.teacher_parent` to `student`.
- **Accounts Isolation**: `accountant` role is denied access to `conversations`, `messages`, `study_groups`, and `assignments`.

## 3. Input Validation, XSS, Rate Limiting & Headers

- **Zod Validation & Sanitization**: `lib/validation.ts` validates UUIDs, calendar dates, times, emails, integer paisa amounts, and strips HTML/control characters (`sanitizePlainText`).
- **CSV Formula Injection Defense**: `/api/exports/[report]` neutralizes leading `=`, `+`, `-`, `@` characters.
- **Rate Limiting**: `lib/rate-limit.ts` applies sliding-window limits on `/api/auth/session-event`, `/api/files/upload-url`, and chat messaging.
- **Security Headers**: `next.config.mjs` sets `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Strict-Transport-Security`, `X-Frame-Options: SAMEORIGIN`, and `Permissions-Policy`.

## 4. Private File Security

- Private bucket `yetaos-private` (`public = false`) requires short-lived signed upload/download URLs generated only after server-side RBAC + RLS verification (`/api/files/upload-url` and `/api/files/[id]/download`).
- Executable and script extensions (`.exe`, `.sh`, `.bat`, `.js`, `.php`, `.html`, `.ps1`, etc.) and PE/ELF magic-byte headers are blocked via `validateUploadFile` and `ConfigurableMalwareScanner`.

## 5. Audit Logging & MFA

- `audit_logs` records logins, failed logins, password changes, MFA enrollments, role assignments, account activation/deactivation, student changes, financial transactions/reversals, attendance corrections, exam mark/publish events, evaluations, file uploads, and group membership decisions.
- Passwords, tokens, and secrets are stripped by `sanitizeAuditMetadata` in `lib/audit.ts`.
- TOTP Multi-Factor Authentication enrollment and challenge verification are integrated in `AccountSecurityModal` and `SignIn`.
