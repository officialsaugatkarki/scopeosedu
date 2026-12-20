'use server'

import { revalidatePath } from 'next/cache'
import { getAuthorizedContext } from '@/lib/auth-context'
import { recordAuditLog } from '@/lib/audit'
import { dispatchNotification } from '@/lib/notifications'
import { cleanTextField, sanitizePlainText, uuidSchema } from '@/lib/validation'
import {
  canCreateClassAnnouncement,
  canPublishOfficialNotice,
  mergeNoticeConfig,
  type NoticeConfig,
  type NoticeKind,
  type NoticeStatus,
} from '@/lib/institutional-policy'

const validUuid = (v: string | null | undefined): v is string =>
  Boolean(v && uuidSchema.safeParse(v).success)

async function loadNoticeConfig(
  client: NonNullable<Awaited<ReturnType<typeof getAuthorizedContext>>>['client'],
  institutionId: string
): Promise<NoticeConfig> {
  const { data } = await client
    .from('institution_settings')
    .select('notice_config')
    .eq('institution_id', institutionId)
    .maybeSingle()
  return mergeNoticeConfig((data?.notice_config ?? null) as Partial<NoticeConfig> | null)
}

function parseTimestamp(raw: string | null | undefined): string | null {
  if (!raw) return null
  const ms = Date.parse(raw)
  if (Number.isNaN(ms)) return null
  return new Date(ms).toISOString()
}

export type NoticeAttachmentDetail = {
  id: string
  original_name: string
  mime_type: string
  size_bytes: number
  created_at: string
}

export async function getNoticeAttachmentsMeta(
  institutionId: string,
  fileIds: string[]
): Promise<{ error?: string; files: NoticeAttachmentDetail[] }> {
  const ctx = await getAuthorizedContext(institutionId)
  if (!ctx) return { error: 'Authentication required.', files: [] }

  const cleanIds = fileIds.filter(id => validUuid(id)).slice(0, 20)
  if (cleanIds.length === 0) return { files: [] }

  const { data, error } = await ctx.client
    .from('file_attachments')
    .select('id, original_name, mime_type, size_bytes, created_at')
    .eq('institution_id', institutionId)
    .in('id', cleanIds)
    .is('deleted_at', null)

  if (error) return { error: 'Could not load attachment details.', files: [] }
  return { files: (data ?? []) as NoticeAttachmentDetail[] }
}

export async function getNoticeVersions(
  institutionId: string,
  noticeId: string
): Promise<{
  error?: string
  versions: {
    id: string
    version_number: number
    title: string
    body: string
    category: string
    priority: string
    status: string
    change_summary: string | null
    edited_by: string | null
    created_at: string
  }[]
}> {
  const ctx = await getAuthorizedContext(institutionId)
  if (!ctx || !validUuid(noticeId)) return { error: 'Unauthorized.', versions: [] }

  const { data, error } = await ctx.client
    .from('notice_versions')
    .select('id, version_number, title, body, category, priority, status, change_summary, edited_by, created_at')
    .eq('institution_id', institutionId)
    .eq('notice_id', noticeId)
    .order('version_number', { ascending: false })
    .limit(20)

  if (error) return { error: 'Could not load version history.', versions: [] }
  return { versions: data ?? [] }
}

