# ScopeOS — Security Architecture

## 1. Centralized RBAC & Server-Side Authorization

- **Single Source of Truth**: Permissions are defined in `lib/rbac-shared.ts` and enforced server-side in `lib/auth-context.ts` (`getAuthorizedContext`).
- **Account Lifecycle Enforcement**: `getAuthorizedContext` verifies both an active `institution_memberships` row and `user_profiles.account_status === 'active'`.
- **No Client-Only Auth**: UI visibility is convenience only; Server Actions and `/api/*` routes independently verify authentication, role, membership, and tenant scope.
- **Session Event Tenant Validation**: `/api/auth/session-event` verifies any client-supplied `institutionId` against the authenticated user's active memberships, and unauthenticated events attribute only to a matching `user_profiles.email` institution (never writing into an arbitrary tenant's log).
- **Health Endpoint Scoping**: `/api/health` returns infrastructure configuration flags (`serviceRoleConfigured`, `storageProvider`, Cloudflare R2/Stream flags) strictly to `super_admin`.
- **No Service-Role Key Exposure**: `SUPABASE_SERVICE_ROLE_KEY` is used only in server-only `lib/supabase/admin.ts`.

## 2. Row Level Security (RLS) & Database Guards

- RLS is enabled across all application tables in `public`, including public lead/request tables (`202612200003_public_leads_requests_consent.sql`) which permit strictly constrained insert-only submissions and `super_admin`-only reads/updates.
- **Super Admin Protection Trigger**: `202612200004_security_hardening_guards.sql` adds `trg_protect_super_admin_membership` (prevents non-super-admins from granting, modifying, or deleting `super_admin` memberships and blocks removing/deactivating the last active `super_admin`) and `trg_protect_user_profile_sensitive_fields` (blocks unauthorized `account_status` or `institution_id` changes).
- **Parent-Student Verification**: `public.is_verified_parent_of(institution_id, student_id)` requires non-revoked, verified guardian links.
- **Relationship-Based Communication**: Parents see only actively assigned teachers for their verified child; teachers see only verified, non-revoked guardians of assigned students.
- **Unpublished Results Protection**: Unpublished exam rows (`published_at IS NULL`) remain hidden from students and parents.
- **Student Private Messaging Block**: Enforced by RBAC, server actions, and DB trigger `guard_conversation_participant`.
- **SECURITY DEFINER Hygiene**: All `SECURITY DEFINER` SQL functions set an explicit `search_path`.

## 3. Input Validation, Headers, Storage & Audit

- **Validation & Sanitization**: `lib/validation.ts` and `lib/public-requests.ts` validate UUIDs, dates, emails, positive integer amounts, and strip HTML/control characters.
- **Headers (`next.config.mjs`)**: Sets `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Strict-Transport-Security: max-age=63072000; includeSubDomains`, `X-Frame-Options: SAMEORIGIN`, `X-DNS-Prefetch-Control: off`, `poweredByHeader: false`, `productionBrowserSourceMaps: false`, and `Permissions-Policy: camera=(self), microphone=(self), display-capture=(self), geolocation=()`.
- **CSV & Filename Safety**: `/api/exports/[report]` guards against CSV formula injection; `/api/receipts/[paymentId]` sanitizes `Content-Disposition` filenames.
- **Private Files**: Signed upload/download URLs via `/api/files/upload-url` and `/api/files/[id]/download` (default bucket configurable via `SCOPEOS_PRIVATE_BUCKET`). Executable/script extensions and invalid sizes/MIME types are blocked. Generic error messages are returned on storage failures.
- **Rate Limiting**: `lib/rate-limit.ts` applies in-memory sliding-window limits on auth events, uploads, and public form endpoints. *(For multi-instance horizontal scaling, pair with Redis/edge rate limiting.)*
- **Audit Logging**: Sensitive keys are stripped by `sanitizeAuditMetadata` in `lib/audit.ts`. TOTP MFA enrollment and verification are supported via Supabase Auth.

## 4. Known Non-Implemented / External Security Items

- No automated payment gateway webhook verifier exists yet (billing payments are recorded manually and verified by authorized admins).
- Live WebRTC video/audio requires external `LIVEKIT_*` or `JITSI_*` server configuration.
- Formal third-party security certifications (ISO 27001, SOC 2) are **not** claimed.
- Legal counsel review of privacy/terms policies is recommended prior to commercial launch.
