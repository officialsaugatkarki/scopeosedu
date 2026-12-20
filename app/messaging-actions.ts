'use server'

import { revalidatePath } from 'next/cache'
import { getAuthorizedContext } from '@/lib/auth-context'
import { recordAuditLog } from '@/lib/audit'
import { dispatchNotification } from '@/lib/notifications'
import { checkRateLimit } from '@/lib/rate-limit'
import { cleanTextField, sanitizePlainText, uuidSchema } from '@/lib/validation'
import {
  isAssignmentCurrentlyActive,
  isDepartmentContactableByRole,
  mergeCommunicationConfig,
  type CommunicationConfig,
  type DepartmentType,
} from '@/lib/institutional-policy'

async function loadCommConfig(
  client: Awaited<ReturnType<typeof getAuthorizedContext>> extends infer T ? (T extends { client: infer C } ? C : never) : never,
  institutionId: string
): Promise<CommunicationConfig> {
  const { data } = await client
    .from('institution_settings')
    .select('communication_config')
    .eq('institution_id', institutionId)
    .maybeSingle()
  return mergeCommunicationConfig((data?.communication_config ?? null) as Partial<CommunicationConfig> | null)
}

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

  await ctx.client.from('group_memberships').insert({
    institution_id: institutionId,
    group_id: group.id,
    user_id: ctx.userId,
    member_role: 'owner',
    status: 'approved',
    approved_by: ctx.userId,
    approved_at: new Date().toISOString(),
  })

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

  const token = `SCOPE-${crypto.randomUUID().replace(/-/g, '').slice(0, 16).toUpperCase()}`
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

/**
 * STRICT relationship-based Parent <-> Teacher conversation starter.
 * - Parent can ONLY message active teachers actively assigned to their verified, non-revoked child's class/section/subjects.
 * - Teacher can ONLY message verified, non-revoked guardians of students actively assigned to that teacher.
 * - Never exposes unrelated teachers or other parents.
 */
