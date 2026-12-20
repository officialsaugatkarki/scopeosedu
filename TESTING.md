# ScopeOS — Testing & Verification Guide

## Automated Test Suite

Tests run on Node 22+ native TypeScript strip-types:

```bash
npm test
npm run typecheck
npm run build
```

> **Note**: ESLint is **not** currently configured or installed in `package.json`. Static type checking runs via `tsc --noEmit`.

### Test Suites (`tests/` — 36 tests)

1. **`tests/rbac.test.ts`**: Role recognition and permission boundaries.
2. **`tests/validation-and-security.test.ts`**: XSS stripping, integer paisa math, CSV parser, date checks, rate limiter, file upload security.
3. **`tests/grading-finance-pdf.test.ts`**: Grading/GPA, scholarship gate, PDF 1.4 generation, timezone date helper.
4. **`tests/financial-reconciliation.test.ts`**: Invoice payment, partial payments, and immutable reversal reconciliation.
5. **`tests/relationships-comms-notices.test.ts`**: Parent→Teacher relationship scoping, verified guardian visibility, departmental directory, official notice publishing permissions & audience filtering.
6. **`tests/platform-roles-live-toast.test.ts`**: Commercial MRR/ARR/discount/reminder math, 23-module custom role builder safety, Live attendance session merging.
7. **`tests/sql-migrations-verification.test.ts`**: SQL migration invariants, RLS policies, student private DM block, immutable ledgers.
8. **`tests/public-site-security-hardening.test.ts`**: Public demo/data-request/unsubscribe validation & XSS sanitization, migrations `202612200003` and `202612200004`, API hardening regressions, legal route presence, opt-in analytics gate.

## Live End-to-End Verification Checklist (Against Deployed Environment)

1. Apply migrations `202612070001` through `202612200004` to your live Supabase database and confirm no errors.
2. Sign in as `super_admin` -> verify Institutions, Provisioning, Billing, Inquiries & Privacy, Platform Health (`/api/health`), and Security Events.
3. Test multi-tenant isolation using two separate institutions (confirm Institution A cannot read/mutate Institution B records or files).
4. Test responsive layouts in Chrome DevTools / Playwright across 320px, 360px, 375px, 390px, 430px, 768px, 1024px, 1280px, 1440px, and 1920px.
5. After configuring `LIVEKIT_*` or `JITSI_*`, run a real multi-participant live class test (audio, video, mic/camera permissions, leave, attendance sync).
6. Run quarterly backup restoration drills on an isolated staging database (see [BACKUP_AND_RECOVERY.md](./BACKUP_AND_RECOVERY.md)).
