'use server'

import { revalidatePath } from 'next/cache'
import { getAuthorizedContext } from '@/lib/auth-context'
import { recordAuditLog } from '@/lib/audit'
import { cleanTextField, dateSchema, emailSchema, uuidSchema } from '@/lib/validation'
import { nepalDateKey } from '@/lib/nepal-date'
import {
  mergeAttendanceConfig,
  mergeCommunicationConfig,
  mergeExamConfig,
  mergeGroupConfig,
  mergeNoticeConfig,
  type AttendanceConfig,
  type CommunicationConfig,
  type DepartmentType,
  type ExamConfig,
  type GroupConfig,
  type NoticeConfig,
} from '@/lib/institutional-policy'

const validUuid = (v: string | null | undefined): v is string =>
  Boolean(v && uuidSchema.safeParse(v).success)

function describeError(err: { code?: string; message?: string } | null | undefined, fallback: string): string {
  if (!err) return fallback
  if (err.code === '23505') return `${fallback} A matching active assignment or record already exists.`
  if (err.code === '23503') return `${fallback} Linked academic/staff record does not exist in this institution.`
  if (err.code === '42501') return `${fallback} Permission denied by security policy.`
  if (err.code === '42P01' || err.code === '42703' || err.code === 'PGRST204') {
    return `${fallback} Apply pending Supabase migration 202612200001 to enable this feature.`
  }
  return err.message ? `${fallback} (${err.message.slice(0, 140)})` : fallback
}

// ============================================================================
// A. TEACHER ASSIGNMENTS (CLASS TEACHER & SUBJECT ASSIGNMENTS)
// ============================================================================

