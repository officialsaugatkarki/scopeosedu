'use server'

import { revalidatePath } from 'next/cache'
import { getAuthorizedContext } from '@/lib/auth-context'
import { recordAuditLog } from '@/lib/audit'
import { dispatchNotification, notifyVerifiedParentsOfStudent } from '@/lib/notifications'
import { cleanTextField, sanitizePlainText, uuidSchema } from '@/lib/validation'

export async function createEvaluationRubric(
  institutionId: string,
  params: {
    title: string
    description?: string
    criteria: { name: string; description?: string; maxScore: number }[]
  }
): Promise<{ error?: string; rubricId?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'assignments.manage')
  if (!ctx) return { error: 'Teacher or academic coordinator access is required.' }

  const title = sanitizePlainText(params.title).slice(0, 140)
  if (!title || !params.criteria.length || params.criteria.length > 20) {
    return { error: 'Enter a rubric title and between 1 and 20 criteria.' }
  }

  const validCriteria = params.criteria
    .map((c, idx) => ({
      name: sanitizePlainText(c.name).slice(0, 100),
      description: c.description ? sanitizePlainText(c.description).slice(0, 300) : null,
      maxScore: Number(c.maxScore),
      order: idx + 1,
    }))
    .filter(c => c.name && Number.isFinite(c.maxScore) && c.maxScore > 0)

  if (!validCriteria.length) return { error: 'Every rubric criterion needs a name and positive max score.' }

  const { data: rubric, error } = await ctx.client
    .from('evaluation_rubrics')
    .insert({
      institution_id: institutionId,
      title,
      description: params.description ? sanitizePlainText(params.description).slice(0, 400) : null,
      created_by: ctx.userId,
    })
    .select('id')
    .single()

  if (error || !rubric) return { error: 'Could not create evaluation rubric.' }

  await ctx.client.from('rubric_criteria').insert(
    validCriteria.map(c => ({
      institution_id: institutionId,
      rubric_id: rubric.id,
      criterion_name: c.name,
      description: c.description,
      max_score: c.maxScore,
      weight_order: c.order,
    }))
  )

  revalidatePath('/')
  return { rubricId: rubric.id }
}

