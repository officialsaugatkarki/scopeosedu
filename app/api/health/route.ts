import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { hasPermission } from '@/lib/rbac-shared'

export async function GET(request: Request) {
  const url = new URL(request.url)
  const institutionId = url.searchParams.get('institutionId')

  const client = await createSupabaseServerClient()
  const {
    data: { user },
  } = await client.auth.getUser()

  if (!user || !institutionId) {
    return NextResponse.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      timezone: 'Asia/Kathmandu',
    })
  }

  const { data: membership } = await client
    .from('institution_memberships')
    .select('role')
    .eq('institution_id', institutionId)
    .eq('user_id', user.id)
    .eq('active', true)
    .maybeSingle()

  if (!membership || !hasPermission(membership.role, 'system.health.view')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const startedAt = Date.now()
  const [{ count: studentCount, error: stuErr }, { count: auditCount, error: audErr }] =
    await Promise.all([
      client
        .from('students')
        .select('id', { count: 'exact', head: true })
        .eq('institution_id', institutionId)
        .is('archived_at', null),
      client
        .from('audit_logs')
        .select('id', { count: 'exact', head: true })
        .eq('institution_id', institutionId),
    ])

  const isSuperAdmin = membership.role === 'super_admin'

  return NextResponse.json({
    status: stuErr || audErr ? 'degraded' : 'healthy',
    latencyMs: Date.now() - startedAt,
    databaseConnected: !stuErr && !audErr,
    activeStudentsCount: studentCount ?? 0,
    auditEventsCount: auditCount ?? 0,
    platform: 'ScopeOS',
    domain: 'https://scopeos.com.np',
    ...(isSuperAdmin
      ? {
          storageProvider:
            process.env.SCOPEOS_STORAGE_PROVIDER ||
            process.env.YETAOS_STORAGE_PROVIDER ||
            'supabase',
          serviceRoleConfigured: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
          cloudflareR2Configured: Boolean(
            process.env.R2_ACCOUNT_ID &&
              process.env.R2_ACCESS_KEY_ID &&
              process.env.R2_SECRET_ACCESS_KEY
          ),
          cloudflareStreamConfigured: Boolean(
            process.env.CF_STREAM_ACCOUNT_ID && process.env.CF_STREAM_API_TOKEN
          ),
        }
      : {}),
    timezone: 'Asia/Kathmandu',
    timestamp: new Date().toISOString(),
  })
}