export async function saveTeacherAssignment(
  institutionId: string,
  kind: 'class' | 'subject',
  recordId: string | null,
  form: FormData
): Promise<{ error?: string; message?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'classes.manage')
  if (!ctx) return { error: 'College administrator or academic coordinator access is required.' }
  if (recordId && !validUuid(recordId)) return { error: 'Invalid assignment identifier.' }

  const teacherId = cleanTextField(form, 'teacherId', 36, true)
  const academicYearId = cleanTextField(form, 'academicYearId', 36, true)
  const classId = cleanTextField(form, 'classId', 36, true)
  const sectionId = cleanTextField(form, 'sectionId', 36)
  const departmentId = cleanTextField(form, 'departmentId', 36)
  const programId = cleanTextField(form, 'programId', 36)
  const semesterId = cleanTextField(form, 'semesterId', 36)
  const subjectId = kind === 'subject' ? cleanTextField(form, 'subjectId', 36, true) : null
  const isClassTeacher = form.get('isClassTeacher') === 'on'
  const effectiveFrom = cleanTextField(form, 'effectiveFrom', 10) || nepalDateKey()
  const effectiveTo = cleanTextField(form, 'effectiveTo', 10)

  if (
    !validUuid(teacherId) ||
    !validUuid(academicYearId) ||
    !validUuid(classId) ||
    (sectionId && !validUuid(sectionId)) ||
    (departmentId && !validUuid(departmentId)) ||
    (programId && !validUuid(programId)) ||
    (semesterId && !validUuid(semesterId)) ||
    (kind === 'subject' && !validUuid(subjectId)) ||
    !dateSchema.safeParse(effectiveFrom).success ||
    (effectiveTo && (!dateSchema.safeParse(effectiveTo).success || effectiveTo < effectiveFrom))
  ) {
    return { error: 'Check teacher, academic year, class, subject, section, and effective date range.' }
  }

  // Validate tenant ownership & active state
  const [stfRes, clsRes, yrRes] = await Promise.all([
    ctx.client
      .from('institution_staff')
      .select('id, full_name, employee_type, employment_status')
      .eq('institution_id', institutionId)
      .eq('id', teacherId)
      .eq('employee_type', 'teacher')
      .eq('employment_status', 'active')
      .maybeSingle(),
    ctx.client
      .from('classes')
      .select('id, name, program_id, academic_year_id, semester_id')
      .eq('institution_id', institutionId)
      .eq('id', classId)
      .eq('active', true)
      .maybeSingle(),
    ctx.client
      .from('academic_years')
      .select('id, name')
      .eq('institution_id', institutionId)
      .eq('id', academicYearId)
      .is('archived_at', null)
      .maybeSingle(),
  ])

  if (!stfRes.data) return { error: 'Selected teacher must be an active teaching staff member in this institution.' }
  if (!clsRes.data) return { error: 'Selected class is not active in this institution.' }
  if (!yrRes.data) return { error: 'Selected academic year is not active in this institution.' }

  if (sectionId) {
    const { data: sec } = await ctx.client
      .from('sections')
      .select('id')
      .eq('institution_id', institutionId)
      .eq('id', sectionId)
      .eq('class_id', classId)
      .eq('active', true)
      .maybeSingle()
    if (!sec) return { error: 'Selected section does not belong to the chosen class.' }
  }

  let subjectName = ''
  if (kind === 'subject' && subjectId) {
    const { data: sub } = await ctx.client
      .from('subjects')
      .select('id, name, program_id')
      .eq('institution_id', institutionId)
      .eq('id', subjectId)
      .eq('active', true)
      .maybeSingle()
    if (!sub) return { error: 'Selected subject is not active in this institution.' }
    if (sub.program_id && sub.program_id !== clsRes.data.program_id) {
      return { error: 'Selected subject belongs to a different program than this class.' }
    }
    subjectName = sub.name
  }

  const table = kind === 'class' ? 'teacher_class_assignments' : 'teacher_subject_assignments'

  // Check duplicate active assignment (handles section_id = null too)
  if (!recordId) {
    let dupQ = ctx.client
      .from(table)
      .select('id')
      .eq('institution_id', institutionId)
      .eq('teacher_id', teacherId)
      .eq('class_id', classId)
      .eq('academic_year_id', academicYearId)
    dupQ = sectionId ? dupQ.eq('section_id', sectionId) : dupQ.is('section_id', null)
    if (kind === 'subject' && subjectId) dupQ = dupQ.eq('subject_id', subjectId)
    const { data: dup } = await dupQ.limit(1).maybeSingle()
    if (dup) {
      // Reactivate if previously deactivated
      const { error: reactErr } = await ctx.client
        .from(table)
        .update({
          active: true,
          effective_from: effectiveFrom,
          effective_to: effectiveTo || null,
          department_id: departmentId || null,
          program_id: programId || clsRes.data.program_id,
          semester_id: semesterId || clsRes.data.semester_id,
          ...(kind === 'class' ? { is_class_teacher: isClassTeacher } : {}),
          updated_at: new Date().toISOString(),
        })
        .eq('id', dup.id)
        .eq('institution_id', institutionId)
      if (reactErr) return { error: describeError(reactErr, 'Duplicate assignment detected.') }
      await recordAuditLog(ctx.client, {
        institutionId,
        actorUserId: ctx.userId,
        moduleName: 'InstitutionalConfig',
        actionName: kind === 'class' ? 'TEACHER_CLASS_ASSIGNED' : 'TEACHER_SUBJECT_ASSIGNED',
        resourceType: table,
        resourceId: dup.id,
        metadata: { teacherId, classId, subjectId, sectionId, isClassTeacher, effectiveFrom, effectiveTo },
        summary: `Updated/reactivated ${stfRes.data.full_name} → ${clsRes.data.name}${subjectName ? ` (${subjectName})` : ''}`,
      })
      revalidatePath('/')
      return { message: `Assignment updated for ${stfRes.data.full_name}.` }
    }
  }

  const basePayload: Record<string, unknown> = {
    institution_id: institutionId,
    teacher_id: teacherId,
    class_id: classId,
    academic_year_id: academicYearId,
    section_id: sectionId || null,
    ...(kind === 'subject' && subjectId ? { subject_id: subjectId } : {}),
  }

  const extendedPayload: Record<string, unknown> = {
    ...basePayload,
    department_id: departmentId || null,
    program_id: programId || clsRes.data.program_id || null,
    semester_id: semesterId || clsRes.data.semester_id || null,
    effective_from: effectiveFrom,
    effective_to: effectiveTo || null,
    active: true,
    updated_at: new Date().toISOString(),
    ...(kind === 'class' ? { is_class_teacher: isClassTeacher } : {}),
  }

  let res = recordId
    ? await ctx.client.from(table).update(extendedPayload).eq('institution_id', institutionId).eq('id', recordId).select('id').single()
    : await ctx.client.from(table).insert(extendedPayload).select('id').single()

  if (res.error && (res.error.code === '42703' || res.error.code === 'PGRST204')) {
    res = recordId
      ? await ctx.client.from(table).update(basePayload).eq('institution_id', institutionId).eq('id', recordId).select('id').single()
      : await ctx.client.from(table).insert(basePayload).select('id').single()
  }

  if (res.error || !res.data) {
    return { error: describeError(res.error, 'Could not save teacher assignment.') }
  }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'InstitutionalConfig',
    actionName: kind === 'class' ? 'TEACHER_CLASS_ASSIGNED' : 'TEACHER_SUBJECT_ASSIGNED',
    resourceType: table,
    resourceId: res.data.id,
    metadata: { teacherId, classId, subjectId, sectionId, isClassTeacher, effectiveFrom, effectiveTo },
    summary: `Assigned ${stfRes.data.full_name} to ${clsRes.data.name}${subjectName ? ` · ${subjectName}` : isClassTeacher ? ' (Class Teacher)' : ''}`,
  })

  revalidatePath('/')
  return {
    message: `Assigned ${stfRes.data.full_name} to ${clsRes.data.name}${subjectName ? ` (${subjectName})` : ''}.`,
  }
}