export async function createAssignment(institutionId: string, form: FormData): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'assignments.manage')
  if (!ctx) return { error: 'Teacher or academic administrator access required.' }

  const title = cleanTextField(form, 'title', 160, true)
  const assessmentType = cleanTextField(form, 'assessmentType', 30, true) || 'assignment'
  const instructions = cleanTextField(form, 'instructions', 3000, true)
  const dueAtRaw = cleanTextField(form, 'dueAt', 30, true)
  const maxMarks = Number(form.get('maxMarks') || 100)
  const classId = cleanTextField(form, 'classId', 36)
  const sectionId = cleanTextField(form, 'sectionId', 36)
  const subjectId = cleanTextField(form, 'subjectId', 36)
  const groupId = cleanTextField(form, 'groupId', 36)
  const rubricId = cleanTextField(form, 'rubricId', 36)
  const refFileId = cleanTextField(form, 'referenceFileId', 36)
  const status = cleanTextField(form, 'status', 20) || 'published'

  const validTypes = ['assignment', 'project', 'practical_exam', 'presentation', 'internal_assessment']
  if (
    !title ||
    !instructions ||
    !dueAtRaw ||
    Number.isNaN(Date.parse(dueAtRaw)) ||
    !validTypes.includes(assessmentType) ||
    !Number.isFinite(maxMarks) ||
    maxMarks <= 0 ||
    maxMarks > 10000 ||
    !['draft', 'published', 'closed'].includes(status)
  ) {
    return { error: 'Check assignment title, type, instructions, deadline, and maximum marks.' }
  }

  const formatsRaw = form.getAll('allowedFormats').map(v => String(v))
  const allowedFormats = formatsRaw.length ? formatsRaw : ['pdf', 'document', 'image', 'video', 'text']

  const { data: created, error } = await ctx.client
    .from('assignments')
    .insert({
      institution_id: institutionId,
      title,
      assessment_type: assessmentType,
      instructions,
      class_id: classId && uuidSchema.safeParse(classId).success ? classId : null,
      section_id: sectionId && uuidSchema.safeParse(sectionId).success ? sectionId : null,
      subject_id: subjectId && uuidSchema.safeParse(subjectId).success ? subjectId : null,
      group_id: groupId && uuidSchema.safeParse(groupId).success ? groupId : null,
      rubric_id: rubricId && uuidSchema.safeParse(rubricId).success ? rubricId : null,
      reference_file_ids: refFileId && uuidSchema.safeParse(refFileId).success ? [refFileId] : [],
      allowed_formats: allowedFormats,
      max_marks: maxMarks,
      due_at: new Date(dueAtRaw).toISOString(),
      allow_late: form.get('allowLate') === 'on',
      allow_resubmission: form.get('allowResubmission') === 'on',
      status,
      created_by: ctx.userId,
    })
    .select('id')
    .single()

  if (error || !created) return { error: 'Assignment could not be created.' }

  if (status === 'published') {
    let query = ctx.client
      .from('students')
      .select('id, user_id')
      .eq('institution_id', institutionId)
      .eq('active', true)
      .not('user_id', 'is', null)
    if (classId && uuidSchema.safeParse(classId).success) {
      query = query.eq('class_id', classId)
    }
    const { data: targetStudents } = await query.limit(300)
    for (const s of targetStudents ?? []) {
      if (s.user_id) {
        await dispatchNotification(ctx.client, {
          institutionId,
          recipientUserId: s.user_id,
          eventType: 'assignment_created',
          title: `New ${assessmentType.replace('_', ' ')}: ${title}`,
          body: `Due ${dueAtRaw.slice(0, 16).replace('T', ' ')} · Max ${maxMarks} marks`,
          linkModule: 'Assignments',
          linkEntityId: created.id,
          dedupKey: `asg:${created.id}:${s.user_id}`,
        })
      }
    }
  }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Assignments',
    actionName: 'ASSIGNMENT_CREATED',
    resourceType: 'assignment',
    resourceId: created.id,
    metadata: { title, assessmentType, status, maxMarks },
    summary: `Created ${assessmentType.replace('_', ' ')} "${title}"`,
  })

  revalidatePath('/')
  return {}
}

export async function updateAssignmentStatus(
  institutionId: string,
  assignmentId: string,
  action: 'publish' | 'close' | 'publish_results'
): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'assignments.manage')
  if (!ctx || !uuidSchema.safeParse(assignmentId).success) return { error: 'Unauthorized.' }

  if (action === 'publish_results') {
    const now = new Date().toISOString()
    await ctx.client
      .from('assignments')
      .update({ results_published_at: now })
      .eq('institution_id', institutionId)
      .eq('id', assignmentId)
    await ctx.client
      .from('submission_evaluations')
      .update({ published_at: now })
      .eq('institution_id', institutionId)
      .eq('assignment_id', assignmentId)
      .is('published_at', null)
  } else {
    const nextStatus = action === 'publish' ? 'published' : 'closed'
    await ctx.client
      .from('assignments')
      .update({ status: nextStatus, updated_at: new Date().toISOString() })
      .eq('institution_id', institutionId)
      .eq('id', assignmentId)
  }

  revalidatePath('/')
  return {}
}

