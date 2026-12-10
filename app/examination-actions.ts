'use server'

import { revalidatePath } from 'next/cache'
import { getAuthorizedContext } from '@/lib/auth-context'
import { recordAuditLog } from '@/lib/audit'
import { calculateGrade } from '@/lib/grading'
import { dispatchNotification, notifyVerifiedParentsOfStudent } from '@/lib/notifications'
import { cleanTextField, dateSchema, uuidSchema } from '@/lib/validation'

export async function createExamination(institutionId: string, form: FormData): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'exams.manage')
  if (!ctx) return { error: 'Academic administrator access is required.' }

  const title = cleanTextField(form, 'title', 150, true)
  const program = cleanTextField(form, 'program', 150, true)
  const subject = cleanTextField(form, 'subject', 150, true)
  const date = cleanTextField(form, 'date', 10, true)
  const maximum = cleanTextField(form, 'maximum', 6, true)
  const classId = cleanTextField(form, 'classId', 36)
  const sectionId = cleanTextField(form, 'sectionId', 36)
  const subjectId = cleanTextField(form, 'subjectId', 36)
  const academicSessionId = cleanTextField(form, 'academicSessionId', 36)
  const practicalMax = Number(form.get('practicalMax') || 0)
  const internalMax = Number(form.get('internalMax') || 0)
  const assignmentMax = Number(form.get('assignmentMax') || 0)
  const passMarks = Number(form.get('passMarks') || 40)

  if (
    !title ||
    !program ||
    !subject ||
    !date ||
    !dateSchema.safeParse(date).success ||
    !maximum ||
    !/^[1-9]\d{0,4}$/.test(maximum) ||
    Number(maximum) > 10000
  ) {
    return { error: 'Check the examination details and maximum marks.' }
  }

  const maxNum = Number(maximum)
  const theoryMax = Math.max(0, maxNum - practicalMax - internalMax - assignmentMax)

  const { data: students, error: studentError } = await ctx.client
    .from('students')
    .select('id')
    .eq('institution_id', institutionId)
    .eq('program', program)
    .eq('active', true)
    .limit(1)

  if (studentError || !students?.length) return { error: 'Select a program with active students.' }

  const { data: created, error } = await ctx.client
    .from('examinations')
    .insert({
      institution_id: institutionId,
      title,
      program,
      subject,
      exam_date: date,
      maximum_marks: maxNum,
      theory_max_marks: theoryMax,
      practical_max_marks: Math.max(0, practicalMax),
      internal_max_marks: Math.max(0, internalMax),
      assignment_max_marks: Math.max(0, assignmentMax),
      pass_marks: Math.max(0, Math.min(maxNum, passMarks)),
      class_id: classId && uuidSchema.safeParse(classId).success ? classId : null,
      section_id: sectionId && uuidSchema.safeParse(sectionId).success ? sectionId : null,
      subject_id: subjectId && uuidSchema.safeParse(subjectId).success ? subjectId : null,
      academic_session_id: academicSessionId && uuidSchema.safeParse(academicSessionId).success ? academicSessionId : null,
      created_by: ctx.userId,
    })
    .select('id')
    .single()

  if (error || !created) return { error: 'The examination could not be created.' }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Examinations',
    actionName: 'EXAMINATION_CREATED',
    resourceType: 'examination',
    resourceId: created.id,
    metadata: { title, program, subject, maximumMarks: maxNum },
    summary: `Scheduled examination ${title} (${subject})`,
  })

  revalidatePath('/')
  return {}
}