export async function removeTeacherAssignment(
  institutionId: string,
  kind: 'class' | 'subject',
  assignmentId: string
): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'classes.manage')
  if (!ctx || !validUuid(assignmentId)) return { error: 'Administrator access required.' }

  const table = kind === 'class' ? 'teacher_class_assignments' : 'teacher_subject_assignments'
  const today = nepalDateKey()

  // Soft-expire assignment to preserve historical audit context; fall back to delete if column missing
  let { error } = await ctx.client
    .from(table)
    .update({ active: false, effective_to: today, updated_at: new Date().toISOString() })
    .eq('institution_id', institutionId)
    .eq('id', assignmentId)

  if (error && (error.code === '42703' || error.code === 'PGRST204')) {
    const del = await ctx.client.from(table).delete().eq('institution_id', institutionId).eq('id', assignmentId)
    error = del.error
  }

  if (error) return { error: describeError(error, 'Could not remove teacher assignment.') }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'InstitutionalConfig',
    actionName: kind === 'class' ? 'TEACHER_CLASS_REMOVED' : 'TEACHER_SUBJECT_REMOVED',
    resourceType: table,
    resourceId: assignmentId,
    summary: `Deactivated/ended teacher ${kind} assignment effective ${today}`,
  })

  revalidatePath('/')
  return {}
}

// ============================================================================
// B. STUDENT PLACEMENT, TRANSFER, PROMOTION & SUBJECT ENROLLMENT
// ============================================================================