export async function startTeacherParentConversation(
  institutionId: string,
  studentId: string,
  otherUserId: string
): Promise<{ error?: string; conversationId?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'messaging.teacher_parent')
  if (!ctx || !uuidSchema.safeParse(studentId).success || !uuidSchema.safeParse(otherUserId).success) {
    return { error: 'Authorized parent, teacher, or academic administrator access is required.' }
  }

  if (ctx.role === 'student') {
    return { error: 'Student-to-student and direct private student messaging is disabled.' }
  }
  if (otherUserId === ctx.userId) {
    return { error: 'You cannot start a direct conversation with yourself.' }
  }

  const commConfig = await loadCommConfig(ctx.client, institutionId)

  const { data: student } = await ctx.client
    .from('students')
    .select('id, full_name, class_id, section_id, program, archived_at')
    .eq('institution_id', institutionId)
    .eq('id', studentId)
    .is('archived_at', null)
    .maybeSingle()

  if (!student) return { error: 'Student record not found or you are not authorized to access this student.' }

  let otherRole: string | null = null
  let titleLabel = `${student.full_name} — Parent/Teacher Channel`
  let contextLabel = student.program || null

  if (ctx.role === 'parent') {
    if (!commConfig.parents_can_message_assigned_teachers) {
      return { error: 'Parent-to-teacher messaging is currently disabled by institutional policy.' }
    }

    // 1. Verify authenticated parent has a verified, NON-REVOKED link to this child
    const { data: guardian } = await ctx.client
      .from('guardians')
      .select('id, full_name, verified_at')
      .eq('institution_id', institutionId)
      .eq('user_id', ctx.userId)
      .not('verified_at', 'is', null)
      .maybeSingle()

    if (!guardian) {
      return { error: 'Your parent account has not been verified by the institution.' }
    }

    const { data: link } = await ctx.client
      .from('student_guardians')
      .select('verified_at, revoked_at')
      .eq('institution_id', institutionId)
      .eq('student_id', studentId)
      .eq('guardian_id', guardian.id)
      .maybeSingle()

    if (!link || !link.verified_at || link.revoked_at) {
      return { error: 'Your guardian relationship to this student is not active or has been revoked.' }
    }

    // 2. Verify target user is an active teacher assigned to this child's class/section/subjects
    const { data: targetStaff } = await ctx.client
      .from('institution_staff')
      .select('id, full_name, employee_type, employment_status, job_title')
      .eq('institution_id', institutionId)
      .eq('user_id', otherUserId)
      .eq('employee_type', 'teacher')
      .eq('employment_status', 'active')
      .maybeSingle()

    if (!targetStaff) {
      return { error: 'You may only message authorized teachers assigned to your child.' }
    }

    if (!student.class_id) {
      return { error: 'This student does not have an active class assignment yet.' }
    }

    const [{ data: clsAssigns }, { data: subAssigns }] = await Promise.all([
      ctx.client
        .from('teacher_class_assignments')
        .select('id, class_id, section_id, active, effective_from, effective_to')
        .eq('institution_id', institutionId)
        .eq('teacher_id', targetStaff.id)
        .eq('class_id', student.class_id),
      ctx.client
        .from('teacher_subject_assignments')
        .select('id, class_id, section_id, active, effective_from, effective_to')
        .eq('institution_id', institutionId)
        .eq('teacher_id', targetStaff.id)
        .eq('class_id', student.class_id),
    ])

    const matchAssign = [...(clsAssigns ?? []), ...(subAssigns ?? [])].some(
      a =>
        isAssignmentCurrentlyActive(a) &&
        (!a.section_id || a.section_id === student.section_id)
    )

    if (!matchAssign) {
      return { error: 'That teacher is not currently assigned to your child\'s class or subjects.' }
    }

    otherRole = 'teacher'
    titleLabel = `${targetStaff.full_name} · Re: ${student.full_name}`
    contextLabel = `${student.full_name} (${student.program || 'Enrolled Student'})`
  } else if (ctx.role === 'teacher') {
    if (!commConfig.teachers_can_message_verified_parents) {
      return { error: 'Teacher-to-parent messaging is currently disabled by institutional policy.' }
    }

    // 1. Verify teacher is actively assigned to this student
    const { data: myStaff } = await ctx.client
      .from('institution_staff')
      .select('id, full_name')
      .eq('institution_id', institutionId)
      .eq('user_id', ctx.userId)
      .eq('employee_type', 'teacher')
      .eq('employment_status', 'active')
      .maybeSingle()

    if (!myStaff || !student.class_id) {
      return { error: 'You are not actively assigned to this student\'s class.' }
    }

    const [{ data: clsAssigns }, { data: subAssigns }] = await Promise.all([
      ctx.client
        .from('teacher_class_assignments')
        .select('id, class_id, section_id, active, effective_from, effective_to')
        .eq('institution_id', institutionId)
        .eq('teacher_id', myStaff.id)
        .eq('class_id', student.class_id),
      ctx.client
        .from('teacher_subject_assignments')
        .select('id, class_id, section_id, active, effective_from, effective_to')
        .eq('institution_id', institutionId)
        .eq('teacher_id', myStaff.id)
        .eq('class_id', student.class_id),
    ])

    const isAssigned = [...(clsAssigns ?? []), ...(subAssigns ?? [])].some(
      a => isAssignmentCurrentlyActive(a) && (!a.section_id || a.section_id === student.section_id)
    )
    if (!isAssigned) {
      return { error: 'You may only message verified guardians of students in your assigned classes.' }
    }

    // 2. Verify target user is a verified, NON-REVOKED guardian of this student
    const { data: targetGuardian } = await ctx.client
      .from('guardians')
      .select('id, full_name, verified_at')
      .eq('institution_id', institutionId)
      .eq('user_id', otherUserId)
      .not('verified_at', 'is', null)
      .maybeSingle()

    if (!targetGuardian) {
      return { error: 'Selected recipient is not a verified guardian account.' }
    }

    const { data: gLink } = await ctx.client
      .from('student_guardians')
      .select('verified_at, revoked_at')
      .eq('institution_id', institutionId)
      .eq('student_id', studentId)
      .eq('guardian_id', targetGuardian.id)
      .maybeSingle()

    if (!gLink || !gLink.verified_at || gLink.revoked_at) {
      return { error: 'That guardian is not actively linked to this student.' }
    }

    otherRole = 'parent'
    titleLabel = `${targetGuardian.full_name} · Re: ${student.full_name}`
    contextLabel = `${student.full_name} (${student.program || 'Student'})`
  } else {
    // Admin / Principal / Academic Coordinator
    const [{ data: staffRow }, { data: guardianRow }] = await Promise.all([
      ctx.client.from('institution_staff').select('id, full_name, employee_type').eq('institution_id', institutionId).eq('user_id', otherUserId).eq('employment_status', 'active').maybeSingle(),
      ctx.client.from('guardians').select('id, full_name').eq('institution_id', institutionId).eq('user_id', otherUserId).not('verified_at', 'is', null).maybeSingle(),
    ])
    if (guardianRow) {
      otherRole = 'parent'
      titleLabel = `${guardianRow.full_name} · Re: ${student.full_name}`
    } else if (staffRow?.employee_type === 'teacher') {
      otherRole = 'teacher'
      titleLabel = `${staffRow.full_name} · Re: ${student.full_name}`
    } else {
      return { error: 'Recipient must be an active teacher or verified guardian.' }
    }
  }

  // Reuse existing conversation for this student between these two participants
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

  const baseConv = {
    institution_id: institutionId,
    conversation_type: 'teacher_parent',
    student_id: studentId,
    title: titleLabel,
    created_by: ctx.userId,
  }

  let cRes = await ctx.client
    .from('conversations')
    .insert({ ...baseConv, context_label: contextLabel })
    .select('id')
    .single()

  if (cRes.error && (cRes.error.code === '42703' || cRes.error.code === 'PGRST204')) {
    cRes = await ctx.client.from('conversations').insert(baseConv).select('id').single()
  }

  if (cRes.error || !cRes.data) return { error: 'Could not start conversation.' }

  const { error: pErr } = await ctx.client.from('conversation_participants').insert([
    { institution_id: institutionId, conversation_id: cRes.data.id, user_id: ctx.userId, participant_role: ctx.role },
    { institution_id: institutionId, conversation_id: cRes.data.id, user_id: otherUserId, participant_role: otherRole },
  ])

  if (pErr) return { error: pErr.message || 'Could not add conversation participants.' }

  revalidatePath('/')
  return { conversationId: cRes.data.id }
}

