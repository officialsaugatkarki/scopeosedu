'use server'

import { revalidatePath } from 'next/cache'
import { getAuthorizedContext } from '@/lib/auth-context'
import { recordAuditLog } from '@/lib/audit'
import { dispatchNotification } from '@/lib/notifications'
import { cleanTextField, dateSchema, sanitizePlainText, timeSchema, uuidSchema } from '@/lib/validation'
import { summarizeLiveAttendance } from '@/lib/live/attendance'
import { issueLiveClassroomToken, type LiveProviderKind } from '@/lib/live/providers'

const validUuid = (v: string | null | undefined): v is string => Boolean(v && uuidSchema.safeParse(v).success)

function dbErr(err: { code?: string; message?: string } | null | undefined, fallback: string): string {
  if (!err) return fallback
  if (err.code === '42P01' || err.code === '42703' || err.code === 'PGRST204') {
    return `${fallback} Apply pending Supabase migration 202612200002 to enable ScopeOS Live.`
  }
  return err.message ? `${fallback} (${err.message.slice(0, 140)})` : fallback
}

function generateMeetingCode(): string {
  const raw = crypto.randomUUID().replace(/-/g, '').slice(0, 9).toUpperCase()
  return `${raw.slice(0, 3)}-${raw.slice(3, 6)}-${raw.slice(6, 9)}`
}

export async function scheduleLiveClass(
  institutionId: string,
  form: FormData
): Promise<{ error?: string; liveClassId?: string; meetingCode?: string }> {
  const ctx = await getAuthorizedContext(institutionId)
  if (!ctx || !['super_admin', 'admin', 'principal', 'academic_coordinator', 'teacher'].includes(ctx.role)) {
    return { error: 'Teacher or academic administrator access is required to schedule live classes.' }
  }

  const title = cleanTextField(form, 'title', 160, true)
  const description = cleanTextField(form, 'description', 600)
  const subjectId = cleanTextField(form, 'subjectId', 36)
  const classId = cleanTextField(form, 'classId', 36)
  const sectionId = cleanTextField(form, 'sectionId', 36)
  const academicYearId = cleanTextField(form, 'academicYearId', 36)
  const semesterId = cleanTextField(form, 'semesterId', 36)
  const scheduledDate = cleanTextField(form, 'scheduledDate', 10, true)
  const startsAt = cleanTextField(form, 'startsAt', 8, true)
  const endsAt = cleanTextField(form, 'endsAt', 8, true)
  const timezone = cleanTextField(form, 'timezone', 60) || 'UTC'
  const provider = (cleanTextField(form, 'provider', 24) || 'livekit') as LiveProviderKind
  const waitingRoom = form.get('waitingRoom') !== 'off'
  const recordingEnabled = form.get('recordingEnabled') === 'on'
  const minAttendancePct = Math.max(10, Math.min(100, Number(form.get('minAttendancePct') || 70)))

  if (
    !title ||
    !scheduledDate ||
    !dateSchema.safeParse(scheduledDate).success ||
    !startsAt ||
    !endsAt ||
    !timeSchema.safeParse(startsAt).success ||
    !timeSchema.safeParse(endsAt).success ||
    endsAt <= startsAt
  ) {
    return { error: 'Provide a valid class title, date, and start/end time range.' }
  }

  const meetingCode = generateMeetingCode()
  const roomName = `scopeos-${institutionId.slice(0, 8)}-${meetingCode.toLowerCase()}`

  const { data: staffRow } = await ctx.client
    .from('institution_staff')
    .select('id')
    .eq('institution_id', institutionId)
    .eq('user_id', ctx.userId)
    .maybeSingle()

  const { data: created, error } = await ctx.client
    .from('live_classes')
    .insert({
      institution_id: institutionId,
      title,
      description: description || null,
      subject_id: validUuid(subjectId) ? subjectId : null,
      class_id: validUuid(classId) ? classId : null,
      section_id: validUuid(sectionId) ? sectionId : null,
      academic_year_id: validUuid(academicYearId) ? academicYearId : null,
      semester_id: validUuid(semesterId) ? semesterId : null,
      host_user_id: ctx.userId,
      host_staff_id: staffRow?.id ?? null,
      meeting_code: meetingCode,
      provider: ['livekit', 'jitsi', 'custom_webrtc'].includes(provider) ? provider : 'livekit',
      provider_room_name: roomName,
      scheduled_date: scheduledDate,
      starts_at: startsAt,
      ends_at: endsAt,
      timezone,
      status: 'scheduled',
      waiting_room_enabled: waitingRoom,
      recording_enabled: recordingEnabled,
      min_attendance_pct: minAttendancePct,
    })
    .select('id')
    .single()

  if (error || !created) return { error: dbErr(error, 'Could not schedule live class.') }

  // Notify eligible students & verified parents (schedule notification only — parents do not auto-join)
  if (validUuid(classId)) {
    let stuQ = ctx.client
      .from('students')
      .select('id, user_id')
      .eq('institution_id', institutionId)
      .eq('class_id', classId)
      .eq('active', true)
      .is('archived_at', null)
      .limit(300)
    if (validUuid(sectionId)) stuQ = stuQ.eq('section_id', sectionId)
    const { data: eligibleStudents } = await stuQ

    for (const s of eligibleStudents ?? []) {
      if (s.user_id) {
        await dispatchNotification(ctx.client, {
          institutionId,
          recipientUserId: s.user_id,
          eventType: 'live_class_scheduled',
          title: `Live Class: ${title}`,
          body: `Scheduled on ${scheduledDate} (${startsAt}–${endsAt} ${timezone}).`,
          linkModule: 'Live Classes',
          linkEntityId: created.id,
          dedupKey: `lc_sched:${created.id}:${s.user_id}`,
        })
      }
    }
  }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'ScopeOSLive',
    actionName: 'LIVE_CLASS_SCHEDULED',
    resourceType: 'live_class',
    resourceId: created.id,
    metadata: { meetingCode, provider, classId, scheduledDate, startsAt, endsAt },
    summary: `Scheduled live class "${title}" (${meetingCode})`,
  })

  revalidatePath('/')
  return { liveClassId: created.id, meetingCode }
}