export async function getNoticeAcknowledgementReport(
  institutionId: string,
  noticeId: string,
  filters?: { classId?: string; sectionId?: string; audience?: string }
): Promise<{
  error?: string
  totalEligible: number
  acknowledgedCount: number
  readOnlyCount: number
  pendingCount: number
  entries: {
    userId: string
    name: string
    role: string
    className: string | null
    status: 'acknowledged' | 'read' | 'pending'
    readAt: string | null
    acknowledgedAt: string | null
  }[]
}> {
  const ctx = await getAuthorizedContext(institutionId)
  const empty = { totalEligible: 0, acknowledgedCount: 0, readOnlyCount: 0, pendingCount: 0, entries: [] }
  if (!ctx || !validUuid(noticeId)) return { error: 'Unauthorized.', ...empty }

  const noticeCfg = await loadNoticeConfig(ctx.client, institutionId)
  if (!canPublishOfficialNotice(ctx.role, noticeCfg) && ctx.role !== 'academic_coordinator' && ctx.role !== 'teacher') {
    return { error: 'Administrator or publisher access required to view acknowledgement reports.', ...empty }
  }

  const [{ data: notice }, { data: reads }] = await Promise.all([
    ctx.client
      .from('notices')
      .select('id, target_audience, target_audiences, target_class_id, target_section_id, created_by')
      .eq('institution_id', institutionId)
      .eq('id', noticeId)
      .maybeSingle(),
    ctx.client
      .from('notice_reads')
      .select('user_id, read_at, acknowledged_at')
      .eq('institution_id', institutionId)
      .eq('notice_id', noticeId),
  ])

  if (!notice) return { error: 'Notice not found.', ...empty }
  if (!canPublishOfficialNotice(ctx.role, noticeCfg) && notice.created_by !== ctx.userId) {
    return { error: 'You can only inspect acknowledgement reports for notices you authored.', ...empty }
  }

  const readByUser = new Map<string, { read_at: string; acknowledged_at: string | null }>()
  for (const r of reads ?? []) {
    readByUser.set(r.user_id, { read_at: r.read_at, acknowledged_at: r.acknowledged_at ?? null })
  }

  // Load memberships/profiles/students to build accurate eligible list
  const { createSupabaseAdminClient } = await import('@/lib/supabase/admin')
  const admin = createSupabaseAdminClient()
  const db = admin ?? ctx.client

  const [{ data: mems }, { data: profiles }, { data: students }, { data: classes }, { data: guardianLinks }, { data: guardians }] =
    await Promise.all([
      db.from('institution_memberships').select('user_id, role').eq('institution_id', institutionId).eq('active', true).limit(1000),
      db.from('user_profiles').select('user_id, full_name, email').eq('institution_id', institutionId).limit(1000),
      ctx.client.from('students').select('id, user_id, full_name, class_id, section_id').eq('institution_id', institutionId).is('archived_at', null).limit(1000),
      ctx.client.from('classes').select('id, name').eq('institution_id', institutionId),
      ctx.client.from('student_guardians').select('student_id, guardian_id, verified_at, revoked_at').eq('institution_id', institutionId).not('verified_at', 'is', null).is('revoked_at', null),
      ctx.client.from('guardians').select('id, user_id, full_name').eq('institution_id', institutionId).not('user_id', 'is', null),
    ])

  const profileMap = new Map((profiles ?? []).map(p => [p.user_id, p.full_name || p.email || p.user_id.slice(0, 8)]))
  const classMap = new Map((classes ?? []).map(c => [c.id, c.name]))
  const studentByUser = new Map((students ?? []).filter(s => s.user_id).map(s => [s.user_id!, s]))
  const studentById = new Map((students ?? []).map(s => [s.id, s]))
  const guardianByUser = new Map((guardians ?? []).filter(g => g.user_id).map(g => [g.user_id!, g]))

  const audiences =
    Array.isArray(notice.target_audiences) && notice.target_audiences.length > 0
      ? notice.target_audiences.map((a: string) => a.toLowerCase())
      : [(notice.target_audience || 'all').toLowerCase()]

  const isAll = audiences.includes('all') || audiences.includes('all_users')
  const filterClassId = filters?.classId || notice.target_class_id || ''
  const filterSectionId = filters?.sectionId || notice.target_section_id || ''
  const filterAudience = (filters?.audience || '').toLowerCase()

  const entries: {
    userId: string
    name: string
    role: string
    className: string | null
    status: 'acknowledged' | 'read' | 'pending'
    readAt: string | null
    acknowledgedAt: string | null
  }[] = []

  const roleMatches = (role: string, targetList: string[]) => {
    if (targetList.includes('all') || targetList.includes('all_users')) return true
    if (role === 'student') return targetList.includes('students') || targetList.includes('student')
    if (role === 'parent') return targetList.includes('parents') || targetList.includes('parent')
    if (role === 'teacher') return targetList.includes('teachers') || targetList.includes('teacher') || targetList.includes('staff')
    if (role === 'accountant') return targetList.includes('accounts') || targetList.includes('staff')
    return targetList.includes('staff') || targetList.includes(role)
  }

  for (const m of mems ?? []) {
    if (m.role === 'super_admin') continue
    if (!isAll && !roleMatches(m.role, audiences)) continue
    if (filterAudience && !roleMatches(m.role, [filterAudience])) continue

    let className: string | null = null
    let stuClassId: string | null = null
    let stuSectionId: string | null = null
    let displayName = profileMap.get(m.user_id) || `${m.role} (${m.user_id.slice(0, 6)})`

    if (m.role === 'student') {
      const stu = studentByUser.get(m.user_id)
      if (stu) {
        displayName = stu.full_name
        stuClassId = stu.class_id
        stuSectionId = stu.section_id
        className = stu.class_id ? classMap.get(stu.class_id) ?? null : null
      }
    } else if (m.role === 'parent') {
      const grd = guardianByUser.get(m.user_id)
      if (grd) {
        displayName = grd.full_name
        const link = (guardianLinks ?? []).find(l => l.guardian_id === grd.id)
        const child = link ? studentById.get(link.student_id) : null
        if (child) {
          stuClassId = child.class_id
          stuSectionId = child.section_id
          className = child.class_id ? classMap.get(child.class_id) ?? null : null
        }
      }
    }

    if (filterClassId && stuClassId !== filterClassId) continue
    if (filterSectionId && stuSectionId !== filterSectionId) continue

    const read = readByUser.get(m.user_id)
    const status = read?.acknowledged_at ? 'acknowledged' : read?.read_at ? 'read' : 'pending'
    entries.push({
      userId: m.user_id,
      name: displayName,
      role: m.role,
      className,
      status,
      readAt: read?.read_at ?? null,
      acknowledgedAt: read?.acknowledged_at ?? null,
    })
  }

  const acknowledgedCount = entries.filter(e => e.status === 'acknowledged').length
  const readOnlyCount = entries.filter(e => e.status === 'read').length
  const pendingCount = entries.filter(e => e.status === 'pending').length

  return {
    totalEligible: entries.length,
    acknowledgedCount,
    readOnlyCount,
    pendingCount,
    entries: entries.sort((a, b) => a.status.localeCompare(b.status) || a.name.localeCompare(b.name)),
  }
}

