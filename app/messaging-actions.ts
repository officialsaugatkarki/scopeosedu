'use server'

import { revalidatePath } from 'next/cache'
import { getAuthorizedContext } from '@/lib/auth-context'
import { recordAuditLog } from '@/lib/audit'
import { dispatchNotification } from '@/lib/notifications'
import { checkRateLimit } from '@/lib/rate-limit'
import { cleanTextField, sanitizePlainText, uuidSchema } from '@/lib/validation'

export async function createStudyGroup(institutionId: string, form: FormData): Promise<{ error?: string; groupId?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'groups.manage')
  if (!ctx) return { error: 'Teacher or academic coordinator access is required to create groups.' }

  const name = cleanTextField(form, 'name', 120, true)
  const description = cleanTextField(form, 'description', 400)
  const classId = cleanTextField(form, 'classId', 36)
  const sectionId = cleanTextField(form, 'sectionId', 36)
  const subjectId = cleanTextField(form, 'subjectId', 36)
  const avatarFileId = cleanTextField(form, 'avatarFileId', 36)

  if (!name) return { error: 'Group name is required.' }

  const { data: group, error } = await ctx.client
    .from('study_groups')
    .insert({
      institution_id: institutionId,
      name,
      description: description || null,
      class_id: classId && uuidSchema.safeParse(classId).success ? classId : null,
      section_id: sectionId && uuidSchema.safeParse(sectionId).success ? sectionId : null,
      subject_id: subjectId && uuidSchema.safeParse(subjectId).success ? subjectId : null,
      avatar_file_id: avatarFileId && uuidSchema.safeParse(avatarFileId).success ? avatarFileId : null,
      created_by: ctx.userId,
      allow_student_posts: form.get('allowStudentPosts') !== 'off',
      allow_attachments: form.get('allowAttachments') !== 'off',
    })
    .select('id')
    .single()

  if (error || !group) return { error: 'Could not create study group.' }

  // Add creator as approved owner
  await ctx.client.from('group_memberships').insert({
    institution_id: institutionId,
    group_id: group.id,
    user_id: ctx.userId,
    member_role: 'owner',
    status: 'approved',
    approved_by: ctx.userId,
    approved_at: new Date().toISOString(),
  })

  // Create group conversation channel
  const { data: conv } = await ctx.client
    .from('conversations')
    .insert({
      institution_id: institutionId,
      conversation_type: 'group',
      group_id: group.id,
      title: name,
      created_by: ctx.userId,
    })
    .select('id')
    .single()

  if (conv) {
    await ctx.client.from('conversation_participants').insert({
      institution_id: institutionId,
      conversation_id: conv.id,
      user_id: ctx.userId,
      participant_role: ctx.role,
    })
  }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Messaging',
    actionName: 'GROUP_CREATED',
    resourceType: 'study_group',
    resourceId: group.id,
    summary: `Created teacher-managed group "${name}"`,
  })

  revalidatePath('/')
  return { groupId: group.id }
}

export async function generateGroupInvitation(
  institutionId: string,
  groupId: string,
  expiresInHours = 72,
  maxUses?: number
): Promise<{ error?: string; token?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'groups.manage')
  if (!ctx || !uuidSchema.safeParse(groupId).success) return { error: 'Unauthorized.' }

  const token = `HCC-${crypto.randomUUID().replace(/-/g, '').slice(0, 16).toUpperCase()}`
  const expiresAt =
    expiresInHours > 0 ? new Date(Date.now() + expiresInHours * 3600 * 1000).toISOString() : null

  const { error } = await ctx.client.from('group_invitations').insert({
    institution_id: institutionId,
    group_id: groupId,
    token,
    created_by: ctx.userId,
    expires_at: expiresAt,
    max_uses: maxUses && maxUses > 0 ? maxUses : null,
  })

  if (error) return { error: 'Could not generate invitation link.' }

  revalidatePath('/')
  return { token }
}

export async function revokeGroupInvitation(institutionId: string, invitationId: string): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'groups.manage')
  if (!ctx || !uuidSchema.safeParse(invitationId).success) return { error: 'Unauthorized.' }

  const { error } = await ctx.client
    .from('group_invitations')
    .update({ revoked_at: new Date().toISOString() })
    .eq('institution_id', institutionId)
    .eq('id', invitationId)

  if (error) return { error: 'Could not revoke invitation.' }
  revalidatePath('/')
  return {}
}