export async function submitAssignmentWork(
  institutionId: string,
  params: {
    assignmentId: string
    writtenResponse?: string
    fileIds?: string[]
    videoFileId?: string | null
  }
): Promise<{ error?: string; versionNumber?: number }> {
  const ctx = await getAuthorizedContext(institutionId, 'assignments.submit')
  if (!ctx || !uuidSchema.safeParse(params.assignmentId).success) {
    return { error: 'Verified student access is required to submit work.' }
  }

  const { data: student } = await ctx.client
    .from('students')
    .select('id, full_name')
    .eq('institution_id', institutionId)
    .eq('user_id', ctx.userId)
    .is('archived_at', null)
    .eq('active', true)
    .maybeSingle()

  if (!student) {
    return { error: 'Your account is not linked to an active student profile yet. Contact administration.' }
  }

  const { data: asg } = await ctx.client
    .from('assignments')
    .select('id, title, status, due_at, allow_late, allow_resubmission')
    .eq('institution_id', institutionId)
    .eq('id', params.assignmentId)
    .maybeSingle()

  if (!asg || asg.status !== 'published') {
    return { error: 'This assignment is not currently accepting submissions.' }
  }

  const isLate = Date.now() > Date.parse(asg.due_at)
  if (isLate && !asg.allow_late) {
    return { error: 'The deadline has passed and late submissions are not permitted.' }
  }

  const { data: prior } = await ctx.client
    .from('assignment_submissions')
    .select('id, version_number')
    .eq('institution_id', institutionId)
    .eq('assignment_id', asg.id)
    .eq('student_id', student.id)
    .eq('is_latest', true)
    .maybeSingle()

  if (prior && !asg.allow_resubmission) {
    return { error: 'Resubmission is disabled for this assignment.' }
  }

  const written = params.writtenResponse ? sanitizePlainText(params.writtenResponse).slice(0, 10000) : null
  const cleanFileIds = (params.fileIds ?? []).filter(id => uuidSchema.safeParse(id).success)
  const cleanVideoId =
    params.videoFileId && uuidSchema.safeParse(params.videoFileId).success ? params.videoFileId : null

  if (!written && cleanFileIds.length === 0 && !cleanVideoId) {
    return { error: 'Provide a written response, uploaded file, or recorded video before submitting.' }
  }

  // Mark prior version non-latest without overwriting historical work
  if (prior) {
    await ctx.client
      .from('assignment_submissions')
      .update({ is_latest: false })
      .eq('id', prior.id)
  }

  const nextVersion = prior ? prior.version_number + 1 : 1
  const { data: created, error } = await ctx.client
    .from('assignment_submissions')
    .insert({
      institution_id: institutionId,
      assignment_id: asg.id,
      student_id: student.id,
      submitted_by: ctx.userId,
      version_number: nextVersion,
      is_latest: true,
      written_response: written,
      file_ids: cleanFileIds,
      video_file_id: cleanVideoId,
      status: isLate ? 'late' : 'submitted',
    })
    .select('id')
    .single()

  if (error || !created) return { error: 'Submission could not be saved.' }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Assignments',
    actionName: 'SUBMISSION_CREATED',
    resourceType: 'assignment_submission',
    resourceId: created.id,
    metadata: { assignmentId: asg.id, versionNumber: nextVersion, isLate },
    summary: `Student ${student.full_name} submitted v${nextVersion} for "${asg.title}"`,
  })

  revalidatePath('/')
  return { versionNumber: nextVersion }
}