export async function assignStudentSubjectEnrollment(
  institutionId: string,
  studentId: string,
  subjectId: string,
  academicYearId: string,
  action: 'enroll' | 'drop' = 'enroll'
): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'students.write')
  if (!ctx || !validUuid(studentId) || !validUuid(subjectId) || !validUuid(academicYearId)) {
    return { error: 'Valid student, subject, and academic year are required.' }
  }

  const { data: stu } = await ctx.client
    .from('students')
    .select('id, class_id, section_id')
    .eq('institution_id', institutionId)
    .eq('id', studentId)
    .maybeSingle()

  if (!stu) return { error: 'Student not found in this institution.' }

  if (action === 'drop') {
    const { error } = await ctx.client
      .from('student_subject_enrollments')
      .update({ status: 'dropped' })
      .eq('institution_id', institutionId)
      .eq('student_id', studentId)
      .eq('subject_id', subjectId)
      .eq('academic_year_id', academicYearId)
    if (error) return { error: describeError(error, 'Could not drop subject enrollment.') }
  } else {
    const { error } = await ctx.client.from('student_subject_enrollments').upsert(
      {
        institution_id: institutionId,
        student_id: studentId,
        subject_id: subjectId,
        class_id: stu.class_id,
        section_id: stu.section_id,
        academic_year_id: academicYearId,
        status: 'active',
        enrolled_on: nepalDateKey(),
      },
      { onConflict: 'institution_id,student_id,subject_id,academic_year_id' }
    )
    if (error) return { error: describeError(error, 'Could not enroll student in subject.') }
  }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'InstitutionalConfig',
    actionName: action === 'enroll' ? 'STUDENT_SUBJECT_ENROLLED' : 'STUDENT_SUBJECT_DROPPED',
    resourceType: 'student_subject_enrollment',
    resourceId: studentId,
    metadata: { subjectId, academicYearId, action },
    summary: `${action === 'enroll' ? 'Enrolled student in' : 'Dropped student from'} subject`,
  })

  revalidatePath('/')
  return {}
}

// ============================================================================
// C. PARENT / GUARDIAN VERIFICATION, PRIMARY, ACCESS SCOPE & REVOCATION
// ============================================================================

export async function linkExistingGuardianToStudent(
  institutionId: string,
  studentId: string,
  guardianId: string,
  relationship: string,
  isPrimary = false,
  verifyNow = false
): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'parents.manage')
  if (!ctx || !validUuid(studentId) || !validUuid(guardianId) || !relationship.trim()) {
    return { error: 'Select a valid student, guardian, and relationship.' }
  }

  const [{ data: stu }, { data: grd }] = await Promise.all([
    ctx.client.from('students').select('id, full_name').eq('institution_id', institutionId).eq('id', studentId).maybeSingle(),
    ctx.client.from('guardians').select('id, full_name, user_id, verified_at').eq('institution_id', institutionId).eq('id', guardianId).maybeSingle(),
  ])
  if (!stu || !grd) return { error: 'Student or guardian not found in this institution.' }

  if (isPrimary) {
    await ctx.client
      .from('student_guardians')
      .update({ is_primary: false })
      .eq('institution_id', institutionId)
      .eq('student_id', studentId)
      .eq('is_primary', true)
  }

  const now = new Date().toISOString()
  const baseRow = {
    institution_id: institutionId,
    student_id: studentId,
    guardian_id: guardianId,
    relationship: relationship.trim().slice(0, 60),
    is_primary: isPrimary,
    verified_at: verifyNow ? now : grd.verified_at ?? null,
  }

  let { error } = await ctx.client.from('student_guardians').upsert(
    {
      ...baseRow,
      verified_by: verifyNow ? ctx.userId : null,
      revoked_at: null,
      revoked_by: null,
      revoke_reason: null,
      updated_at: now,
    },
    { onConflict: 'institution_id,student_id,guardian_id' }
  )

  if (error && (error.code === '42703' || error.code === 'PGRST204')) {
    const retry = await ctx.client.from('student_guardians').upsert(baseRow, {
      onConflict: 'institution_id,student_id,guardian_id',
    })
    error = retry.error
  }

  if (error) return { error: describeError(error, 'Could not link guardian to student.') }

  await ctx.client.from('guardian_verification_logs').insert({
    institution_id: institutionId,
    student_id: studentId,
    guardian_id: guardianId,
    action: verifyNow ? 'verified' : 'linked',
    actor_user_id: ctx.userId,
    notes: `${verifyNow ? 'Verified and linked' : 'Linked'} ${grd.full_name} (${relationship.trim()}) to ${stu.full_name}`,
  })

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'InstitutionalConfig',
    actionName: verifyNow ? 'GUARDIAN_VERIFIED' : 'GUARDIAN_LINKED',
    resourceType: 'student_guardian',
    resourceId: studentId,
    metadata: { guardianId, relationship, isPrimary, verifyNow },
    summary: `${verifyNow ? 'Verified' : 'Linked'} guardian ${grd.full_name} for ${stu.full_name}`,
  })

  revalidatePath('/')
  return {}
}

