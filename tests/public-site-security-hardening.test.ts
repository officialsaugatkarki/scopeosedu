import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import {
  dataDeletionRequestSchema,
  demoRequestSchema,
  generateDataRequestRef,
  sanitizeDataRequest,
  sanitizeDemoRequest,
  unsubscribeSchema,
} from '../lib/public-requests.ts'

const root = path.resolve(import.meta.dirname, '..')

function read(rel: string) {
  return fs.readFileSync(path.join(root, rel), 'utf8')
}

test('demo request schema validates and sanitizes XSS payloads', () => {
  const parsed = demoRequestSchema.safeParse({
    request_type: 'demo',
    full_name: '  <script>alert(1)</script>Aarav Sharma ',
    email: 'AARAV@SCHOOL.EDU.NP',
    institution_name: '<b>Valley Public School</b>',
    institution_type: 'school',
    estimated_students: 420,
    message: 'Interested in ScopeOS <img src=x onerror=alert(1)>',
  })
  assert.equal(parsed.success, true)
  const clean = sanitizeDemoRequest(parsed.data)
  assert.equal(clean.email, 'aarav@school.edu.np')
  assert.ok(!clean.full_name.includes('<script>'))
  assert.ok(!clean.message?.includes('<img'))

  const badNeg = demoRequestSchema.safeParse({
    full_name: 'Test User',
    email: 'test@example.com',
    estimated_students: -5,
  })
  assert.equal(badNeg.success, false)
})

test('data deletion request schema enforces minimum details and generates ref code', () => {
  const tooShort = dataDeletionRequestSchema.safeParse({
    request_type: 'deletion',
    full_name: 'Test User',
    email: 'user@example.com',
    details: 'short',
  })
  assert.equal(tooShort.success, false)

  const ok = dataDeletionRequestSchema.safeParse({
    request_type: 'deletion',
    full_name: 'Maya Tamang',
    email: 'maya@example.com',
    details: 'Please delete my contact record from the demo inquiry database.',
  })
  assert.equal(ok.success, true)
  const clean = sanitizeDataRequest(ok.data)
  assert.equal(clean.request_type, 'deletion')
  assert.match(generateDataRequestRef(), /^DSR-\d{8}-[A-Z0-9]{6}$/)
})

test('unsubscribe schema rejects invalid email', () => {
  assert.equal(unsubscribeSchema.safeParse({ email: 'not-an-email' }).success, false)
  assert.equal(unsubscribeSchema.safeParse({ email: 'valid@school.edu' }).success, true)
})

test('migration 202612200003 enforces RLS and strict insert-only public tables', () => {
  const sql = read('supabase/migrations/202612200003_public_leads_requests_consent.sql')
  assert.match(sql, /alter table public\.public_demo_requests enable row level security/i)
  assert.match(sql, /alter table public\.data_deletion_requests enable row level security/i)
  assert.match(sql, /alter table public\.email_unsubscribes enable row level security/i)
  assert.match(sql, /status = 'new'/i)
  assert.match(sql, /status = 'received'/i)
  assert.match(sql, /is_platform_super_admin\(\)/i)
  assert.match(sql, /revoke truncate, delete on public\.data_deletion_requests/i)
  assert.match(sql, /active = true and is_custom = false/i)
})

test('migration 202612200004 protects Super Admin membership and sensitive profile fields', () => {
  const sql = read('supabase/migrations/202612200004_security_hardening_guards.sql')
  assert.match(sql, /protect_super_admin_membership/i)
  assert.match(sql, /set search_path = ''/i)
  assert.match(sql, /Cannot remove, demote, or deactivate the last active platform Super Admin/i)
  assert.match(sql, /protect_user_profile_sensitive_fields/i)
  assert.match(sql, /trg_protect_super_admin_membership/i)
  assert.match(sql, /trg_protect_user_profile_sensitive_fields/i)
})