export async function createOrSaveNotice(
  institutionId: string,
  form: FormData,
  existingNoticeId?: string | null
): Promise<{ error?: string; noticeId?: string; message?: string }> {
  const ctx = await getAuthorizedContext(institutionId)
  if (!ctx) return { error: 'Authentication and institution membership required.' }
  if (existingNoticeId && !validUuid(existingNoticeId)) return { error: 'Invalid notice identifier.' }

  const noticeConfig = await loadNoticeConfig(ctx.client, institutionId)

  const requestedKind = (cleanTextField(form, 'noticeKind', 24) || 'official') as NoticeKind
  const noticeKind: NoticeKind = requestedKind === 'class_announcement' ? 'class_announcement' : 'official'

  // Strict server-side publishing permission enforcement (Part 5D)
  if (noticeKind === 'official') {
    if (!canPublishOfficialNotice(ctx.role, noticeConfig)) {
      return {
        error:
          'Only authorized institutional administrators may create or publish official institutional notices. Teachers may publish Class Announcements instead.',
      }
    }
  } else {
    if (!canCreateClassAnnouncement(ctx.role, noticeConfig)) {
      return { error: 'Your role is not authorized to publish class announcements.' }
    }
  }

  const title = cleanTextField(form, 'title', 180, true)
  const rawBody = form.get('body')
  const body = typeof rawBody === 'string' ? sanitizePlainText(rawBody).slice(0, 12000) : ''
  const category = cleanTextField(form, 'category', 24, true) || 'general'
  const priority = cleanTextField(form, 'priority', 20, true) || 'normal'
  const requestedStatus = (cleanTextField(form, 'status', 20) || 'published') as NoticeStatus
  const changeSummary = cleanTextField(form, 'changeSummary', 240)

  const validCategories = ['academic', 'exam', 'finance', 'admissions', 'staff', 'administration', 'general', 'emergency', 'event']
  const validPriorities = ['normal', 'important', 'urgent']
  const validStatuses: NoticeStatus[] = ['draft', 'in_review', 'published', 'expired', 'archived']

  const audiencesRaw = form.getAll('audiences').map(v => String(v).trim().toLowerCase()).filter(Boolean)
  const singleAudience = cleanTextField(form, 'audience', 40)?.toLowerCase() || ''
  const targetAudiences = Array.from(new Set(audiencesRaw.length > 0 ? audiencesRaw : singleAudience ? [singleAudience] : ['all']))
  const primaryAudience = targetAudiences[0] || 'all'

  const departmentId = cleanTextField(form, 'departmentId', 36)
  const academicYearId = cleanTextField(form, 'academicYearId', 36)
  const semesterId = cleanTextField(form, 'semesterId', 36)
  const targetClassId = cleanTextField(form, 'targetClassId', 36)
  const targetSectionId = cleanTextField(form, 'targetSectionId', 36)
  const targetGroupId = cleanTextField(form, 'targetGroupId', 36)
  const publishAt = parseTimestamp(cleanTextField(form, 'publishAt', 40)) || new Date().toISOString()
  const effectiveAt = parseTimestamp(cleanTextField(form, 'effectiveAt', 40))
  const expiresAt = parseTimestamp(cleanTextField(form, 'expiresAt', 40))
  const requireAcknowledgement = form.get('requireAcknowledgement') === 'on'

  const rawAttachments = form.getAll('attachmentFileIds').map(v => String(v).trim())
  const attachmentFileIds = Array.from(new Set(rawAttachments.filter(id => validUuid(id)))).slice(0, 15)

  if (
    !title ||
    (!body && attachmentFileIds.length === 0) ||
    !validCategories.includes(category) ||
    !validPriorities.includes(priority)
  ) {
    return {
      error: 'Provide a notice title, valid category/priority, and either written content or an attached official document/image.',
    }
  }

  let status: NoticeStatus = validStatuses.includes(requestedStatus) ? requestedStatus : 'published'
  // If institution requires approval and caller is not admin/super_admin, route publish attempts to in_review
  if (
    noticeKind === 'official' &&
    status === 'published' &&
    noticeConfig.require_approval &&
    !['admin', 'super_admin', 'principal'].includes(ctx.role)
  ) {
    status = 'in_review'
  }

  if (expiresAt && Date.parse(expiresAt) < Date.parse(publishAt)) {
    return { error: 'Expiry date must be after the publication date.' }
  }

  const nowIso = new Date().toISOString()
  const effectiveBody = body || 'Please review the attached official notice document(s).'

  const basePayload = {
    institution_id: institutionId,
    title,
    body: effectiveBody,
    category,
    priority,
    target_audience: primaryAudience,
    status,
    target_class_id: targetClassId && validUuid(targetClassId) ? targetClassId : null,
    target_section_id: targetSectionId && validUuid(targetSectionId) ? targetSectionId : null,
    target_group_id: targetGroupId && validUuid(targetGroupId) ? targetGroupId : null,
    publish_at: publishAt,
    expires_at: expiresAt,
    attachment_file_ids: attachmentFileIds,
  }

  const extendedPayload = {
    ...basePayload,
    notice_kind: noticeKind,
    target_audiences: targetAudiences,
    department_id: departmentId && validUuid(departmentId) ? departmentId : null,
    academic_year_id: academicYearId && validUuid(academicYearId) ? academicYearId : null,
    semester_id: semesterId && validUuid(semesterId) ? semesterId : null,
    effective_at: effectiveAt,
    require_acknowledgement: requireAcknowledgement,
    updated_by: ctx.userId,
    updated_at: nowIso,
    ...(status === 'published' && ['admin', 'super_admin', 'principal'].includes(ctx.role)
      ? { approved_by: ctx.userId, approved_at: nowIso }
      : {}),
  }

  let savedId = existingNoticeId ?? null
  let nextVersion = 1

  if (existingNoticeId) {
    const { data: prev } = await ctx.client
      .from('notices')
      .select('id, version_number, title, body, category, priority, target_audience, target_audiences, status, attachment_file_ids, notice_kind, created_by')
      .eq('institution_id', institutionId)
      .eq('id', existingNoticeId)
      .maybeSingle()

    if (!prev) return { error: 'Notice not found or access denied.' }
    if (prev.notice_kind === 'official' && !canPublishOfficialNotice(ctx.role, noticeConfig)) {
      return { error: 'Unauthorized to edit official institutional notices.' }
    }
    if (prev.notice_kind === 'class_announcement' && prev.created_by !== ctx.userId && !['admin', 'super_admin', 'principal', 'academic_coordinator'].includes(ctx.role)) {
      return { error: 'You can only edit your own class announcements.' }
    }

    nextVersion = (Number(prev.version_number) || 1) + 1

    // Preserve immutable history before updating
    await ctx.client.from('notice_versions').insert({
      institution_id: institutionId,
      notice_id: existingNoticeId,
      version_number: Number(prev.version_number) || 1,
      title: prev.title,
      body: prev.body,
      category: prev.category,
      priority: prev.priority,
      target_audience: prev.target_audience,
      target_audiences: prev.target_audiences ?? [prev.target_audience],
      status: prev.status,
      attachment_file_ids: prev.attachment_file_ids ?? [],
      edited_by: ctx.userId,
      change_summary: changeSummary || 'Updated notice content',
    })

    let updRes = await ctx.client
      .from('notices')
      .update({ ...extendedPayload, version_number: nextVersion })
      .eq('institution_id', institutionId)
      .eq('id', existingNoticeId)
      .select('id')
      .single()

    if (updRes.error && (updRes.error.code === '42703' || updRes.error.code === 'PGRST204')) {
      updRes = await ctx.client
        .from('notices')
        .update(basePayload)
        .eq('institution_id', institutionId)
        .eq('id', existingNoticeId)
        .select('id')
        .single()
    }

    if (updRes.error || !updRes.data) {
      return { error: updRes.error?.message || 'Could not update notice.' }
    }
    savedId = updRes.data.id
  } else {
    let insRes = await ctx.client
      .from('notices')
      .insert({ ...extendedPayload, created_by: ctx.userId, version_number: 1 })
      .select('id')
      .single()

    if (insRes.error && (insRes.error.code === '42703' || insRes.error.code === 'PGRST204')) {
      insRes = await ctx.client
        .from('notices')
        .insert({ ...basePayload, created_by: ctx.userId })
        .select('id')
        .single()
    }

    if (insRes.error || !insRes.data) {
      return {
        error:
          insRes.error?.code === '42501'
            ? 'Permission denied: your account is not authorized to publish official institutional notices.'
            : insRes.error?.message || 'Notice could not be saved.',
      }
    }
    savedId = insRes.data.id

    // Record initial version snapshot (best effort if migration applied)
    await ctx.client.from('notice_versions').insert({
      institution_id: institutionId,
      notice_id: savedId,
      version_number: 1,
      title,
      body: effectiveBody,
      category,
      priority,
      target_audience: primaryAudience,
      target_audiences: targetAudiences,
      status,
      attachment_file_ids: attachmentFileIds,
      edited_by: ctx.userId,
      change_summary: 'Initial publication',
    })
  }

  // Link uploaded attachment metadata rows to this notice id
  if (savedId && attachmentFileIds.length > 0) {
    await ctx.client
      .from('file_attachments')
      .update({ entity_id: savedId })
      .eq('institution_id', institutionId)
      .in('id', attachmentFileIds)
  }

  // Dispatch in-app notifications to eligible recipients when published
  if (savedId && status === 'published') {
    const { createSupabaseAdminClient } = await import('@/lib/supabase/admin')
    const admin = createSupabaseAdminClient()
    if (admin) {
      const { data: mems } = await admin
        .from('institution_memberships')
        .select('user_id, role')
        .eq('institution_id', institutionId)
        .eq('active', true)
        .neq('user_id', ctx.userId)
        .limit(200)

      const isAll = targetAudiences.includes('all')
      for (const m of mems ?? []) {
        const match =
          isAll ||
          (m.role === 'student' && targetAudiences.includes('students')) ||
          (m.role === 'parent' && targetAudiences.includes('parents')) ||
          (m.role === 'teacher' && (targetAudiences.includes('teachers') || targetAudiences.includes('staff'))) ||
          (m.role === 'accountant' && (targetAudiences.includes('accounts') || targetAudiences.includes('staff'))) ||
          targetAudiences.includes('staff')
        if (!match) continue
        await dispatchNotification(admin, {
          institutionId,
          recipientUserId: m.user_id,
          eventType: 'notice_published',
          title: `${priority === 'urgent' ? '[URGENT] ' : ''}${title}`,
          body: effectiveBody.slice(0, 120),
          linkModule: 'Notices',
          linkEntityId: savedId,
          dedupKey: `notice:${savedId}:v${nextVersion}:${m.user_id}`,
        })
      }
    }
  }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Notices',
    actionName: existingNoticeId
      ? 'NOTICE_UPDATED'
      : status === 'published'
        ? 'NOTICE_PUBLISHED'
        : 'NOTICE_CREATED',
    resourceType: 'notice',
    resourceId: savedId,
    metadata: { noticeKind, category, priority, targetAudiences, status, attachmentCount: attachmentFileIds.length, version: nextVersion },
    summary: `${existingNoticeId ? 'Updated' : status === 'published' ? 'Published' : 'Saved'} ${noticeKind === 'official' ? 'official notice' : 'class announcement'} "${title}"`,
  })

  revalidatePath('/')
  return {
    noticeId: savedId ?? undefined,
    message:
      status === 'in_review'
        ? 'Notice submitted for administrator approval.'
        : status === 'draft'
          ? 'Draft saved securely.'
          : existingNoticeId
            ? `Notice updated (version ${nextVersion}).`
            : noticeKind === 'official'
              ? 'Official notice published.'
              : 'Class announcement published.',
  }
}

