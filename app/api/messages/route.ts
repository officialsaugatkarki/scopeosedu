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
    if (Number.isNaN(Date.parse(before))) {
      return NextResponse.json({ error: 'Invalid cursor timestamp' }, { status: 400 })
    }
    query = query.lt('created_at', before)
  }
  if (search) {
    const escapedSearch = search.replace(/[%_]/g, '\\$&')
    query = query.ilike('body', `%${escapedSearch}%`)
  }

  const { data, error } = await query
  if (error) {
    return NextResponse.json({ error: 'Could not load messages' }, { status: 403 })
  }

  const rows = data ?? []
  const hasMore = rows.length > limit
  const page = rows.slice(0, limit).reverse()

  const msgIds = page.map(m => m.id)
  const readMap = new Map<string, number>()
  if (msgIds.length > 0) {
    const { data: reads } = await ctx.client
      .from('message_reads')
      .select('message_id, user_id')
      .eq('institution_id', institutionId)
      .in('message_id', msgIds)
      .neq('user_id', ctx.userId)
    for (const r of reads ?? []) {
      readMap.set(r.message_id, (readMap.get(r.message_id) ?? 0) + 1)
    }
  }

  return NextResponse.json({
    messages: page.map(m => ({
      ...m,
      read_by_others: readMap.get(m.id) ?? 0,
    })),
    hasMore,
    nextCursor: hasMore ? page[0]?.created_at ?? null : null,
  })
}