export async function verifyGuardianRelationship(
  institutionId: string,
  studentId: string,
  guardianId: string,
  verified: boolean
): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'parents.manage')
  if (!ctx || !validUuid(studentId) || !validUuid(guardianId)) {
    return { error: 'Administrator access required.' }
  }

  const now = new Date().toISOString()
  const { error } = await ctx.client
    .from('student_guardians')
    .update({
      verified_at: verified ? now : null,
      verified_by: verified ? ctx.userId : null,
      ...(verified ? { revoked_at: null, revoked_by: null, revoke_reason: null } : {}),
      updated_at: now,
    })
    .eq('institution_id', institutionId)
    .eq('student_id', studentId)
    .eq('guardian_id', guardianId)

  if (error) return { error: describeError(error, 'Could not update guardian verification status.') }

  if (verified) {
    await ctx.client
      .from('guardians')
      .update({ verified_at: now })
      .eq('institution_id', institutionId)
      .eq('id', guardianId)
      .is('verified_at', null)
  }

  await ctx.client.from('guardian_verification_logs').insert({
    institution_id: institutionId,
    student_id: studentId,
    guardian_id: guardianId,
    action: verified ? 'verified' : 'scope_updated',
    actor_user_id: ctx.userId,
    notes: verified ? 'Relationship verified by administrator' : 'Verification cleared by administrator',
  })

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Security',
    actionName: verified ? 'GUARDIAN_RELATIONSHIP_VERIFIED' : 'GUARDIAN_RELATIONSHIP_UNVERIFIED',
    resourceType: 'student_guardian',
    resourceId: studentId,
    metadata: { guardianId, verified },
    summary: `${verified ? 'Verified' : 'Cleared verification for'} parent-student link`,
  })

  revalidatePath('/')
  return {}
}

export async function setPrimaryGuardian(
  institutionId: string,
  studentId: string,
  guardianId: string
): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'parents.manage')
  if (!ctx || !validUuid(studentId) || !validUuid(guardianId)) {
    return { error: 'Administrator access required.' }
  }

  await ctx.client
    .from('student_guardians')
    .update({ is_primary: false })
    .eq('institution_id', institutionId)
    .eq('student_id', studentId)
    .eq('is_primary', true)

  const { error } = await ctx.client
    .from('student_guardians')
    .update({ is_primary: true, updated_at: new Date().toISOString() })
    .eq('institution_id', institutionId)
    .eq('student_id', studentId)
    .eq('guardian_id', guardianId)

  if (error) return { error: describeError(error, 'Could not set primary guardian.') }

  await ctx.client.from('guardian_verification_logs').insert({
    institution_id: institutionId,
    student_id: studentId,
    guardian_id: guardianId,
    action: 'primary_changed',
    actor_user_id: ctx.userId,
    notes: 'Set as primary guardian',
  })

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'InstitutionalConfig',
    actionName: 'GUARDIAN_PRIMARY_SET',
    resourceType: 'student_guardian',
    resourceId: studentId,
    metadata: { guardianId },
    summary: 'Updated primary guardian designation',
  })

  revalidatePath('/')
  return {}
}