export async function updateGroupSettings(
  institutionId: string,
  groupId: string,
  settings: { isClosed?: boolean; allowStudentPosts?: boolean; allowAttachments?: boolean }
): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'groups.manage')
  if (!ctx || !uuidSchema.safeParse(groupId).success) return { error: 'Unauthorized.' }

  const { error } = await ctx.client
    .from('study_groups')
    .update({
      ...(settings.isClosed !== undefined ? { is_closed: settings.isClosed, closed_at: settings.isClosed ? new Date().toISOString() : null } : {}),
      ...(settings.allowStudentPosts !== undefined ? { allow_student_posts: settings.allowStudentPosts } : {}),
      ...(settings.allowAttachments !== undefined ? { allow_attachments: settings.allowAttachments } : {}),
    })
    .eq('institution_id', institutionId)
    .eq('id', groupId)

  if (error) return { error: 'Could not update group permissions.' }
  revalidatePath('/')
  return {}
}

export async function requestGroupJoinByToken(
  institutionId: string,
  rawToken: string
): Promise<{ error?: string; groupName?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'groups.join')
  if (!ctx) return { error: 'Verified student account is required to join a student group.' }

  const token = sanitizePlainText(rawToken).toUpperCase()
  if (!token) return { error: 'Enter a valid invitation token.' }

  // Verify student identity & active student status
  const { data: student } = await ctx.client
    .from('students')
    .select('id, full_name, active, archived_at')
    .eq('institution_id', institutionId)
    .eq('user_id', ctx.userId)
    .eq('active', true)
    .is('archived_at', null)
    .maybeSingle()

  if (!student) {
    return { error: 'Only verified active students can request membership in teacher-managed groups.' }
  }

  const { data: inv } = await ctx.client
    .from('group_invitations')
    .select('id, group_id, expires_at, revoked_at, max_uses, uses_count, study_groups(name, is_closed, created_by)')
    .eq('institution_id', institutionId)
    .eq('token', token)
    .maybeSingle()

  if (!inv) return { error: 'Invitation link is invalid.' }
  if (inv.revoked_at) return { error: 'This invitation link has been revoked.' }
  if (inv.expires_at && Date.parse(inv.expires_at) < Date.now()) return { error: 'This invitation link has expired.' }
  if (inv.max_uses && inv.uses_count >= inv.max_uses) return { error: 'This invitation link has reached its usage limit.' }

  const grp = inv.study_groups as unknown as { name: string; is_closed: boolean; created_by: string } | null
  if (grp?.is_closed) return { error: 'This group has been closed by the teacher.' }

  const { error } = await ctx.client.from('group_memberships').upsert(
    {
      institution_id: institutionId,
      group_id: inv.group_id,
      user_id: ctx.userId,
      student_id: student.id,
      member_role: 'student',
      status: 'pending',
      invitation_id: inv.id,
    },
    { onConflict: 'institution_id,group_id,user_id', ignoreDuplicates: true }
  )

  if (error) return { error: 'Could not submit group membership request.' }

  await ctx.client
    .from('group_invitations')
    .update({ uses_count: inv.uses_count + 1 })
    .eq('id', inv.id)

  if (grp?.created_by) {
    await dispatchNotification(ctx.client, {
      institutionId,
      recipientUserId: grp.created_by,
      eventType: 'group_invite',
      title: `Group Join Request: ${grp.name}`,
      body: `${student.full_name} requested to join ${grp.name}.`,
      linkModule: 'Messages',
      linkEntityId: inv.group_id,
      dedupKey: `grp_req:${inv.group_id}:${ctx.userId}`,
    })
  }

  revalidatePath('/')
  return { groupName: grp?.name || 'Group' }
}