export async function updateLiveClassStatus(
  institutionId: string,
  liveClassId: string,
  action: 'start' | 'end' | 'cancel' | 'lock' | 'unlock'
): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId)
  if (!ctx || !validUuid(liveClassId)) return { error: 'Unauthorized.' }

  const { data: lc } = await ctx.client
    .from('live_classes')
    .select('id, title, host_user_id, status, class_id, section_id')
    .eq('institution_id', institutionId)
    .eq('id', liveClassId)
    .maybeSingle()

  if (!lc) return { error: 'Live class not found.' }
  const isHostOrAdmin =
    lc.host_user_id === ctx.userId ||
    ['super_admin', 'admin', 'principal', 'academic_coordinator'].includes(ctx.role)
  if (!isHostOrAdmin) return { error: 'Only the host teacher or administrator can control this session.' }

  const nowIso = new Date().toISOString()
  const patch: Record<string, unknown> = { updated_at: nowIso }
  if (action === 'start') {
    patch.status = 'live'
    patch.started_at = nowIso
  } else if (action === 'end') {
    patch.status = 'ended'
    patch.ended_at = nowIso
    // Close any open attendance sessions
    await ctx.client
      .from('live_class_attendance_sessions')
      .update({ left_at: nowIso })
      .eq('live_class_id', liveClassId)
      .is('left_at', null)
  } else if (action === 'cancel') {
    patch.status = 'cancelled'
  } else if (action === 'lock') {
    patch.is_locked = true
  } else if (action === 'unlock') {
    patch.is_locked = false
  }

  const { error } = await ctx.client
    .from('live_classes')
    .update(patch)
    .eq('institution_id', institutionId)
    .eq('id', liveClassId)

  if (error) return { error: dbErr(error, 'Could not update live class.') }

  if (action === 'start' && lc.class_id) {
    let stuQ = ctx.client
      .from('students')
      .select('user_id')
      .eq('institution_id', institutionId)
      .eq('class_id', lc.class_id)
      .eq('active', true)
      .not('user_id', 'is', null)
      .limit(300)
    if (lc.section_id) stuQ = stuQ.eq('section_id', lc.section_id)
    const { data: students } = await stuQ
    for (const s of students ?? []) {
      if (s.user_id) {
        await dispatchNotification(ctx.client, {
          institutionId,
          recipientUserId: s.user_id,
          eventType: 'live_class_started',
          title: `Live Now: ${lc.title}`,
          body: 'Your teacher has started this class. Join from ScopeOS Live.',
          linkModule: 'Live Classes',
          linkEntityId: liveClassId,
          dedupKey: `lc_live:${liveClassId}:${s.user_id}`,
        })
      }
    }
  }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'ScopeOSLive',
    actionName: `LIVE_CLASS_${action.toUpperCase()}`,
    resourceType: 'live_class',
    resourceId: liveClassId,
    summary: `${action.toUpperCase()} live class "${lc.title}"`,
  })

  revalidatePath('/')
  return {}
}

