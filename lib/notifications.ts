import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'

export type NotificationEventType =
  | 'new_message'
  | 'group_invite'
  | 'group_approved'
  | 'assignment_created'
  | 'assignment_deadline'
  | 'submission_feedback'
  | 'attendance_absent'
  | 'exam_published'
  | 'fee_reminder'
  | 'invoice_generated'
  | 'payment_received'
  | 'payment_overdue'
  | 'notice_published'
  | 'notice_ack_reminder'
  | 'live_class_scheduled'
  | 'live_class_started'
  | 'account_invitation'
  | 'account_activated'
  | 'subscription_renewal'
  | 'subscription_expiry'
  | 'institution_suspended'
  | 'platform_broadcast'

export async function dispatchNotification(
  client: SupabaseClient,
  params: {
    institutionId: string
    recipientUserId: string
    eventType: NotificationEventType
    title: string
    body: string
    linkModule?: string
    linkEntityId?: string
    dedupKey?: string
  }
): Promise<void> {
  if (!params.recipientUserId) return
  if (params.dedupKey) {
    const { data: existing } = await client
      .from('notifications')
      .select('id')
      .eq('institution_id', params.institutionId)
      .eq('recipient_user_id', params.recipientUserId)
      .eq('dedup_key', params.dedupKey)
      .maybeSingle()
    if (existing) return
  }

  await client.from('notifications').insert({
    institution_id: params.institutionId,
    recipient_user_id: params.recipientUserId,
    event_type: params.eventType,
    title: params.title.slice(0, 160),
    body: params.body.slice(0, 600),
    link_module: params.linkModule ?? null,
    link_entity_id: params.linkEntityId ?? null,
    dedup_key: params.dedupKey ?? null,
  })
}

export async function notifyVerifiedParentsOfStudent(
  client: SupabaseClient,
  params: {
    institutionId: string
    studentId: string
    eventType: NotificationEventType
    title: string
    body: string
    linkModule?: string
    linkEntityId?: string
    dedupPrefix?: string
  }
): Promise<void> {
  const { data: links } = await client
    .from('student_guardians')
    .select('guardian_id, guardians(user_id, verified_at)')
    .eq('institution_id', params.institutionId)
    .eq('student_id', params.studentId)
    .not('verified_at', 'is', null)

  if (!links?.length) return

  for (const row of links as unknown as {
    guardian_id: string
    guardians: { user_id: string | null; verified_at: string | null } | null
  }[]) {
    const parentUserId = row.guardians?.user_id
    if (!parentUserId || !row.guardians?.verified_at) continue
    await dispatchNotification(client, {
      institutionId: params.institutionId,
      recipientUserId: parentUserId,
      eventType: params.eventType,
      title: params.title,
      body: params.body,
      linkModule: params.linkModule,
      linkEntityId: params.linkEntityId,
      dedupKey: params.dedupPrefix ? `${params.dedupPrefix}:${parentUserId}` : undefined,
    })
  }
}