export async function transitionNoticeStatus(
  institutionId: string,
  noticeId: string,
  targetStatus: 'in_review' | 'published' | 'archived'
): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId)
  if (!ctx || !validUuid(noticeId)) return { error: 'Unauthorized.' }

  const noticeConfig = await loadNoticeConfig(ctx.client, institutionId)
  if (!canPublishOfficialNotice(ctx.role, noticeConfig)) {
    return { error: 'Only authorized institutional administrators may approve, publish, or archive official notices.' }
  }

  const nowIso = new Date().toISOString()
  const patch: Record<string, unknown> = {
    status: targetStatus,
    updated_by: ctx.userId,
    updated_at: nowIso,
  }
  if (targetStatus === 'published') {
    patch.approved_by = ctx.userId
    patch.approved_at = nowIso
    patch.publish_at = nowIso
  }
  if (targetStatus === 'archived') {
    patch.archived_by = ctx.userId
    patch.archived_at = nowIso
  }

  const { error } = await ctx.client
    .from('notices')
    .update(patch)
    .eq('institution_id', institutionId)
    .eq('id', noticeId)

  if (error) return { error: error.message || 'Could not update notice status.' }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Notices',
    actionName: targetStatus === 'archived' ? 'NOTICE_ARCHIVED' : targetStatus === 'published' ? 'NOTICE_PUBLISHED' : 'NOTICE_REVIEW_REQUESTED',
    resourceType: 'notice',
    resourceId: noticeId,
    summary: `Transitioned notice status to ${targetStatus}`,
  })

  revalidatePath('/')
  return {}
}