export async function reviewGroupMembership(
  institutionId: string,
  membershipId: string,
  decision: 'approved' | 'rejected' | 'removed'
): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'groups.manage')
  if (!ctx || !uuidSchema.safeParse(membershipId).success) return { error: 'Unauthorized.' }

  const { data: mem } = await ctx.client
    .from('group_memberships')
    .select('id, group_id, user_id, study_groups(name)')
    .eq('institution_id', institutionId)
    .eq('id', membershipId)
    .maybeSingle()

  if (!mem) return { error: 'Membership request not found.' }

  const { error } = await ctx.client
    .from('group_memberships')
    .update({
      status: decision,
      approved_by: ctx.userId,
      approved_at: decision === 'approved' ? new Date().toISOString() : null,
    })
    .eq('id', membershipId)

  if (error) return { error: 'Could not update membership status.' }

  const { data: conv } = await ctx.client
    .from('conversations')
    .select('id')
    .eq('institution_id', institutionId)
    .eq('group_id', mem.group_id)
    .maybeSingle()

  if (conv) {
    if (decision === 'approved') {
      await ctx.client.from('conversation_participants').upsert(
        {
          institution_id: institutionId,
          conversation_id: conv.id,
          user_id: mem.user_id,
          participant_role: 'student',
        },
        { onConflict: 'conversation_id,user_id' }
      )
    } else {
      await ctx.client
        .from('conversation_participants')
        .delete()
        .eq('conversation_id', conv.id)
        .eq('user_id', mem.user_id)
    }
  }

  const grpName = (mem.study_groups as unknown as { name?: string } | null)?.name || 'Study Group'
  if (decision === 'approved') {
    await dispatchNotification(ctx.client, {
      institutionId,
      recipientUserId: mem.user_id,
      eventType: 'group_approved',
      title: `Approved for ${grpName}`,
      body: `Your membership request for ${grpName} has been approved.`,
      linkModule: 'Messages',
      linkEntityId: mem.group_id,
    })
  }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Messaging',
    actionName: `GROUP_MEMBER_${decision.toUpperCase()}`,
    resourceType: 'group_membership',
    resourceId: membershipId,
    metadata: { groupId: mem.group_id, targetUserId: mem.user_id },
    summary: `Set group membership to ${decision}`,
  })

  revalidatePath('/')
  return {}
}

export async function startTeacherParentConversation(
  institutionId: string,
  studentId: string,
  otherUserId: string
): Promise<{ error?: string; conversationId?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'messaging.teacher_parent')
  if (!ctx || !uuidSchema.safeParse(studentId).success || !uuidSchema.safeParse(otherUserId).success) {
    return { error: 'Teacher, parent, or academic administrator access is required.' }
  }

  // Strictly block student accounts from private 1:1 conversations
  if (ctx.role === 'student') {
    return { error: 'Student-to-student and direct private student messaging is disabled.' }
  }

  const { data: otherMem } = await ctx.client
    .from('institution_memberships')
    .select('role')
    .eq('institution_id', institutionId)
    .eq('user_id', otherUserId)
    .eq('active', true)
    .maybeSingle()

  if (!otherMem || otherMem.role === 'student') {
    return { error: 'Direct private messaging is only allowed between authorized teachers and verified parents.' }
  }

  const { data: student } = await ctx.client
    .from('students')
    .select('id, full_name')
    .eq('institution_id', institutionId)
    .eq('id', studentId)
    .maybeSingle()

  if (!student) return { error: 'Student record not found or unauthorized.' }

  // Find existing conversation for this student between these two users
  const { data: existingConvs } = await ctx.client
    .from('conversations')
    .select('id, conversation_participants(user_id)')
    .eq('institution_id', institutionId)
    .eq('conversation_type', 'teacher_parent')
    .eq('student_id', studentId)

  for (const c of existingConvs ?? []) {
    const participants = (c.conversation_participants as { user_id: string }[]) ?? []
    const ids = new Set(participants.map(p => p.user_id))
    if (ids.has(ctx.userId) && ids.has(otherUserId)) {
      return { conversationId: c.id }
    }
  }

  const { data: conv, error: cErr } = await ctx.client
    .from('conversations')
    .insert({
      institution_id: institutionId,
      conversation_type: 'teacher_parent',
      student_id: studentId,
      title: `${student.full_name} — Parent/Teacher Channel`,
      created_by: ctx.userId,
    })
    .select('id')
    .single()

  if (cErr || !conv) return { error: 'Could not start conversation.' }

  const { error: pErr } = await ctx.client.from('conversation_participants').insert([
    { institution_id: institutionId, conversation_id: conv.id, user_id: ctx.userId, participant_role: ctx.role },
    { institution_id: institutionId, conversation_id: conv.id, user_id: otherUserId, participant_role: otherMem.role },
  ])

  if (pErr) return { error: pErr.message || 'Could not add conversation participants.' }

  revalidatePath('/')
  return { conversationId: conv.id }
}

