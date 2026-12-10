'use server'

import { revalidatePath } from 'next/cache'
import { getAuthorizedContext } from '@/lib/auth-context'
import { recordAuditLog } from '@/lib/audit'
import { cleanTextField, uuidSchema } from '@/lib/validation'

export async function updateOwnProfile(
  institutionId: string,
  form: FormData
): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId)
  if (!ctx) return { error: 'Authentication required.' }

  const fullName = cleanTextField(form, 'fullName', 150, true)
  const phone = cleanTextField(form, 'phone', 40)
  const avatarFileId = cleanTextField(form, 'avatarFileId', 36)

  if (!fullName || (avatarFileId && !uuidSchema.safeParse(avatarFileId).success)) {
    return { error: 'Enter a valid full name and profile details.' }
  }

  const { error } = await ctx.client.from('user_profiles').upsert(
    {
      user_id: ctx.userId,
      institution_id: institutionId,
      full_name: fullName,
      email: ctx.email,
      phone: phone || null,
      ...(avatarFileId ? { avatar_file_id: avatarFileId } : {}),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  )

  if (error) return { error: 'Profile could not be updated.' }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Account',
    actionName: 'PROFILE_UPDATED',
    resourceType: 'user_profile',
    resourceId: ctx.userId,
    summary: `Updated user profile (${fullName})`,
  })

  revalidatePath('/')
  return {}
}

export async function markNotificationRead(
  institutionId: string,
  notificationId: string
): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId)
  if (!ctx) return { error: 'Unauthorized' }

  const now = new Date().toISOString()
  if (notificationId === 'all') {
    const { error } = await ctx.client
      .from('notifications')
      .update({ read_at: now })
      .eq('institution_id', institutionId)
      .eq('recipient_user_id', ctx.userId)
      .is('read_at', null)
    if (error) return { error: 'Could not mark notifications read.' }
  } else {
    if (!uuidSchema.safeParse(notificationId).success) return { error: 'Invalid notification' }
    const { error } = await ctx.client
      .from('notifications')
      .update({ read_at: now })
      .eq('institution_id', institutionId)
      .eq('recipient_user_id', ctx.userId)
      .eq('id', notificationId)
    if (error) return { error: 'Could not mark notification read.' }
  }

  revalidatePath('/')
  return {}
}

export async function markNoticeRead(
  institutionId: string,
  noticeId: string
): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId)
  if (!ctx || !uuidSchema.safeParse(noticeId).success) return { error: 'Unauthorized' }

  await ctx.client.from('notice_reads').upsert(
    {
      institution_id: institutionId,
      notice_id: noticeId,
      user_id: ctx.userId,
      read_at: new Date().toISOString(),
    },
    { onConflict: 'notice_id,user_id' }
  )
  revalidatePath('/')
  return {}
}