export async function joinLiveClassSession(
  institutionId: string,
  liveClassId: string
): Promise<{
  error?: string
  admissionStatus?: 'waiting' | 'admitted'
  sessionTokenInfo?: ReturnType<typeof issueLiveClassroomToken>
  attendanceSessionId?: string
}> {
  const ctx = await getAuthorizedContext(institutionId)
  if (!ctx || !validUuid(liveClassId)) return { error: 'Authentication required.' }

  // Parents receive schedule notifications but must NOT automatically join student live classrooms
  if (ctx.role === 'parent') {
    return { error: 'Parents can view live class schedules and notifications, but cannot join student classroom sessions directly.' }
  }

  const { data: lc } = await ctx.client
    .from('live_classes')
    .select('*')
    .eq('institution_id', institutionId)
    .eq('id', liveClassId)
    .maybeSingle()

  if (!lc) return { error: 'Live class not found or you are not enrolled in this class.' }
  if (lc.status === 'cancelled' || lc.status === 'ended') {
    return { error: `This live class has ${lc.status}.` }
  }

  const isHost =
    lc.host_user_id === ctx.userId ||
    ['super_admin', 'admin', 'principal', 'academic_coordinator'].includes(ctx.role)

  if (lc.is_locked && !isHost) {
    return { error: 'The host teacher has locked this classroom meeting.' }
  }

  let studentId: string | null = null
  let displayName = ctx.email || 'Participant'
  if (ctx.role === 'student') {
    const { data: stu } = await ctx.client
      .from('students')
      .select('id, full_name')
      .eq('institution_id', institutionId)
      .eq('user_id', ctx.userId)
      .maybeSingle()
    if (!stu) return { error: 'Active student profile required to join live classes.' }
    studentId = stu.id
    displayName = stu.full_name
  } else {
    const { data: profile } = await ctx.client
      .from('user_profiles')
      .select('full_name')
      .eq('user_id', ctx.userId)
      .maybeSingle()
    if (profile?.full_name) displayName = profile.full_name
  }

  const admissionStatus: 'waiting' | 'admitted' =
    isHost || !lc.waiting_room_enabled ? 'admitted' : 'waiting'
  const nowIso = new Date().toISOString()

  await ctx.client.from('live_class_participants').upsert(
    {
      institution_id: institutionId,
      live_class_id: liveClassId,
      user_id: ctx.userId,
      student_id: studentId,
      display_name: displayName,
      participant_role: isHost ? 'host' : 'student',
      admission_status: admissionStatus,
      joined_at: admissionStatus === 'admitted' ? nowIso : null,
      last_seen_at: nowIso,
    },
    { onConflict: 'live_class_id,user_id' }
  )

  let attendanceSessionId: string | undefined
  if (admissionStatus === 'admitted') {
    const { data: sess } = await ctx.client
      .from('live_class_attendance_sessions')
      .insert({
        institution_id: institutionId,
        live_class_id: liveClassId,
        user_id: ctx.userId,
        student_id: studentId,
        joined_at: nowIso,
      })
      .select('id')
      .single()
    attendanceSessionId = sess?.id
  }

  const sessionTokenInfo =
    admissionStatus === 'admitted'
      ? issueLiveClassroomToken({
          provider: lc.provider as LiveProviderKind,
          roomName: lc.provider_room_name,
          identity: ctx.userId,
          displayName,
          isHost,
        })
      : undefined

  return { admissionStatus, sessionTokenInfo, attendanceSessionId }
}

export async function leaveLiveClassSession(
  institutionId: string,
  liveClassId: string
): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId)
  if (!ctx || !validUuid(liveClassId)) return { error: 'Unauthorized.' }

  const nowIso = new Date().toISOString()
  await ctx.client
    .from('live_class_participants')
    .update({ admission_status: 'left', left_at: nowIso, last_seen_at: nowIso })
    .eq('live_class_id', liveClassId)
    .eq('user_id', ctx.userId)

  await ctx.client
    .from('live_class_attendance_sessions')
    .update({ left_at: nowIso })
    .eq('live_class_id', liveClassId)
    .eq('user_id', ctx.userId)
    .is('left_at', null)

  return {}
}

export async function controlLiveParticipant(
  institutionId: string,
  liveClassId: string,
  targetUserId: string,
  action: 'admit' | 'remove' | 'mute' | 'unmute' | 'lower_hand'
): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId)
  if (!ctx || !validUuid(liveClassId) || !validUuid(targetUserId)) return { error: 'Unauthorized.' }

  const patch: Record<string, unknown> = { last_seen_at: new Date().toISOString() }
  if (action === 'admit') {
    patch.admission_status = 'admitted'
    patch.joined_at = new Date().toISOString()
  } else if (action === 'remove') {
    patch.admission_status = 'removed'
    patch.left_at = new Date().toISOString()
  } else if (action === 'mute') {
    patch.is_muted = true
  } else if (action === 'unmute') {
    patch.is_muted = false
  } else if (action === 'lower_hand') {
    patch.hand_raised = false
  }

  const { error } = await ctx.client
    .from('live_class_participants')
    .update(patch)
    .eq('institution_id', institutionId)
    .eq('live_class_id', liveClassId)
    .eq('user_id', targetUserId)

  if (error) return { error: dbErr(error, 'Could not update participant.') }
  return {}
}