export async function sendChatMessage(
  institutionId: string,
  params: {
    conversationId: string
    body: string
    attachmentFileIds?: string[]
    isAnnouncement?: boolean
  }
): Promise<{ error?: string; messageId?: string }> {
  const ctx = await getAuthorizedContext(institutionId)
  if (!ctx || !uuidSchema.safeParse(params.conversationId).success) {
    return { error: 'Unauthorized.' }
  }

  const rl = checkRateLimit(`msg:${ctx.userId}`, 60, 60_000)
  if (!rl.allowed) return { error: 'Message rate limit exceeded. Slow down briefly.' }

  const body = sanitizePlainText(params.body).slice(0, 4000)
  const cleanFiles = (params.attachmentFileIds ?? []).filter(id => uuidSchema.safeParse(id).success)
  if (!body && cleanFiles.length === 0) return { error: 'Enter a message or attach a file.' }

  const { data: conv } = await ctx.client
    .from('conversations')
    .select('id, conversation_type, group_id, title, study_groups(is_closed, allow_student_posts, allow_attachments)')
    .eq('institution_id', institutionId)
    .eq('id', params.conversationId)
    .maybeSingle()

  if (!conv) return { error: 'Conversation not found or access denied.' }

  if (conv.conversation_type === 'teacher_parent' && ctx.role === 'student') {
    return { error: 'Students cannot send private direct messages.' }
  }

  if (conv.conversation_type === 'group' && conv.study_groups) {
    const grp = conv.study_groups as unknown as {
      is_closed: boolean
      allow_student_posts: boolean
      allow_attachments: boolean
    }
    if (grp.is_closed) return { error: 'This group is closed.' }
    if (ctx.role === 'student' && !grp.allow_student_posts) {
      return { error: 'Only teachers may post in this announcement-only group.' }
    }
    if (ctx.role === 'student' && cleanFiles.length > 0 && !grp.allow_attachments) {
      return { error: 'Attachments are disabled for students in this group.' }
    }
  }

  const isAnnouncement = Boolean(
    params.isAnnouncement && ['super_admin', 'admin', 'principal', 'academic_coordinator', 'teacher'].includes(ctx.role)
  )

  const { data: msg, error } = await ctx.client
    .from('messages')
    .insert({
      institution_id: institutionId,
      conversation_id: conv.id,
      sender_user_id: ctx.userId,
      body: body || '[Attachment]',
      attachment_file_ids: cleanFiles,
      is_announcement: isAnnouncement,
    })
    .select('id')
    .single()

  if (error || !msg) return { error: 'Message could not be sent.' }

  await ctx.client
    .from('conversations')
    .update({ last_message_at: new Date().toISOString() })
    .eq('id', conv.id)

  // Notify other participants
  const { data: parts } = await ctx.client
    .from('conversation_participants')
    .select('user_id')
    .eq('conversation_id', conv.id)
    .neq('user_id', ctx.userId)
    .limit(100)

  for (const p of parts ?? []) {
    await dispatchNotification(ctx.client, {
      institutionId,
      recipientUserId: p.user_id,
      eventType: 'new_message',
      title: `New message in ${conv.title || 'Conversation'}`,
      body: body.slice(0, 120) || 'Sent an attachment',
      linkModule: 'Messages',
      linkEntityId: conv.id,
    })
  }

  return { messageId: msg.id }
}

export async function editChatMessage(
  institutionId: string,
  messageId: string,
  newBody: string
): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId)
  if (!ctx || !uuidSchema.safeParse(messageId).success) return { error: 'Unauthorized.' }

  const clean = sanitizePlainText(newBody).slice(0, 4000)
  if (!clean) return { error: 'Message cannot be empty.' }

  const { data: existing } = await ctx.client
    .from('messages')
    .select('id, body, sender_user_id')
    .eq('institution_id', institutionId)
    .eq('id', messageId)
    .is('deleted_at', null)
    .maybeSingle()

  if (!existing || existing.sender_user_id !== ctx.userId) {
    return { error: 'You can only edit your own messages.' }
  }

  await ctx.client.from('message_edits').insert({
    institution_id: institutionId,
    message_id: messageId,
    previous_body: existing.body,
    edited_by: ctx.userId,
  })

  const { error } = await ctx.client
    .from('messages')
    .update({ body: clean, edited_at: new Date().toISOString() })
    .eq('id', messageId)

  if (error) return { error: 'Could not update message.' }
  return {}
}

export async function deleteChatMessage(institutionId: string, messageId: string): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId)
  if (!ctx || !uuidSchema.safeParse(messageId).success) return { error: 'Unauthorized.' }

  const { error } = await ctx.client
    .from('messages')
    .update({ deleted_at: new Date().toISOString(), deleted_by: ctx.userId })
    .eq('institution_id', institutionId)
    .eq('id', messageId)

  if (error) return { error: 'Could not delete message.' }
  return {}
}