export async function acknowledgeNotice(
  institutionId: string,
  noticeId: string
): Promise<{ error?: string; alreadyAcknowledged?: boolean }> {
  const ctx = await getAuthorizedContext(institutionId)
  if (!ctx || !validUuid(noticeId)) return { error: 'Unauthorized.' }

  const { data: existing } = await ctx.client
    .from('notice_reads')
    .select('read_at, acknowledged_at')
    .eq('institution_id', institutionId)
    .eq('notice_id', noticeId)
    .eq('user_id', ctx.userId)
    .maybeSingle()

  if (existing?.acknowledged_at) {
    return { alreadyAcknowledged: true }
  }

  const nowIso = new Date().toISOString()
  let { error } = await ctx.client.from('notice_reads').upsert(
    {
      institution_id: institutionId,
      notice_id: noticeId,
      user_id: ctx.userId,
      read_at: existing?.read_at ?? nowIso,
      acknowledged_at: nowIso,
    },
    { onConflict: 'notice_id,user_id' }
  )

  if (error && (error.code === '42703' || error.code === 'PGRST204')) {
    const retry = await ctx.client.from('notice_reads').upsert(
      {
        institution_id: institutionId,
        notice_id: noticeId,
        user_id: ctx.userId,
        read_at: nowIso,
      },
      { onConflict: 'notice_id,user_id' }
    )
    error = retry.error
  }

  if (error) return { error: 'Could not record acknowledgement.' }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Notices',
    actionName: 'NOTICE_ACKNOWLEDGED',
    resourceType: 'notice',
    resourceId: noticeId,
    summary: 'Explicitly acknowledged official notice',
  })

  revalidatePath('/')
  return {}
}
