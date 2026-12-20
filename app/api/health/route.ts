import { NextResponse } from 'next/server'
import { tryCreateSupabaseServerClient } from '@/lib/supabase/server'
import { getSupabasePublicEnvDiagnostics } from '@/lib/supabase/env'
import { hasPermission } from '@/lib/rbac-shared'

export async function GET(request: Request) {
  const url = new URL(request.url)
  const institutionId = url.searchParams.get('institutionId')

  const client = await tryCreateSupabaseServerClient()
  if (!client) {
    const diag = getSupabasePublicEnvDiagnostics()
    return NextResponse.json(
      {
        status: 'misconfigured',
        supabaseConfigured: false,
        configChecks: {
          hasUrl: diag.hasUrl,
          urlValid: diag.urlValid,
          hasKey: diag.hasKey,
          keyKind: diag.keyKind,
        },
        authReachable: false,
        databaseConnected: false,
        timestamp: new Date().toISOString(),
      },
      { status: 503 }
    )
  }

  let user: Awaited<ReturnType<typeof client.auth.getUser>>['data']['user'] = null
  try {
    const authRes = await client.auth.getUser()
    user = authRes.data.user
  } catch {
    return NextResponse.json(
      {
        status: 'degraded',
        supabaseConfigured: true,
        authReachable: false,
        databaseConnected: false,
        timestamp: new Date().toISOString(),
      },
      { status: 503 }
    )
  }

  if (!user || !institutionId) {
    return NextResponse.json({
      status: 'ok',
      supabaseConfigured: true,
      authReachable: true,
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
  try {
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
    const healthy = !stuErr && !audErr

    return NextResponse.json(
      {
        status: healthy ? 'healthy' : 'degraded',
        latencyMs: Date.now() - startedAt,
        supabaseConfigured: true,
        authReachable: true,
        databaseConnected: healthy,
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
              livekitConfigured: Boolean(
                process.env.LIVEKIT_URL &&
                  process.env.LIVEKIT_API_KEY &&
                  process.env.LIVEKIT_API_SECRET
              ),
              jitsiConfigured: Boolean(process.env.JITSI_DOMAIN),
            }
          : {}),
        timezone: 'Asia/Kathmandu',
        timestamp: new Date().toISOString(),
      },
      { status: healthy ? 200 : 503 }
    )
  } catch {
    return NextResponse.json(
      {
        status: 'degraded',
        supabaseConfigured: true,
        authReachable: true,
        databaseConnected: false,
        timestamp: new Date().toISOString(),
      },
      { status: 503 }
    )
  }
}