export async function updateGuardianAccessScope(
  institutionId: string,
  studentId: string,
  guardianId: string,
  scope: { academics: boolean; attendance: boolean; fees: boolean; messages: boolean; notices: boolean }
): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'parents.manage')
  if (!ctx || !validUuid(studentId) || !validUuid(guardianId)) {
    return { error: 'Administrator access required.' }
  }

  const { error } = await ctx.client
    .from('student_guardians')
    .update({ access_scope: scope, updated_at: new Date().toISOString() })
    .eq('institution_id', institutionId)
    .eq('student_id', studentId)
    .eq('guardian_id', guardianId)

  if (error) return { error: describeError(error, 'Could not update guardian access scope.') }

  await ctx.client.from('guardian_verification_logs').insert({
    institution_id: institutionId,
    student_id: studentId,
    guardian_id: guardianId,
    action: 'scope_updated',
    actor_user_id: ctx.userId,
    metadata: scope,
    notes: 'Updated authorized guardian access scope',
  })

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Security',
    actionName: 'GUARDIAN_ACCESS_SCOPE_UPDATED',
    resourceType: 'student_guardian',
    resourceId: studentId,
    metadata: { guardianId, scope },
    summary: 'Updated guardian access permissions for student',
  })

  revalidatePath('/')
  return {}
}

export async function revokeGuardianRelationship(
  institutionId: string,
  studentId: string,
  guardianId: string,
  reason: string
): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'parents.manage')
  if (!ctx || !validUuid(studentId) || !validUuid(guardianId)) {
    return { error: 'Administrator access required.' }
  }

  const cleanReason = reason.trim().slice(0, 300) || 'Revoked by college administrator'
  const now = new Date().toISOString()

  const { error } = await ctx.client
    .from('student_guardians')
    .update({
      revoked_at: now,
      revoked_by: ctx.userId,
      revoke_reason: cleanReason,
      verified_at: null,
      is_primary: false,
      updated_at: now,
    })
    .eq('institution_id', institutionId)
    .eq('student_id', studentId)
    .eq('guardian_id', guardianId)

  if (error) return { error: describeError(error, 'Could not revoke guardian relationship.') }

  await ctx.client.from('guardian_verification_logs').insert({
    institution_id: institutionId,
    student_id: studentId,
    guardian_id: guardianId,
    action: 'revoked',
    actor_user_id: ctx.userId,
    notes: cleanReason,
  })

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Security',
    actionName: 'GUARDIAN_RELATIONSHIP_REVOKED',
    resourceType: 'student_guardian',
    resourceId: studentId,
    metadata: { guardianId, reason: cleanReason },
    summary: `Revoked guardian relationship: ${cleanReason}`,
  })

  revalidatePath('/')
  return {}
}

// ============================================================================
// D. DEPARTMENTS & STAFF ASSIGNMENTS
// ============================================================================

const VALID_DEPT_TYPES: DepartmentType[] = ['academic', 'accounts', 'admissions', 'hr', 'library', 'administration', 'other']

export async function saveDepartment(
  institutionId: string,
  departmentId: string | null,
  form: FormData
): Promise<{ error?: string; departmentId?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'departments.manage')
  if (!ctx) return { error: 'College administrator access is required to manage departments.' }
  if (departmentId && !validUuid(departmentId)) return { error: 'Invalid department ID.' }

  const code = cleanTextField(form, 'code', 24, true)?.toUpperCase()
  const name = cleanTextField(form, 'name', 120, true)
  const deptType = (cleanTextField(form, 'departmentType', 24, true) || 'academic') as DepartmentType
  const description = cleanTextField(form, 'description', 400)
  const headStaffId = cleanTextField(form, 'headStaffId', 36)
  const contactEmail = cleanTextField(form, 'contactEmail', 254)
  const contactPhone = cleanTextField(form, 'contactPhone', 40)
  const officeLocation = cleanTextField(form, 'officeLocation', 120)

  if (
    !code ||
    !name ||
    !VALID_DEPT_TYPES.includes(deptType) ||
    (headStaffId && !validUuid(headStaffId)) ||
    (contactEmail && !emailSchema.safeParse(contactEmail).success)
  ) {
    return { error: 'Check department code, name, type, head staff, and contact email.' }
  }

  const payload = {
    institution_id: institutionId,
    code,
    name,
    department_type: deptType,
    description: description || null,
    head_staff_id: headStaffId || null,
    contact_email: contactEmail || null,
    contact_phone: contactPhone || null,
    office_location: officeLocation || null,
    is_contactable_by_parents: form.get('contactableByParents') === 'on',
    is_contactable_by_teachers: form.get('contactableByTeachers') !== 'off',
    is_contactable_by_students: false,
    active: form.get('active') !== 'off',
    updated_at: new Date().toISOString(),
  }

  const res = departmentId
    ? await ctx.client.from('departments').update(payload).eq('institution_id', institutionId).eq('id', departmentId).select('id').single()
    : await ctx.client.from('departments').insert(payload).select('id').single()

  if (res.error || !res.data) return { error: describeError(res.error, 'Could not save department.') }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'InstitutionalConfig',
    actionName: departmentId ? 'DEPARTMENT_UPDATED' : 'DEPARTMENT_CREATED',
    resourceType: 'department',
    resourceId: res.data.id,
    metadata: { code, name, deptType },
    summary: `${departmentId ? 'Updated' : 'Created'} department ${name} (${code})`,
  })

  revalidatePath('/')
  return { departmentId: res.data.id }
}

