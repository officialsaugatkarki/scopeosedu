import { NextRequest, NextResponse } from 'next/server'
import { getAuthorizedContext } from '@/lib/auth-context'
import { uuidSchema } from '@/lib/validation'

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams
  const institutionId = sp.get('institutionId') || ''
  const conversationId = sp.get('conversationId') || ''
  const before = sp.get('before')
  const search = sp.get('q')?.trim()
  const limitParam = Number(sp.get('limit') || 30)
  const limit = Number.isFinite(limitParam) ? Math.min(50, Math.max(1, limitParam)) : 30

  if (!uuidSchema.safeParse(conversationId).success) {
    return NextResponse.json({ error: 'Invalid conversation ID' }, { status: 400 })
  }

  const ctx = await getAuthorizedContext(institutionId)
  if (!ctx) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let query = ctx.client
    .from('messages')
    .select('id, conversation_id, sender_user_id, body, attachment_file_ids, is_announcement, edited_at, deleted_at, created_at')
    .eq('institution_id', institutionId)
    .eq('conversation_id', conversationId)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(limit + 1)

  if (before) {
    query = query.lt('created_at', before)
  }
  if (search) {
    query = query.ilike('body', `%${search}%`)
  }

  const { data, error } = await query
  if (error) {
    return NextResponse.json({ error: 'Could not load messages' }, { status: 403 })
  }

  const rows = data ?? []
  const hasMore = rows.length > limit
  const page = rows.slice(0, limit).reverse()

  return NextResponse.json({
    messages: page,
    hasMore,
    nextCursor: hasMore ? page[0]?.created_at ?? null : null,
  })
}