test('API security hardening regressions remain intact', () => {
  const sessionEvent = read('app/api/auth/session-event/route.ts')
  assert.match(sessionEvent, /NEVER trust a client-supplied institutionId/i)
  assert.ok(!sessionEvent.includes("order('created_at', { ascending: true })"))

  const health = read('app/api/health/route.ts')
  assert.match(health, /const isSuperAdmin = membership\.role === 'super_admin'/)
  assert.match(health, /\.\.\.\(isSuperAdmin/)

  const download = read('app/api/files/[id]/download/route.ts')
  assert.ok(!download.includes('err.message'))

  const receipt = read('app/api/receipts/[paymentId]/route.ts')
  assert.match(receipt, /replace\(\/\[\^a-zA-Z0-9\._-\]\/g, '_'\)/)

  const nextCfg = read('next.config.mjs')
  assert.match(nextCfg, /productionBrowserSourceMaps:\s*false/)
  assert.match(nextCfg, /poweredByHeader:\s*false/)
  assert.match(nextCfg, /camera=\(self\)/)
  assert.match(nextCfg, /microphone=\(self\)/)
})

test('all legal, privacy, accessibility, data request, and unsubscribe pages exist', () => {
  const routes = [
    'app/legal/privacy/page.tsx',
    'app/legal/terms/page.tsx',
    'app/legal/cookies/page.tsx',
    'app/legal/refund/page.tsx',
    'app/legal/accessibility/page.tsx',
    'app/data-request/page.tsx',
    'app/unsubscribe/page.tsx',
    'components/public/public-landing.tsx',
    'components/public/cookie-consent-banner.tsx',
  ]
  for (const rel of routes) {
    const content = read(rel)
    assert.ok(content.length > 400, `${rel} should contain substantive content`)
  }
})

test('public site uses honest claims and opt-in analytics consent', () => {
  const banner = read('components/public/cookie-consent-banner.tsx')
  assert.match(banner, /consent\?\.analytics \? <Analytics \/> : null/)
  const landing = read('components/public/public-landing.tsx')
  assert.match(landing, /One connected platform\. Every part of education\./)
  assert.match(landing, /Bring your entire institution together\./)
  assert.match(landing, /do not claim unobtained/i)
  assert.ok(!landing.includes('99.99%'))
  assert.ok(!landing.includes('10,000+ schools'))
})

test('post-commit gaps fixed: Super Admin inquiries inbox and Jitsi secret alignment', () => {
  const superAdmin = read('components/super-admin-console.tsx')
  assert.match(superAdmin, /section === 'inquiries'/)
  assert.match(superAdmin, /updateDemoRequestStatus/)
  assert.match(superAdmin, /updateDataRequestStatus/)

  const workspace = read('components/college-workspace.tsx')
  assert.match(workspace, /superAdminSection: 'inquiries'/)

  const providers = read('lib/live/providers.ts')
  assert.match(providers, /JITSI_APP_SECRET \|\| process\.env\.JITSI_JWT_SECRET/)
  const envExample = read('.env.example')
  assert.match(envExample, /JITSI_APP_SECRET=/)
})

test('upload-url route enforces FileEntityType narrowing, entity ownership, and zod declaration', () => {
  const pkg = JSON.parse(read('package.json'))
  assert.ok(pkg.dependencies?.zod, 'zod must be declared in package.json dependencies')

  const lock = read('pnpm-lock.yaml')
  assert.match(lock, /zod:\s*\n\s*specifier:/)

  const uploadRoute = read('app/api/files/upload-url/route.ts')
  assert.match(uploadRoute, /isFileEntityType\(rawEntityType\)/)
  assert.match(uploadRoute, /verifyEntityOwnership/)
  assert.match(uploadRoute, /z\.enum\(FILE_ENTITY_TYPES\)/)
  assert.ok(!uploadRoute.includes('err.message'))

  const validation = read('lib/validation.ts')
  assert.match(validation, /\.refine\(\(value: string\)/)
})

test('runtime HTTP 500 hardening: proxy, Supabase env guard, health check, and error boundaries', () => {
  const envHelper = read('lib/supabase/env.ts')
  assert.match(envHelper, /export function getSupabasePublicEnv/)

  const proxyFile = read('proxy.ts')
  assert.match(proxyFile, /getSupabasePublicEnv\(\)/)
  assert.match(proxyFile, /try\s*\{/)
  assert.match(proxyFile, /catch\s*\(err\)/)

  const serverFile = read('lib/supabase/server.ts')
  assert.match(serverFile, /tryCreateSupabaseServerClient/)

  const healthFile = read('app/api/health/route.ts')
  assert.match(healthFile, /status:\s*'misconfigured'/)
  assert.match(healthFile, /status:\s*503/)

  for (const rel of ['app/error.tsx', 'app/global-error.tsx', 'app/not-found.tsx', 'app/loading.tsx']) {
    const content = read(rel)
    assert.ok(content.length > 150, `${rel} should be implemented`)
  }
})

test('auth error classification distinguishes config, credentials, unconfirmed, disabled, and network errors', () => {
  const helper = read('lib/supabase/auth-errors.ts')
  assert.match(helper, /invalid_credentials/)
  assert.match(helper, /email_not_confirmed/)
  assert.match(helper, /user_banned/)
  assert.match(helper, /status === 429/)
  assert.match(helper, /status >= 500/)
  assert.match(helper, /AuthRetryableFetchError/)
  assert.match(helper, /SupabaseConfigError/)
  assert.match(helper, /Failed to fetch|fetch\|network/)

  const envHelper = read('lib/supabase/env.ts')
  assert.match(envHelper, /NEXT_PUBLIC_SUPABASE_ANON_KEY/)
  assert.match(envHelper, /NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY/)
  assert.match(envHelper, /NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY/)

  const modal = read('components/public/sign-in-modal.tsx')
  assert.match(modal, /mapSupabaseAuthError\(signErr\)/)
  assert.match(modal, /classifyThrownAuthError\(err\)/)

  const workspace = read('components/college-workspace.tsx')
  assert.match(workspace, /mapSupabaseAuthError\(signErr\)/)
  assert.match(workspace, /classifyThrownAuthError\(err\)/)
})