export async function toggleRaiseHand(
  institutionId: string,
  liveClassId: string,
  raised: boolean
): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId)
  if (!ctx || !validUuid(liveClassId)) return { error: 'Unauthorized.' }

  const { error } = await ctx.client
    .from('live_class_participants')
    .update({ hand_raised: raised, last_seen_at: new Date().toISOString() })
    .eq('live_class_id', liveClassId)
    .eq('user_id', ctx.userId)

  if (error) return { error: 'Could not update raise-hand state.' }
  return {}
}

export async function sendLiveClassMessage(
  institutionId: string,
  liveClassId: string,
  rawBody: string
): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId)
  if (!ctx || !validUuid(liveClassId) || ctx.role === 'parent') return { error: 'Unauthorized.' }

  const body = sanitizePlainText(rawBody).slice(0, 1000)
  if (!body) return { error: 'Message cannot be empty.' }

  const { data: profile } = await ctx.client
    .from('user_profiles')
    .select('full_name')
    .eq('user_id', ctx.userId)
    .maybeSingle()

  const { error } = await ctx.client.from('live_class_messages').insert({
    institution_id: institutionId,
    live_class_id: liveClassId,
    sender_user_id: ctx.userId,
    sender_name: profile?.full_name || ctx.email?.split('@')[0] || 'Participant',
    body,
  })

  if (error) return { error: dbErr(error, 'Could not send classroom message.') }
  return {}
}

export async function syncLiveClassAttendanceToRegister(
  institutionId: string,
  liveClassId: string
): Promise<{ error?: string; syncedCount?: number; summary?: ReturnType<typeof summarizeLiveAttendance> }> {
  const ctx = await getAuthorizedContext(institutionId)
  if (!ctx || !validUuid(liveClassId)) return { error: 'Unauthorized.' }
  if (!['super_admin', 'admin', 'principal', 'academic_coordinator', 'teacher'].includes(ctx.role)) {
    return { error: 'Only teachers or administrators can sync live attendance.' }
  }

  const [{ data: lc }, { data: sessions }] = await Promise.all([
    ctx.client.from('live_classes').select('*').eq('institution_id', institutionId).eq('id', liveClassId).maybeSingle(),
    ctx.client.from('live_class_attendance_sessions').select('user_id, student_id, joined_at, left_at').eq('live_class_id', liveClassId),
  ])

  if (!lc) return { error: 'Live class not found.' }

  const startMs = Date.parse(`${lc.scheduled_date}T${lc.starts_at}Z`)
  const endMs = Date.parse(`${lc.scheduled_date}T${lc.ends_at}Z`)
  const durationMinutes = Number.isNaN(startMs) || Number.isNaN(endMs) ? 60 : Math.max(15, (endMs - startMs) / 60000)

  const summary = summarizeLiveAttendance({
    sessions: sessions ?? [],
    scheduledDurationMinutes: durationMinutes,
    minAttendancePct: Number(lc.min_attendance_pct) || 70,
    classEndIso: lc.ended_at || new Date().toISOString(),
  })

  let syncedCount = 0
  for (const row of summary) {
    if (!row.studentId) continue
    const { error: attErr } = await ctx.client.from('attendance_records').upsert(
      {
        institution_id: institutionId,
        student_id: row.studentId,
        attendance_date: lc.scheduled_date,
        status: row.status,
        class_id: lc.class_id,
        section_id: lc.section_id,
        subject_id: lc.subject_id,
      },
      { onConflict: 'institution_id,student_id,attendance_date' }
    )
    if (!attErr) syncedCount++
  }

  await ctx.client
    .from('live_classes')
    .update({ attendance_synced_at: new Date().toISOString() })
    .eq('id', liveClassId)

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'ScopeOSLive',
    actionName: 'LIVE_ATTENDANCE_SYNCED',
    resourceType: 'live_class',
    resourceId: liveClassId,
    metadata: { syncedCount, thresholdPct: lc.min_attendance_pct },
    summary: `Synced live classroom attendance for ${syncedCount} student(s) (threshold ${lc.min_attendance_pct}%)`,
  })

  revalidatePath('/')
  return { syncedCount, summary }
}