export async function assignStaffToDepartment(
  institutionId: string,
  form: FormData
): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'departments.manage')
  if (!ctx) return { error: 'Administrator access required.' }

  const staffId = cleanTextField(form, 'staffId', 36, true)
  const departmentId = cleanTextField(form, 'departmentId', 36, true)
  const roleTitle = cleanTextField(form, 'roleTitle', 80)
  const responsibilities = cleanTextField(form, 'responsibilities', 300)
  const isHead = form.get('isHead') === 'on'
  const isCoordinator = form.get('isCoordinator') === 'on'
  const isPrimaryContact = form.get('isPrimaryContact') === 'on'

  if (!validUuid(staffId) || !validUuid(departmentId)) {
    return { error: 'Select a valid staff member and department.' }
  }

  const [{ data: stf }, { data: dept }] = await Promise.all([
    ctx.client.from('institution_staff').select('id, full_name').eq('institution_id', institutionId).eq('id', staffId).maybeSingle(),
    ctx.client.from('departments').select('id, name').eq('institution_id', institutionId).eq('id', departmentId).maybeSingle(),
  ])
  if (!stf || !dept) return { error: 'Staff member or department not found in this institution.' }

  const { error } = await ctx.client.from('staff_department_assignments').upsert(
    {
      institution_id: institutionId,
      staff_id: staffId,
      department_id: departmentId,
      role_title: roleTitle || null,
      responsibilities: responsibilities || null,
      is_head: isHead,
      is_coordinator: isCoordinator,
      is_primary_contact: isPrimaryContact,
      active: true,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'institution_id,staff_id,department_id' }
  )

  if (error) return { error: describeError(error, 'Could not assign staff to department.') }

  if (isHead) {
    await ctx.client
      .from('departments')
      .update({ head_staff_id: staffId, updated_at: new Date().toISOString() })
      .eq('institution_id', institutionId)
      .eq('id', departmentId)
  }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'InstitutionalConfig',
    actionName: 'STAFF_DEPARTMENT_ASSIGNED',
    resourceType: 'staff_department_assignment',
    resourceId: departmentId,
    metadata: { staffId, isHead, isCoordinator, isPrimaryContact },
    summary: `Assigned ${stf.full_name} to ${dept.name}`,
  })

  revalidatePath('/')
  return {}
}

export async function removeStaffFromDepartment(
  institutionId: string,
  assignmentId: string
): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'departments.manage')
  if (!ctx || !validUuid(assignmentId)) return { error: 'Administrator access required.' }

  const { error } = await ctx.client
    .from('staff_department_assignments')
    .update({ active: false, updated_at: new Date().toISOString() })
    .eq('institution_id', institutionId)
    .eq('id', assignmentId)

  if (error) return { error: describeError(error, 'Could not remove staff assignment.') }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'InstitutionalConfig',
    actionName: 'STAFF_DEPARTMENT_REMOVED',
    resourceType: 'staff_department_assignment',
    resourceId: assignmentId,
    summary: 'Removed staff member from department',
  })

  revalidatePath('/')
  return {}
}

