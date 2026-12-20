import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { checkRateLimit } from '@/lib/rate-limit'
import { recordAuditLog } from '@/lib/audit'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'

const eventSchema = z.object({
  event: z.enum(['login_success', 'login_failed', 'logout', 'password_reset_request', 'password_changed', 'mfa_enrolled']),
  email: z.string().max(254).optional(),
  institutionId: z.string().uuid().optional(),
})

export async function POST(request: NextRequest) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
  const limit = checkRateLimit(`auth-event:${ip}`, 25, 60_000)
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Too many authentication requests. Please wait and try again.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } }
    )
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
  }

  const parsed = eventSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid event payload' }, { status: 400 })
  }

  const client = await createSupabaseServerClient()
  const {
    data: { user },
  } = await client.auth.getUser()

  const { event, email, institutionId } = parsed.data

  if (user) {
    // NEVER trust a client-supplied institutionId without verifying active membership
    let resolvedInst: string | null = null
    if (institutionId) {
      const { data: verifiedMem } = await client
        .from('institution_memberships')
        .select('institution_id')
        .eq('user_id', user.id)
        .eq('institution_id', institutionId)
        .eq('active', true)
        .maybeSingle()
      resolvedInst = verifiedMem?.institution_id ?? null
    }
    if (!resolvedInst) {
      const { data: mem } = await client
        .from('institution_memberships')
        .select('institution_id')
        .eq('user_id', user.id)
        .eq('active', true)
        .limit(1)
        .maybeSingle()
      resolvedInst = mem?.institution_id ?? null
    }

    if (event === 'login_success') {
      await client.from('user_profiles').upsert(
        {
          user_id: user.id,
          institution_id: resolvedInst,
          email: user.email ?? null,
          last_login_at: new Date().toISOString(),
          last_login_ip: ip,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      )
    } else if (event === 'password_changed') {
      await client
        .from('user_profiles')
        .update({ password_changed_at: new Date().toISOString(), updated_at: new Date().toISOString() })
        .eq('user_id', user.id)
    } else if (event === 'mfa_enrolled') {
      await client
        .from('user_profiles')
        .update({ mfa_enabled: true, updated_at: new Date().toISOString() })
        .eq('user_id', user.id)
    }

    if (resolvedInst) {
      await recordAuditLog(client, {
        institutionId: resolvedInst,
        actorUserId: user.id,
        moduleName: 'Authentication',
        actionName: event.toUpperCase(),
        resourceType: 'user_session',
        resourceId: user.id,
        ipAddress: ip,
        metadata: { email: user.email ?? null },
        summary: `Authentication event: ${event}`,
      })
    }
    return NextResponse.json({ ok: true })
  }

  // Unauthenticated failed login or password reset logging:
  // Only attribute to the specific institution that owns the email — NEVER write into an arbitrary tenant's log.
  if (event === 'login_failed' || event === 'password_reset_request') {
    const admin = createSupabaseAdminClient()
    if (admin && email) {
      const normalizedEmail = email.trim().toLowerCase().slice(0, 120)
      const { data: matchedProfile } = await admin
        .from('user_profiles')
        .select('institution_id')
        .eq('email', normalizedEmail)
        .not('institution_id', 'is', null)
        .limit(1)
        .maybeSingle()
      if (matchedProfile?.institution_id) {
        await recordAuditLog(admin, {
          institutionId: matchedProfile.institution_id,
          actorUserId: null,
          moduleName: 'Authentication',
          actionName: event.toUpperCase(),
          resourceType: 'auth_attempt',
          resourceId: null,
          ipAddress: ip,
          metadata: { attempted_email: normalizedEmail },
          summary: `Unauthenticated auth event: ${event}`,
        })
      }
    }
  }

  return NextResponse.json({ ok: true })
}
