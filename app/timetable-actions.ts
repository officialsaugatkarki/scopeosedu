'use server'

import { revalidatePath } from 'next/cache'
import { getAuthorizedContext } from '@/lib/auth-context'
import { recordAuditLog } from '@/lib/audit'
import { cleanTextField, dateSchema, timeSchema, uuidSchema } from '@/lib/validation'

export async function createTimetableEvent(institutionId: string, form: FormData): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'timetable.manage')
  if (!ctx) return { error: 'Authorized academic staff access is required to manage schedules.' }

  const program = cleanTextField(form, 'program', 120, true)
  const subject = cleanTextField(form, 'subject', 120, true)
  const date = cleanTextField(form, 'date', 10, true)
  const start = cleanTextField(form, 'starts_at', 8, true)
  const end = cleanTextField(form, 'ends_at', 8, true)
  const room = cleanTextField(form, 'room', 80)
  const teacher = cleanTextField(form, 'teacher', 120)
  const type = cleanTextField(form, 'event_type', 20, true)
  const classId = cleanTextField(form, 'classId', 36)
  const sectionId = cleanTextField(form, 'sectionId', 36)
  const subjectId = cleanTextField(form, 'subjectId', 36)
  const teacherId = cleanTextField(form, 'teacherId', 36)
  const notes = cleanTextField(form, 'notes', 300)

  const eventTypes = ['class', 'lab', 'exam', 'break', 'meeting']
  if (
    !program ||
    !subject ||
    !date ||
    !dateSchema.safeParse(date).success ||
    !start ||
    !timeSchema.safeParse(start).success ||
    !end ||
    !timeSchema.safeParse(end).success ||
    end <= start ||
    !type ||
    !eventTypes.includes(type) ||
    [classId, sectionId, subjectId, teacherId].some(id => id && !uuidSchema.safeParse(id).success)
  ) {
    return { error: 'Check the event details, date, and time range.' }
  }

  const { data: eventId, error } = await ctx.client.rpc('create_timetable_event_v2', {
    p_institution: institutionId,
    p_program: program,
    p_subject: subject,
    p_event_date: date,
    p_starts_at: start,
    p_ends_at: end,
    p_room: room || null,
    p_teacher: teacher || null,
    p_event_type: type,
    p_class_id: classId || null,
    p_section_id: sectionId || null,
    p_subject_id: subjectId || null,
    p_teacher_id: teacherId || null,
    p_notes: notes || null,
  })

  if (error?.code === '23P01') {
    return { error: 'Schedule conflict: the teacher, classroom, or class cohort already has an overlapping event.' }
  }
  if (error) return { error: 'The event could not be saved. Please check your access and try again.' }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Timetable',
    actionName: 'TIMETABLE_EVENT_CREATED',
    resourceType: 'timetable_event',
    resourceId: typeof eventId === 'string' ? eventId : null,
    metadata: { program, subject, date, start, end, room, teacher },
    summary: `Scheduled ${type}: ${subject} (${program}) on ${date} ${start}-${end}`,
  })

  revalidatePath('/')
  return {}
}

export async function deleteTimetableEvent(institutionId: string, eventId: string): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'timetable.manage')
  if (!ctx || !uuidSchema.safeParse(eventId).success) {
    return { error: 'Authorized academic staff access is required.' }
  }

  const { error } = await ctx.client
    .from('timetable_events')
    .delete()
    .eq('institution_id', institutionId)
    .eq('id', eventId)

  if (error) return { error: 'Could not remove timetable event.' }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Timetable',
    actionName: 'TIMETABLE_EVENT_DELETED',
    resourceType: 'timetable_event',
    resourceId: eventId,
    summary: `Removed timetable event ${eventId}`,
  })

  revalidatePath('/')
  return {}
}