export async function updateStaffDirectorySettings(
  institutionId: string,
  staffId: string,
  settings: { shareContactPhone: boolean; availabilityStatus: string }
): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'teachers.write')
  if (!ctx || !validUuid(staffId)) return { error: 'Administrator or HR access required.' }

  const validAvail = ['available', 'in_class', 'busy', 'on_leave', 'unavailable']
  const status = validAvail.includes(settings.availabilityStatus) ? settings.availabilityStatus : 'available'

  const { error } = await ctx.client
    .from('institution_staff')
    .update({
      share_contact_phone: Boolean(settings.shareContactPhone),
      availability_status: status,
    })
    .eq('institution_id', institutionId)
    .eq('id', staffId)

  if (error) return { error: describeError(error, 'Could not update staff directory settings.') }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'InstitutionalConfig',
    actionName: 'STAFF_CONTACT_POLICY_UPDATED',
    resourceType: 'institution_staff',
    resourceId: staffId,
    metadata: { shareContactPhone: settings.shareContactPhone, availabilityStatus: status },
    summary: `Updated directory contact sharing & availability for staff ${staffId.slice(0, 8)}`,
  })

  revalidatePath('/')
  return {}
}

// ============================================================================
// E. INSTITUTIONAL COMMUNICATION, NOTICE & OPERATIONAL POLICIES
// ============================================================================

export async function saveCommunicationPolicy(
  institutionId: string,
  config: Partial<CommunicationConfig>
): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'system.configure')
  if (!ctx) return { error: 'College administrator access is required.' }

  const safeConfig = mergeCommunicationConfig(config)
  const { error } = await ctx.client
    .from('institution_settings')
    .upsert(
      {
        institution_id: institutionId,
        communication_config: safeConfig,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'institution_id' }
    )

  if (error) return { error: describeError(error, 'Could not save communication permissions.') }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Security',
    actionName: 'COMMUNICATION_POLICY_UPDATED',
    resourceType: 'institution_settings',
    resourceId: institutionId,
    metadata: safeConfig,
    summary: 'Updated institutional communication permission rules',
  })

  revalidatePath('/')
  return {}
}

export async function saveNoticePolicy(
  institutionId: string,
  config: Partial<NoticeConfig>
): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'system.configure')
  if (!ctx) return { error: 'College administrator access is required.' }

  const safeConfig = mergeNoticeConfig(config)
  const { error } = await ctx.client
    .from('institution_settings')
    .upsert(
      {
        institution_id: institutionId,
        notice_config: safeConfig,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'institution_id' }
    )

  if (error) return { error: describeError(error, 'Could not save notice publishing permissions.') }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Security',
    actionName: 'NOTICE_POLICY_UPDATED',
    resourceType: 'institution_settings',
    resourceId: institutionId,
    metadata: safeConfig,
    summary: 'Updated official notice publishing & approval policies',
  })

  revalidatePath('/')
  return {}
}

export async function saveOperationalPolicies(
  institutionId: string,
  params: {
    attendance?: Partial<AttendanceConfig>
    exam?: Partial<ExamConfig>
    group?: Partial<GroupConfig>
  }
): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'system.configure')
  if (!ctx) return { error: 'College administrator access is required.' }

  const updatePayload: Record<string, unknown> = {
    institution_id: institutionId,
    updated_at: new Date().toISOString(),
  }
  if (params.attendance) updatePayload.attendance_config = mergeAttendanceConfig(params.attendance)
  if (params.exam) updatePayload.exam_config = mergeExamConfig(params.exam)
  if (params.group) updatePayload.group_config = mergeGroupConfig(params.group)

  const { error } = await ctx.client
    .from('institution_settings')
    .upsert(updatePayload, { onConflict: 'institution_id' })

  if (error) return { error: describeError(error, 'Could not save operational policies.') }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'InstitutionalConfig',
    actionName: 'OPERATIONAL_POLICIES_UPDATED',
    resourceType: 'institution_settings',
    resourceId: institutionId,
    metadata: params,
    summary: 'Updated attendance, examination, and study group policies',
  })

  revalidatePath('/')
  return {}
}