/**
 * Start or reopen an authorized Institutional Department channel (e.g., Parent -> Accounts Dept, Teacher -> HR).
 * Routes to staff assigned to that department (never exposes financial records or private user directories).
 */
export async function startDepartmentConversation(
  institutionId: string,
  params: {
    departmentId: string
    studentId?: string | null
    subject?: string | null
  }
): Promise<{ error?: string; conversationId?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'messaging.directory')
  if (!ctx || !uuidSchema.safeParse(params.departmentId).success) {
    return { error: 'Authorized institutional access is required.' }
  }
  if (ctx.role === 'student') {
    return { error: 'Students cannot open direct departmental conversations.' }
  }

  const commConfig = await loadCommConfig(ctx.client, institutionId)

  const { data: dept } = await ctx.client
    .from('departments')
    .select('id, name, department_type, head_staff_id, is_contactable_by_parents, is_contactable_by_teachers, is_contactable_by_students, active')
    .eq('institution_id', institutionId)
    .eq('id', params.departmentId)
    .eq('active', true)
    .maybeSingle()

  if (!dept) return { error: 'Department not found or inactive.' }

  const allowed = isDepartmentContactableByRole(
    ctx.role,
    dept.department_type as DepartmentType,
    {
      is_contactable_by_parents: dept.is_contactable_by_parents,
      is_contactable_by_teachers: dept.is_contactable_by_teachers,
      is_contactable_by_students: dept.is_contactable_by_students,
    },
    commConfig
  )

  if (!allowed) {
    return { error: `Your role is not permitted to contact ${dept.name} under current institutional policy.` }
  }

  // Validate optional student context for parents
  let contextLabel: string | null = dept.name
  let studentId: string | null = null
  if (params.studentId && uuidSchema.safeParse(params.studentId).success) {
    const { data: stu } = await ctx.client
      .from('students')
      .select('id, full_name')
      .eq('institution_id', institutionId)
      .eq('id', params.studentId)
      .maybeSingle()
    if (stu) {
      studentId = stu.id
      contextLabel = `${dept.name} · Re: ${stu.full_name}`
    }
  }

  // Resolve authorized department staff recipients (never arbitrary members)
  const { data: deptAssigns } = await ctx.client
    .from('staff_department_assignments')
    .select('staff_id, is_head, is_primary_contact')
    .eq('institution_id', institutionId)
    .eq('department_id', dept.id)
    .eq('active', true)

  const staffIds = new Set<string>((deptAssigns ?? []).map(a => a.staff_id))
  if (dept.head_staff_id) staffIds.add(dept.head_staff_id)

  const recipientUserIds: { userId: string; role: string }[] = []

  if (staffIds.size > 0) {
    const { data: staffRows } = await ctx.client
      .from('institution_staff')
      .select('id, user_id, employee_type')
      .eq('institution_id', institutionId)
      .eq('employment_status', 'active')
      .in('id', Array.from(staffIds))
      .not('user_id', 'is', null)

    const fallbackRole =
      dept.department_type === 'accounts'
        ? 'accountant'
        : dept.department_type === 'hr'
          ? 'hr_manager'
          : dept.department_type === 'admissions'
            ? 'admission_officer'
            : dept.department_type === 'library'
              ? 'librarian'
              : dept.department_type === 'administration'
                ? 'admin'
                : 'academic_coordinator'

    for (const s of staffRows ?? []) {
      if (s.user_id && s.user_id !== ctx.userId) {
        recipientUserIds.push({ userId: s.user_id, role: fallbackRole })
      }
    }
  }

  // If no explicit staff_department_assignments exist yet, route safely via institutional role using admin client
  if (recipientUserIds.length === 0) {
    const { createSupabaseAdminClient } = await import('@/lib/supabase/admin')
    const admin = createSupabaseAdminClient()
    if (admin) {
      const targetRoles =
        dept.department_type === 'accounts'
          ? ['accountant']
          : dept.department_type === 'hr'
            ? ['hr_manager', 'admin']
            : dept.department_type === 'admissions'
              ? ['admission_officer', 'admin']
              : dept.department_type === 'library'
                ? ['librarian']
                : dept.department_type === 'academic'
                  ? ['academic_coordinator', 'principal']
                  : ['admin', 'principal']
      const { data: mems } = await admin
        .from('institution_memberships')
        .select('user_id, role')
        .eq('institution_id', institutionId)
        .eq('active', true)
        .in('role', targetRoles)
        .limit(5)
      for (const m of mems ?? []) {
        if (m.user_id !== ctx.userId) {
          recipientUserIds.push({ userId: m.user_id, role: m.role })
        }
      }
    }
  }

  const channelKey = `dept:${dept.id}:${ctx.userId}${studentId ? `:${studentId}` : ''}`
  const { data: existing } = await ctx.client
    .from('conversations')
    .select('id')
    .eq('institution_id', institutionId)
    .eq('channel_key', channelKey)
    .maybeSingle()

  if (existing) {
    return { conversationId: existing.id }
  }

  const subjectSuffix = params.subject ? ` — ${sanitizePlainText(params.subject).slice(0, 60)}` : ''
  const { data: conv, error: cErr } = await ctx.client
    .from('conversations')
    .insert({
      institution_id: institutionId,
      conversation_type: 'department',
      department_id: dept.id,
      student_id: studentId,
      channel_key: channelKey,
      context_label: contextLabel,
      title: `${dept.name}${subjectSuffix}`,
      created_by: ctx.userId,
    })
    .select('id')
    .single()

  if (cErr || !conv) {
    return { error: 'Could not open departmental channel. Apply pending migration 202612200001 if not yet applied.' }
  }

  const participants = [
    { institution_id: institutionId, conversation_id: conv.id, user_id: ctx.userId, participant_role: ctx.role },
    ...Array.from(new Map(recipientUserIds.map(r => [r.userId, r])).values()).map(r => ({
      institution_id: institutionId,
      conversation_id: conv.id,
      user_id: r.userId,
      participant_role: r.role,
    })),
  ]

  const { error: pErr } = await ctx.client.from('conversation_participants').insert(participants)
  if (pErr) return { error: pErr.message || 'Could not assign department recipients.' }

  for (const r of recipientUserIds) {
    await dispatchNotification(ctx.client, {
      institutionId,
      recipientUserId: r.userId,
      eventType: 'new_message',
      title: `New ${dept.name} Inquiry`,
      body: `${contextLabel ?? dept.name} inquiry started.`,
      linkModule: 'Messages',
      linkEntityId: conv.id,
    })
  }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Messaging',
    actionName: 'DEPARTMENT_CHANNEL_OPENED',
    resourceType: 'conversation',
    resourceId: conv.id,
    metadata: { departmentId: dept.id, departmentType: dept.department_type, recipientCount: recipientUserIds.length },
    summary: `Opened inquiry channel with ${dept.name}`,
  })

  revalidatePath('/')
  return { conversationId: conv.id }
}