export async function saveExaminationMark(institutionId: string, form: FormData): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'exams.marks.enter')
  if (!ctx) return { error: 'Authorized teacher or academic administrator access is required.' }

  const examination = cleanTextField(form, 'examination', 36, true)
  const student = cleanTextField(form, 'student', 36, true)
  const marksRaw = cleanTextField(form, 'marks', 8)
  const theoryRaw = Number(form.get('theoryMarks') || 0)
  const practicalRaw = Number(form.get('practicalMarks') || 0)
  const internalRaw = Number(form.get('internalMarks') || 0)
  const assignmentRaw = Number(form.get('assignmentMarks') || 0)
  const attendanceRaw = Number(form.get('attendanceMarks') || 0)
  const remarks = cleanTextField(form, 'remarks', 300)

  if (!examination || !uuidSchema.safeParse(examination).success || !student || !uuidSchema.safeParse(student).success) {
    return { error: 'Select a valid examination and student.' }
  }

  const { data: exam } = await ctx.client
    .from('examinations')
    .select('id, maximum_marks, published_at, title, subject')
    .eq('institution_id', institutionId)
    .eq('id', examination)
    .maybeSingle()

  if (!exam) return { error: 'Examination not found.' }
  if (exam.published_at) return { error: 'Results are locked/published. Unpublish before making authorized corrections.' }

  const componentSum = theoryRaw + practicalRaw + internalRaw + assignmentRaw + attendanceRaw
  const totalMarks = marksRaw !== null && marksRaw !== '' ? Number(marksRaw) : componentSum

  if (!Number.isFinite(totalMarks) || totalMarks < 0 || totalMarks > exam.maximum_marks) {
    return { error: `Marks must be between 0 and ${exam.maximum_marks}.` }
  }

  const { data: scales } = await ctx.client
    .from('grading_scales')
    .select('*')
    .eq('institution_id', institutionId)

  const pct = exam.maximum_marks > 0 ? (totalMarks / exam.maximum_marks) * 100 : 0
  const grade = calculateGrade(pct, (scales ?? []) as never[])

  const { error } = await ctx.client.from('examination_marks').upsert(
    {
      institution_id: institutionId,
      examination_id: examination,
      student_id: student,
      marks: totalMarks,
      theory_marks: theoryRaw > 0 ? theoryRaw : totalMarks,
      practical_marks: practicalRaw,
      internal_marks: internalRaw,
      assignment_marks: assignmentRaw,
      attendance_marks: attendanceRaw,
      grade_label: grade.gradeLabel,
      grade_point: grade.gradePoint,
      remarks: remarks || null,
      recorded_by: ctx.userId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'examination_id,student_id' }
  )

  if (error) return { error: 'The mark could not be saved. Verify student eligibility and maximum marks.' }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Examinations',
    actionName: 'EXAM_MARK_RECORDED',
    resourceType: 'examination_mark',
    resourceId: `${examination}:${student}`,
    metadata: { totalMarks, grade: grade.gradeLabel },
    summary: `Recorded ${totalMarks}/${exam.maximum_marks} (${grade.gradeLabel}) in ${exam.subject}`,
  })

  revalidatePath('/')
  return {}
}

export async function publishExamination(institutionId: string, examId: string): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'exams.publish')
  if (!ctx || !uuidSchema.safeParse(examId).success) return { error: 'Academic administrator access is required.' }

  const { error } = await ctx.client.rpc('publish_examination', {
    p_institution: institutionId,
    p_exam: examId,
  })
  if (error) return { error: 'The results could not be published. Add at least one mark and try again.' }

  const { data: exam } = await ctx.client
    .from('examinations')
    .select('title, subject')
    .eq('id', examId)
    .maybeSingle()

  const { data: markedStudents } = await ctx.client
    .from('examination_marks')
    .select('student_id, students(user_id, full_name)')
    .eq('institution_id', institutionId)
    .eq('examination_id', examId)

  for (const row of (markedStudents ?? []) as unknown as {
    student_id: string
    students: { user_id: string | null; full_name: string } | null
  }[]) {
    if (row.students?.user_id) {
      await dispatchNotification(ctx.client, {
        institutionId,
        recipientUserId: row.students.user_id,
        eventType: 'exam_published',
        title: `Results Published: ${exam?.subject || 'Examination'}`,
        body: `${exam?.title || 'Examination'} results are now available in your portal.`,
        linkModule: 'Exams',
        linkEntityId: examId,
        dedupKey: `exam_pub:${examId}:${row.students.user_id}`,
      })
    }
    await notifyVerifiedParentsOfStudent(ctx.client, {
      institutionId,
      studentId: row.student_id,
      eventType: 'exam_published',
      title: `Exam Results Published: ${row.students?.full_name || 'Student'}`,
      body: `${exam?.title || 'Examination'} (${exam?.subject || ''}) results have been published.`,
      linkModule: 'Exams',
      linkEntityId: examId,
      dedupPrefix: `exam_pub:${examId}:${row.student_id}`,
    })
  }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Examinations',
    actionName: 'EXAMINATION_PUBLISHED',
    resourceType: 'examination',
    resourceId: examId,
    summary: `Published examination results for ${exam?.title || examId}`,
  })

  revalidatePath('/')
  return {}
}

export async function unpublishExamination(institutionId: string, examId: string): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'exams.publish')
  if (!ctx || !uuidSchema.safeParse(examId).success) return { error: 'Academic administrator access is required.' }

  const { error } = await ctx.client.rpc('unpublish_examination', {
    p_institution: institutionId,
    p_exam: examId,
  })
  if (error) return { error: 'Could not unpublish examination.' }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Examinations',
    actionName: 'EXAMINATION_UNPUBLISHED',
    resourceType: 'examination',
    resourceId: examId,
    summary: `Unpublished examination ${examId} for authorized revision`,
  })

  revalidatePath('/')
  return {}
}
