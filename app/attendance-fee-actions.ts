'use server'

import { revalidatePath } from 'next/cache'
import { getAuthorizedContext } from '@/lib/auth-context'
import { recordAuditLog } from '@/lib/audit'
import { notifyVerifiedParentsOfStudent } from '@/lib/notifications'
import { cleanTextField, dateSchema, parsePaisa, uuidSchema } from '@/lib/validation'

export async function saveAttendance(institutionId: string, form: FormData): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'attendance.mark')
  if (!ctx) return { error: 'Attendance access is required.' }

  const student = cleanTextField(form, 'student', 36, true)
  const date = cleanTextField(form, 'date', 10, true)
  const status = cleanTextField(form, 'status', 20, true)
  const classId = cleanTextField(form, 'classId', 36)
  const sectionId = cleanTextField(form, 'sectionId', 36)
  const subjectId = cleanTextField(form, 'subjectId', 36)
  const reason = cleanTextField(form, 'reason', 250)

  if (
    !student ||
    !uuidSchema.safeParse(student).success ||
    !date ||
    !dateSchema.safeParse(date).success ||
    !status ||
    !['present', 'absent', 'late', 'excused'].includes(status)
  ) {
    return { error: 'Select a student, valid date and attendance status.' }
  }

  // Check if record already exists (correction audit)
  const { data: existing } = await ctx.client
    .from('attendance_records')
    .select('id, status')
    .eq('institution_id', institutionId)
    .eq('student_id', student)
    .eq('attendance_date', date)
    .maybeSingle()

  const { data: saved, error } = await ctx.client
    .from('attendance_records')
    .upsert(
      {
        institution_id: institutionId,
        student_id: student,
        attendance_date: date,
        status,
        class_id: classId && uuidSchema.safeParse(classId).success ? classId : null,
        section_id: sectionId && uuidSchema.safeParse(sectionId).success ? sectionId : null,
        subject_id: subjectId && uuidSchema.safeParse(subjectId).success ? subjectId : null,
        remarks: reason || null,
        recorded_by: existing ? undefined : ctx.userId,
        updated_by: ctx.userId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'institution_id,student_id,attendance_date' }
    )
    .select('id')
    .single()

  if (error || !saved) return { error: 'Attendance could not be saved. Check that the student is active and assigned.' }

  if (existing && existing.status !== status) {
    await ctx.client.from('attendance_correction_logs').insert({
      institution_id: institutionId,
      attendance_id: saved.id,
      student_id: student,
      attendance_date: date,
      previous_status: existing.status,
      new_status: status,
      reason: reason || 'Attendance register update',
      corrected_by: ctx.userId,
    })

    await recordAuditLog(ctx.client, {
      institutionId,
      actorUserId: ctx.userId,
      moduleName: 'Attendance',
      actionName: 'ATTENDANCE_CORRECTED',
      resourceType: 'attendance_record',
      resourceId: saved.id,
      metadata: { studentId: student, date, previousStatus: existing.status, newStatus: status },
      summary: `Corrected attendance for ${date} (${existing.status} -> ${status})`,
    })
  }

  // Notify verified parents once per student/date when absent
  if (status === 'absent') {
    const { data: stu } = await ctx.client
      .from('students')
      .select('full_name')
      .eq('id', student)
      .maybeSingle()
    await notifyVerifiedParentsOfStudent(ctx.client, {
      institutionId,
      studentId: student,
      eventType: 'attendance_absent',
      title: `Absence Alert: ${stu?.full_name || 'Student'}`,
      body: `${stu?.full_name || 'Your linked student'} was marked absent on ${date}.`,
      linkModule: 'Attendance',
      linkEntityId: saved.id,
      dedupPrefix: `absent:${student}:${date}`,
    })
  }

  revalidatePath('/')
  return {}
}