/**
 * Authorized staff-to-staff direct messaging (Teachers, Coordinators, Principal, Admin, Accounts, HR, Admissions, Librarian).
 * Strictly blocks students and parents.
 */
export async function startStaffDirectConversation(
  institutionId: string,
  targetUserId: string
): Promise<{ error?: string; conversationId?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'messaging.directory')
  if (!ctx || !uuidSchema.safeParse(targetUserId).success) return { error: 'Unauthorized.' }

  if (ctx.role === 'student' || ctx.role === 'parent') {
    return { error: 'Direct staff messaging is restricted to institutional staff.' }
  }
  if (targetUserId === ctx.userId) {
    return { error: 'Cannot start a conversation with yourself.' }
  }

  const commConfig = await loadCommConfig(ctx.client, institutionId)
  if (ctx.role === 'teacher' && !commConfig.teachers_can_message_peers) {
    return { error: 'Peer teacher messaging is disabled by institutional policy.' }
  }

  const { data: targetStaff } = await ctx.client
    .from('institution_staff')
    .select('id, full_name, employee_type, job_title')
    .eq('institution_id', institutionId)
    .eq('user_id', targetUserId)
    .eq('employment_status', 'active')
    .maybeSingle()

  if (!targetStaff) return { error: 'Recipient must be an active institutional staff member.' }

  const sortedPair = [ctx.userId, targetUserId].sort().join(':')
  const channelKey = `staff:${sortedPair}`

  const { data: existing } = await ctx.client
    .from('conversations')
    .select('id')
    .eq('institution_id', institutionId)
    .eq('channel_key', channelKey)
    .maybeSingle()

  if (existing) return { conversationId: existing.id }

  const { data: conv, error: cErr } = await ctx.client
    .from('conversations')
    .insert({
      institution_id: institutionId,
      conversation_type: 'direct_staff',
      channel_key: channelKey,
      context_label: targetStaff.job_title || targetStaff.employee_type,
      title: targetStaff.full_name,
      created_by: ctx.userId,
    })
    .select('id')
    .single()

  if (cErr || !conv) return { error: 'Could not start staff conversation.' }

  const { error: pErr } = await ctx.client.from('conversation_participants').insert([
    { institution_id: institutionId, conversation_id: conv.id, user_id: ctx.userId, participant_role: ctx.role },
    { institution_id: institutionId, conversation_id: conv.id, user_id: targetUserId, participant_role: targetStaff.employee_type === 'teacher' ? 'teacher' : 'staff' },
  ])
  if (pErr) return { error: pErr.message || 'Could not add staff participants.' }

  revalidatePath('/')
  return { conversationId: conv.id }
}

