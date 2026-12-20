import { NextRequest, NextResponse } from 'next/server'
import { getAuthorizedContext } from '@/lib/auth-context'
import { uuidSchema } from '@/lib/validation'
import { issueLiveClassroomToken, type LiveProviderKind } from '@/lib/live/providers'

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: 'Invalid live class ID' }, { status: 400 })
  }

  let body: { institutionId?: string } = {}
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 })
  }

  const institutionId = body.institutionId || ''
  const ctx = await getAuthorizedContext(institutionId)
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  // Parents may NOT join student classroom streams directly
  if (ctx.role === 'parent') {
    return NextResponse.json({ error: 'Parents cannot join student classroom streams.' }, { status: 403 })
  }

  const { data: lc } = await ctx.client
    .from('live_classes')
    .select('id, title, host_user_id, provider, provider_room_name, status, is_locked')
    .eq('institution_id', institutionId)
    .eq('id', id)
    .maybeSingle()

  if (!lc) {
    return NextResponse.json({ error: 'Live class not found or unauthorized' }, { status: 404 })
  }

  const isHost =
    lc.host_user_id === ctx.userId ||
    ['super_admin', 'admin', 'principal', 'academic_coordinator'].includes(ctx.role)

  if (lc.is_locked && !isHost) {
    return NextResponse.json({ error: 'Meeting is locked by the host teacher.' }, { status: 403 })
  }

  const { data: profile } = await ctx.client
    .from('user_profiles')
    .select('full_name')
    .eq('user_id', ctx.userId)
    .maybeSingle()

  const tokenResult = issueLiveClassroomToken({
    provider: lc.provider as LiveProviderKind,
    roomName: lc.provider_room_name,
    identity: ctx.userId,
    displayName: profile?.full_name || ctx.email || 'Participant',
    isHost,
  })

  return NextResponse.json(tokenResult)
}