export async function evaluateStudentSubmission(
  institutionId: string,
  params: {
    submissionId: string
    totalMarks: number
    rubricScores?: { criterionId: string; criterionName: string; score: number; maxScore: number }[]
    feedback?: string
    evaluationStatus: 'under_review' | 'evaluated' | 'returned_for_correction'
    publishNow?: boolean
  }
): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'evaluations.grade')
  if (!ctx || !uuidSchema.safeParse(params.submissionId).success) {
    return { error: 'Teacher or evaluator access is required.' }
  }

  const { data: sub } = await ctx.client
    .from('assignment_submissions')
    .select('id, assignment_id, student_id, submitted_by, assignments(title, max_marks)')
    .eq('institution_id', institutionId)
    .eq('id', params.submissionId)
    .maybeSingle()

  if (!sub) return { error: 'Submission not found.' }

  const asgMeta = sub.assignments as unknown as { title: string; max_marks: number } | null
  const maxMarks = asgMeta?.max_marks ?? 100
  if (!Number.isFinite(params.totalMarks) || params.totalMarks < 0 || params.totalMarks > maxMarks) {
    return { error: `Marks must be between 0 and ${maxMarks}.` }
  }

  const feedback = params.feedback ? sanitizePlainText(params.feedback).slice(0, 2000) : null
  const publishedAt = params.publishNow ? new Date().toISOString() : null

  const { error: evalErr } = await ctx.client.from('submission_evaluations').upsert(
    {
      institution_id: institutionId,
      submission_id: sub.id,
      assignment_id: sub.assignment_id,
      student_id: sub.student_id,
      evaluator_user_id: ctx.userId,
      total_marks: params.totalMarks,
      rubric_scores: params.rubricScores ?? [],
      feedback,
      evaluation_status: params.evaluationStatus,
      published_at: publishedAt,
      evaluated_at: new Date().toISOString(),
    },
    { onConflict: 'submission_id' }
  )

  if (evalErr) return { error: 'Evaluation could not be saved.' }

  await ctx.client
    .from('assignment_submissions')
    .update({ status: params.evaluationStatus })
    .eq('id', sub.id)

  if (params.publishNow || params.evaluationStatus === 'returned_for_correction') {
    await dispatchNotification(ctx.client, {
      institutionId,
      recipientUserId: sub.submitted_by,
      eventType: 'submission_feedback',
      title: `Evaluation Update: ${asgMeta?.title || 'Assignment'}`,
      body:
        params.evaluationStatus === 'returned_for_correction'
          ? `Your submission was returned for correction. ${feedback || ''}`
          : `Evaluated: ${params.totalMarks}/${maxMarks}. ${feedback || ''}`,
      linkModule: 'Assignments',
      linkEntityId: sub.assignment_id,
    })
    if (params.publishNow) {
      await notifyVerifiedParentsOfStudent(ctx.client, {
        institutionId,
        studentId: sub.student_id,
        eventType: 'submission_feedback',
        title: `Assessment Evaluated: ${asgMeta?.title || 'Assignment'}`,
        body: `Score: ${params.totalMarks}/${maxMarks}`,
        linkModule: 'Assignments',
        linkEntityId: sub.assignment_id,
      })
    }
  }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Evaluations',
    actionName: 'SUBMISSION_EVALUATED',
    resourceType: 'submission_evaluation',
    resourceId: sub.id,
    metadata: { totalMarks: params.totalMarks, status: params.evaluationStatus, published: Boolean(publishedAt) },
    summary: `Evaluated submission (${params.totalMarks}/${maxMarks}, ${params.evaluationStatus})`,
  })

  revalidatePath('/')
  return {}
}

export async function saveScholarshipEvaluationConfig(
  institutionId: string,
  form: FormData
): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'scholarship.evaluate')
  if (!ctx) return { error: 'Academic administrator access required.' }

  const name = cleanTextField(form, 'name', 120, true)
  const examW = Number(form.get('examWeightPct') || 45)
  const pracW = Number(form.get('practicalWeightPct') || 25)
  const asgW = Number(form.get('assignmentWeightPct') || 15)
  const attW = Number(form.get('attendanceWeightPct') || 15)
  const minAtt = Number(form.get('minAttendancePct') || 75)
  const minScore = Number(form.get('minScorePct') || 70)

  if (!name || examW + pracW + asgW + attW <= 0) {
    return { error: 'Provide a configuration name and positive criteria weights.' }
  }

  const { error } = await ctx.client.from('scholarship_evaluation_configs').insert({
    institution_id: institutionId,
    name,
    exam_weight_pct: examW,
    practical_weight_pct: pracW,
    assignment_weight_pct: asgW,
    attendance_weight_pct: attW,
    min_attendance_pct: minAtt,
    min_score_pct: minScore,
    created_by: ctx.userId,
  })

  if (error) return { error: 'Could not save scholarship criteria configuration.' }
  revalidatePath('/')
  return {}
}