export async function markConversationRead(
  institutionId: string,
  conversationId: string
): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId)
  if (!ctx || !uuidSchema.safeParse(conversationId).success) return { error: 'Unauthorized.' }

  const { data: recentMsgs } = await ctx.client
    .from('messages')
    .select('id')
    .eq('institution_id', institutionId)
    .eq('conversation_id', conversationId)
    .neq('sender_user_id', ctx.userId)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(50)

  if (!recentMsgs || recentMsgs.length === 0) return {}

  const now = new Date().toISOString()
  await ctx.client.from('message_reads').upsert(
    recentMsgs.map(m => ({
      institution_id: institutionId,
      message_id: m.id,
      user_id: ctx.userId,
      read_at: now,
    })),
    { onConflict: 'message_id,user_id', ignoreDuplicates: true }
  )

  return {}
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

  if (conv.conversation_type !== 'group' && ctx.role === 'student') {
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

export async function recordStudentConcernAlert(
  institutionId: string,
  params: {
    studentId: string
    conversationId: string | null
    concernType: string
    message: string
    severity?: 'low' | 'normal' | 'high' | 'urgent'
  }
): Promise<{ error?: string; concernId?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'messaging.teacher_parent')
  if (!ctx || !uuidSchema.safeParse(params.studentId).success) {
    return { error: 'Authorized teacher or administrator access is required.' }
  }
  const cleanType = sanitizePlainText(params.concernType).slice(0, 80)
  const cleanMessage = sanitizePlainText(params.message).slice(0, 2000)
  if (!cleanType || !cleanMessage) {
    return { error: 'Concern type and message are required.' }
  }
  const severity =
    params.severity && ['low', 'normal', 'high', 'urgent'].includes(params.severity)
      ? params.severity
      : cleanType.toLowerCase().includes('absent') ||
          cleanType.toLowerCase().includes('attendance') ||
          cleanType.toLowerCase().includes('behaviour')
        ? 'high'
        : 'normal'

  const { data, error } = await ctx.client
    .from('student_concerns')
    .insert({
      institution_id: institutionId,
      student_id: params.studentId,
      conversation_id: params.conversationId && uuidSchema.safeParse(params.conversationId).success ? params.conversationId : null,
      created_by: ctx.userId,
      concern_type: cleanType,
      severity,
      message: cleanMessage,
      status: 'open',
    })
    .select('id')
    .single()

  if (error || !data) {
    return { error: 'Could not log student concern alert.' }
  }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Messaging',
    actionName: 'STUDENT_CONCERN_ALERT_CREATED',
    resourceType: 'student_concern',
    resourceId: data.id,
    metadata: { studentId: params.studentId, concernType: cleanType, severity },
    summary: `Raised ${cleanType} concern alert for student`,
  })

  revalidatePath('/')
  return { concernId: data.id }
}