export async function saveBulkAttendance(
  institutionId: string,
  params: {
    date: string
    classId?: string | null
    sectionId?: string | null
    subjectId?: string | null
    entries: { studentId: string; status: 'present' | 'absent' | 'late' | 'excused' }[]
  }
): Promise<{ error?: string; count?: number }> {
  const ctx = await getAuthorizedContext(institutionId, 'attendance.mark')
  if (!ctx) return { error: 'Attendance access is required.' }
  if (!dateSchema.safeParse(params.date).success || !params.entries.length || params.entries.length > 500) {
    return { error: 'Provide a valid date and up to 500 student attendance entries.' }
  }

  const nowIso = new Date().toISOString()
  const rows = params.entries
    .filter(e => uuidSchema.safeParse(e.studentId).success && ['present', 'absent', 'late', 'excused'].includes(e.status))
    .map(e => ({
      institution_id: institutionId,
      student_id: e.studentId,
      attendance_date: params.date,
      status: e.status,
      class_id: params.classId && uuidSchema.safeParse(params.classId).success ? params.classId : null,
      section_id: params.sectionId && uuidSchema.safeParse(params.sectionId).success ? params.sectionId : null,
      subject_id: params.subjectId && uuidSchema.safeParse(params.subjectId).success ? params.subjectId : null,
      recorded_by: ctx.userId,
      updated_by: ctx.userId,
      updated_at: nowIso,
    }))

  const { error } = await ctx.client
    .from('attendance_records')
    .upsert(rows, { onConflict: 'institution_id,student_id,attendance_date' })

  if (error) return { error: 'Bulk attendance could not be saved. Verify student authorization.' }

  // Deduplicated absence notifications
  for (const entry of rows.filter(r => r.status === 'absent')) {
    const { data: stu } = await ctx.client.from('students').select('full_name').eq('id', entry.student_id).maybeSingle()
    await notifyVerifiedParentsOfStudent(ctx.client, {
      institutionId,
      studentId: entry.student_id,
      eventType: 'attendance_absent',
      title: `Absence Alert: ${stu?.full_name || 'Student'}`,
      body: `${stu?.full_name || 'Your linked student'} was marked absent on ${params.date}.`,
      linkModule: 'Attendance',
      dedupPrefix: `absent:${entry.student_id}:${params.date}`,
    })
  }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Attendance',
    actionName: 'BULK_ATTENDANCE_SUBMITTED',
    resourceType: 'attendance_batch',
    metadata: { date: params.date, count: rows.length },
    summary: `Submitted bulk attendance for ${rows.length} students on ${params.date}`,
  })

  revalidatePath('/')
  return { count: rows.length }
}

export async function createFeeCharge(institutionId: string, form: FormData): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'finance.fees.manage')
  if (!ctx) return { error: 'Accounts administrator access is required.' }

  const student = cleanTextField(form, 'student', 36, true)
  const description = cleanTextField(form, 'description', 150, true)
  const category = cleanTextField(form, 'category', 40, true)
  const due = cleanTextField(form, 'due', 10, true)
  const amount = parsePaisa(form.get('amount'))

  if (
    !student ||
    !uuidSchema.safeParse(student).success ||
    !description ||
    !category ||
    !due ||
    !dateSchema.safeParse(due).success ||
    amount === null
  ) {
    return { error: 'Check the student, fee details, amount and due date.' }
  }

  const { data: created, error } = await ctx.client
    .from('student_fee_charges')
    .insert({
      institution_id: institutionId,
      student_id: student,
      description,
      category,
      amount_paisa: amount,
      due_date: due,
      created_by: ctx.userId,
    })
    .select('id')
    .single()

  if (error || !created) return { error: 'The fee could not be assigned. Check that the student is active.' }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Accounts',
    actionName: 'FEE_CHARGE_CREATED',
    resourceType: 'student_fee_charge',
    resourceId: created.id,
    metadata: { studentId: student, amountPaisa: amount, category },
    summary: `Assigned fee charge (${description})`,
  })

  revalidatePath('/')
  return {}
}

export async function recordOfflinePayment(institutionId: string, form: FormData): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'finance.payments.record')
  if (!ctx) return { error: 'Accounts administrator access is required.' }

  const charge = cleanTextField(form, 'charge', 36, true)
  const method = cleanTextField(form, 'method', 30, true)
  const request = cleanTextField(form, 'request', 36, true)
  const amount = parsePaisa(form.get('amount'))

  if (
    !charge ||
    !uuidSchema.safeParse(charge).success ||
    !request ||
    !uuidSchema.safeParse(request).success ||
    !method ||
    !['cash', 'bank_transfer', 'qr', 'digital'].includes(method) ||
    amount === null
  ) {
    return { error: 'Check the payment details.' }
  }

  const { data: paymentId, error } = await ctx.client.rpc('record_offline_fee_payment', {
    p_institution: institutionId,
    p_charge: charge,
    p_amount: amount,
    p_method: method,
    p_request: request,
  })

  if (error) {
    return { error: 'The payment could not be recorded. Check that the amount does not exceed the remaining balance.' }
  }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Accounts',
    actionName: 'OFFLINE_PAYMENT_RECORDED',
    resourceType: 'student_fee_payment',
    resourceId: typeof paymentId === 'string' ? paymentId : charge,
    metadata: { chargeId: charge, amountPaisa: amount, method },
    summary: `Recorded offline fee payment (${method})`,
  })

  revalidatePath('/')
  return {}
}
