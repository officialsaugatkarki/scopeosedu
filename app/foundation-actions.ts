'use server'

import { revalidatePath } from 'next/cache'
import { getAuthorizedContext } from '@/lib/auth-context'
import { INSTITUTION_ROLES } from '@/lib/rbac-shared'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { recordAuditLog } from '@/lib/audit'
import { cleanTextField, dateSchema, emailSchema, uuidSchema } from '@/lib/validation'

function isValidId(value: string) {
  return uuidSchema.safeParse(value).success
}

const dateValue = (value: string) => dateSchema.safeParse(value).success

function describeDbError(
  error: { code?: string; message?: string } | null | undefined,
  fallback: string
): string {
  if (!error) return fallback
  if (error.code === '42501') {
    return `${fallback} Permission denied by security policy (ensure your account has administrator role for this institution).`
  }
  if (error.code === '23505') {
    return `${fallback} A record with the same unique value already exists.`
  }
  if (error.code === '23503') {
    return `${fallback} A linked record (program, academic year, class, or section) does not belong to this institution or match.`
  }
  if (error.code === '23514') {
    return `${fallback} One or more field values failed database validation constraints.`
  }
  if (error.code === '42703' || error.code === 'PGRST204') {
    return `${fallback} Database schema is out of date — apply the pending Supabase migrations.`
  }
  return error.message ? `${fallback} (${error.message.slice(0, 140)})` : fallback
}

function isMissingColumnError(error: { code?: string; message?: string } | null | undefined): boolean {
  return Boolean(error && (error.code === '42703' || error.code === 'PGRST204'))
}

function normalizeWebsite(raw: string | null | undefined): string | null | undefined {
  if (raw === undefined) return undefined
  if (!raw) return null
  const trimmed = raw.trim()
  if (!trimmed) return null
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
  try {
    const parsed = new URL(candidate)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return undefined
    return parsed.toString().replace(/\/$/, '') === candidate.replace(/\/$/, '') ? candidate : parsed.toString()
  } catch {
    return undefined
  }
}

function makeReceiptPrefix(name: string): string {
  const letters = name.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 4) || 'INST'
  return `${letters}-RCP`
}

export async function saveInstitutionSettings(institutionId: string, form: FormData): Promise<{ error?: string; message?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'system.configure')
  if (!ctx) return { error: 'Administrator access is required.' }

  const legalName = cleanTextField(form, 'legalName', 180, true)
  const address = cleanTextField(form, 'address', 500)
  const phone = cleanTextField(form, 'phone', 40)
  const email = cleanTextField(form, 'email', 254)
  const rawWebsite = cleanTextField(form, 'website', 240)
  const website = normalizeWebsite(rawWebsite)
  const timezone = cleanTextField(form, 'timezone', 60, true)
  const rawCurrency = cleanTextField(form, 'currencyCode', 3, true)
  const currency = rawCurrency ? rawCurrency.toUpperCase() : rawCurrency
  const logoFileId = cleanTextField(form, 'logoFileId', 36)
  const academicYearLabel = cleanTextField(form, 'academicYearLabel', 80)

  if (
    [legalName, address, phone, email, website, timezone, currency].some(v => v === undefined) ||
    !legalName ||
    !timezone ||
    !currency ||
    (email && !emailSchema.safeParse(email).success) ||
    !/^[A-Z]{3}$/.test(currency) ||
    (logoFileId && !isValidId(logoFileId))
  ) {
    return { error: 'Check the institution name, email, website URL, timezone, and 3-letter currency code (e.g. NPR).' }
  }

  const passPct = Number(form.get('passPercentage') || 40)
  const lateFine = Number(form.get('lateFinePerDay') || 0)
  const graceDays = Number(form.get('graceDays') || 7)

  const basePayload = {
    institution_id: institutionId,
    legal_name: legalName,
    address: address || null,
    phone: phone || null,
    email: email || null,
    website: website || null,
    timezone,
    currency_code: currency,
    academic_year_label: academicYearLabel || null,
    updated_at: new Date().toISOString(),
  }

  const extendedPayload = {
    ...basePayload,
    ...(logoFileId ? { logo_file_id: logoFileId } : {}),
    grading_config: {
      pass_percentage: Number.isFinite(passPct) ? Math.max(0, Math.min(100, passPct)) : 40,
      gpa_scale: 4.0,
      attendance_weight_pct: Number(form.get('attendanceWeightPct') || 5),
    },
    fee_config: {
      late_fine_per_day_paisa: Number.isFinite(lateFine) ? Math.max(0, Math.round(lateFine * 100)) : 0,
      grace_days: Number.isFinite(graceDays) ? Math.max(0, Math.round(graceDays)) : 7,
      receipt_prefix: makeReceiptPrefix(legalName),
    },
    notification_config: {
      absence_alert: form.get('absenceAlert') !== 'off',
      fee_reminder: form.get('feeReminder') !== 'off',
      exam_publish: form.get('examPublish') !== 'off',
      assignment_deadline: form.get('assignmentDeadline') !== 'off',
    },
  }

  let { error } = await ctx.client
    .from('institution_settings')
    .upsert(extendedPayload, { onConflict: 'institution_id' })

  let usedBaselineFallback = false
  if (isMissingColumnError(error)) {
    const retry = await ctx.client
      .from('institution_settings')
      .upsert(basePayload, { onConflict: 'institution_id' })
    error = retry.error
    usedBaselineFallback = !retry.error
  }

  if (error) {
    return { error: describeDbError(error, 'Institution settings could not be saved.') }
  }

  // Keep the institution display name synchronized when RLS permits updates on public.institutions.
  await ctx.client
    .from('institutions')
    .update({ name: legalName })
    .eq('id', institutionId)

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Administration',
    actionName: 'SETTINGS_UPDATED',
    resourceType: 'institution_settings',
    resourceId: institutionId,
    summary: `Updated institutional settings for ${legalName}`,
  })

  revalidatePath('/')
  return {
    message: usedBaselineFallback
      ? 'Institution settings saved (run pending Supabase migrations to enable extended grading/fee policy fields).'
      : 'Institution settings saved.',
  }
}

export async function saveAcademicYear(
  institutionId: string,
  recordId: string | null,
  form: FormData
): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'sessions.manage')
  if (!ctx) return { error: 'Administrator access is required.' }
  if (recordId && !isValidId(recordId)) return { error: 'Invalid academic year.' }

  const name = cleanTextField(form, 'name', 80, true)
  const startsOn = cleanTextField(form, 'startsOn', 10, true)
  const endsOn = cleanTextField(form, 'endsOn', 10, true)
  const isCurrent = form.get('isCurrent') === 'on'

  if (!name || !startsOn || !endsOn || !dateValue(startsOn) || !dateValue(endsOn) || endsOn <= startsOn) {
    return { error: 'Enter a name and a valid date range.' }
  }

  const values = { name, starts_on: startsOn, ends_on: endsOn, is_current: false }
  const result = recordId
    ? await ctx.client
        .from('academic_years')
        .update(values)
        .eq('institution_id', institutionId)
        .eq('id', recordId)
        .select('id')
        .maybeSingle()
    : await ctx.client
        .from('academic_years')
        .insert({ ...values, institution_id: institutionId })
        .select('id')
        .maybeSingle()

  if (result.error || !result.data) {
    return {
      error:
        result.error?.code === '23505'
          ? 'An academic year with that name already exists.'
          : describeDbError(result.error, 'Academic year could not be saved.'),
    }
  }

  if (isCurrent) {
    const { error } = await ctx.client.rpc('set_current_academic_year', {
      p_institution: institutionId,
      p_year: result.data.id,
    })
    if (error) {
      // Fallback: sequentially clear existing current flag and mark this year current.
      await ctx.client
        .from('academic_years')
        .update({ is_current: false })
        .eq('institution_id', institutionId)
        .eq('is_current', true)
      const { error: setErr } = await ctx.client
        .from('academic_years')
        .update({ is_current: true })
        .eq('institution_id', institutionId)
        .eq('id', result.data.id)
      if (setErr) {
        return { error: describeDbError(setErr, 'Year was saved, but could not be marked current. Try again.') }
      }
    }
  }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Academics',
    actionName: 'ACADEMIC_YEAR_SAVED',
    resourceType: 'academic_year',
    resourceId: result.data.id,
    summary: `Saved academic year ${name}`,
  })

  revalidatePath('/')
  return {}
}

export async function archiveAcademicYear(institutionId: string, yearId: string): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'sessions.manage')
  if (!ctx || !isValidId(yearId)) return { error: 'Administrator access is required.' }

  const { error } = await ctx.client
    .from('academic_years')
    .update({ archived_at: new Date().toISOString(), is_current: false })
    .eq('institution_id', institutionId)
    .eq('id', yearId)
    .is('archived_at', null)

  if (error) return { error: 'Academic year could not be archived.' }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Academics',
    actionName: 'ACADEMIC_YEAR_ARCHIVED',
    resourceType: 'academic_year',
    resourceId: yearId,
    summary: 'Archived completed academic year',
  })

  revalidatePath('/')
  return {}
}

export type FoundationRecordKind =
  | 'program'
  | 'semester'
  | 'class'
  | 'section'
  | 'subject'
  | 'teacher_class'
  | 'teacher_subject'

export async function saveFoundationRecord(
  institutionId: string,
  kind: FoundationRecordKind,
  recordId: string | null,
  form: FormData
): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'classes.manage')
  if (!ctx) return { error: 'Administrator access is required.' }
  if (recordId && !isValidId(recordId)) return { error: 'Invalid record.' }

  let table: string
  let values: Record<string, string | number | boolean | null>
  const optionalId = (name: string) => {
    const value = cleanTextField(form, name, 36)
    return !value
      ? { valid: true as const, value: null }
      : isValidId(value)
        ? { valid: true as const, value }
        : { valid: false as const, value: null }
  }

  if (kind === 'program') {
    table = 'programs'
    const code = cleanTextField(form, 'code', 20, true)
    const name = cleanTextField(form, 'name', 140, true)
    const award = cleanTextField(form, 'award', 100)
    const duration = cleanTextField(form, 'durationSemesters', 2, true)
    if (
      !code ||
      !name ||
      award === undefined ||
      !duration ||
      !/^\d{1,2}$/.test(duration) ||
      Number(duration) < 1 ||
      Number(duration) > 24
    ) {
      return { error: 'Check the program code, name and semester duration.' }
    }
    values = {
      institution_id: institutionId,
      code: code.toUpperCase(),
      name,
      award: award || null,
      duration_semesters: Number(duration),
      active: form.get('active') === 'on',
    }
  } else if (kind === 'semester') {
    table = 'semesters'
    const program = cleanTextField(form, 'programId', 36, true)
    const year = cleanTextField(form, 'academicYearId', 36, true)
    const name = cleanTextField(form, 'name', 80, true)
    const number = cleanTextField(form, 'semesterNumber', 2, true)
    const starts = cleanTextField(form, 'startsOn', 10)
    const ends = cleanTextField(form, 'endsOn', 10)
    if (
      !program ||
      !year ||
      !name ||
      !number ||
      !isValidId(program) ||
      !isValidId(year) ||
      !/^\d{1,2}$/.test(number) ||
      Number(number) < 1 ||
      Number(number) > 24 ||
      (starts && !dateValue(starts)) ||
      (ends && !dateValue(ends)) ||
      (starts && ends && ends <= starts)
    ) {
      return { error: 'Check the selected program, year and semester dates.' }
    }
    values = {
      institution_id: institutionId,
      program_id: program,
      academic_year_id: year,
      semester_number: Number(number),
      name,
      starts_on: starts || null,
      ends_on: ends || null,
    }
  } else if (kind === 'class') {
    table = 'classes'
    const program = cleanTextField(form, 'programId', 36, true)
    const year = cleanTextField(form, 'academicYearId', 36, true)
    const semester = optionalId('semesterId')
    const name = cleanTextField(form, 'name', 80, true)
    if (!program || !year || !name || !isValidId(program) || !isValidId(year) || !semester.valid) {
      return { error: 'Select a valid program, academic year and class name.' }
    }
    values = {
      institution_id: institutionId,
      program_id: program,
      academic_year_id: year,
      semester_id: semester.value,
      name,
      active: form.get('active') === 'on',
    }
  } else if (kind === 'section') {
    table = 'sections'
    const classId = cleanTextField(form, 'classId', 36, true)
    const code = cleanTextField(form, 'code', 30, true)
    const capacity = cleanTextField(form, 'capacity', 4)
    if (
      !classId ||
      !code ||
      !isValidId(classId) ||
      (capacity && (!/^\d{1,4}$/.test(capacity) || Number(capacity) < 1 || Number(capacity) > 5000))
    ) {
      return { error: 'Select a class and provide valid section details.' }
    }
    values = {
      institution_id: institutionId,
      class_id: classId,
      code,
      capacity: capacity ? Number(capacity) : null,
      active: form.get('active') === 'on',
    }
  } else if (kind === 'subject') {
    table = 'subjects'
    const program = optionalId('programId')
    const code = cleanTextField(form, 'code', 24, true)
    const name = cleanTextField(form, 'name', 140, true)
    const credit = cleanTextField(form, 'creditHours', 5)
    if (
      !program.valid ||
      !code ||
      !name ||
      (credit && (!/^\d{1,2}(\.\d)?$/.test(credit) || Number(credit) < 0.5 || Number(credit) > 99))
    ) {
      return { error: 'Check the subject details and credit hours.' }
    }
    values = {
      institution_id: institutionId,
      program_id: program.value,
      code: code.toUpperCase(),
      name,
      credit_hours: credit ? Number(credit) : null,
      active: form.get('active') === 'on',
    }
  } else if (kind === 'teacher_class' || kind === 'teacher_subject') {
    table = kind === 'teacher_class' ? 'teacher_class_assignments' : 'teacher_subject_assignments'
    const teacher = cleanTextField(form, 'teacherId', 36, true)
    const classId = cleanTextField(form, 'classId', 36, true)
    const year = cleanTextField(form, 'academicYearId', 36, true)
    const section = optionalId('sectionId')
    if (
      !teacher ||
      !classId ||
      !year ||
      !isValidId(teacher) ||
      !isValidId(classId) ||
      !isValidId(year) ||
      !section.valid
    ) {
      return { error: 'Select a valid teacher, class, year and section.' }
    }
    values = {
      institution_id: institutionId,
      teacher_id: teacher,
      class_id: classId,
      academic_year_id: year,
      section_id: section.value,
    }
    if (kind === 'teacher_subject') {
      const subject = cleanTextField(form, 'subjectId', 36, true)
      if (!subject || !isValidId(subject)) return { error: 'Select a valid subject.' }
      values.subject_id = subject
    }
  } else {
    return { error: 'Unsupported foundation record.' }
  }

  if (kind === 'class' && values.semester_id) {
    const { data: semester } = await ctx.client
      .from('semesters')
      .select('id')
      .eq('institution_id', institutionId)
      .eq('id', values.semester_id)
      .eq('program_id', values.program_id)
      .eq('academic_year_id', values.academic_year_id)
      .maybeSingle()
    if (!semester) return { error: 'The selected semester must belong to this program and academic year.' }
  }

  if (kind === 'teacher_class' || kind === 'teacher_subject') {
    const teacherId = String(values.teacher_id)
    const classId = String(values.class_id)
    const yearId = String(values.academic_year_id)
    const [teacherResult, classResult, yearResult] = await Promise.all([
      ctx.client
        .from('institution_staff')
        .select('id')
        .eq('institution_id', institutionId)
        .eq('id', teacherId)
        .eq('employee_type', 'teacher')
        .eq('employment_status', 'active')
        .maybeSingle(),
      ctx.client
        .from('classes')
        .select('program_id')
        .eq('institution_id', institutionId)
        .eq('id', classId)
        .eq('academic_year_id', yearId)
        .eq('active', true)
        .maybeSingle(),
      ctx.client
        .from('academic_years')
        .select('id')
        .eq('institution_id', institutionId)
        .eq('id', yearId)
        .is('archived_at', null)
        .maybeSingle(),
    ])
    if (!teacherResult.data || !classResult.data || !yearResult.data) {
      return { error: 'The teacher, class and academic year must be active in this institution.' }
    }
    if (values.section_id) {
      const { data: section } = await ctx.client
        .from('sections')
        .select('id')
        .eq('institution_id', institutionId)
        .eq('id', values.section_id)
        .eq('class_id', classId)
        .eq('active', true)
        .maybeSingle()
      if (!section) return { error: 'The selected section must belong to the selected class.' }
    }
    if (kind === 'teacher_subject') {
      const { data: subject } = await ctx.client
        .from('subjects')
        .select('id, program_id')
        .eq('institution_id', institutionId)
        .eq('id', values.subject_id)
        .eq('active', true)
        .maybeSingle()
      if (!subject || (subject.program_id && subject.program_id !== classResult.data.program_id)) {
        return { error: 'The subject must be active and available to the selected class program.' }
      }
    }
  }

  const clientAny = ctx.client as unknown as {
    from: (t: string) => {
      update: (v: unknown) => { eq: (a: string, b: string) => { eq: (a: string, b: string) => { select: (c: string) => { maybeSingle: () => Promise<{ data: { id: string } | null; error: { code?: string } | null }> } } } }
      insert: (v: unknown) => { select: (c: string) => { maybeSingle: () => Promise<{ data: { id: string } | null; error: { code?: string } | null }> } }
    }
  }
  const result = recordId
    ? await clientAny.from(table).update(values).eq('institution_id', institutionId).eq('id', recordId).select('id').maybeSingle()
    : await clientAny.from(table).insert(values).select('id').maybeSingle()

  if (result.error || !result.data) {
    return {
      error:
        result.error?.code === '23505'
          ? 'This record already exists.'
          : describeDbError(result.error, 'The record could not be saved.'),
    }
  }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Academics',
    actionName: `FOUNDATION_${kind.toUpperCase()}_SAVED`,
    resourceType: table,
    resourceId: result.data.id,
    summary: `Saved ${kind} configuration`,
  })

  revalidatePath('/')
  return {}
}

export async function linkStudentGuardian(
  institutionId: string,
  studentId: string,
  form: FormData
): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'parents.manage')
  if (!ctx) return { error: 'Administrator access is required.' }

  const name = cleanTextField(form, 'fullName', 150, true)
  const email = cleanTextField(form, 'email', 254)
  const phone = cleanTextField(form, 'phone', 40)
  const relationship = cleanTextField(form, 'relationship', 60, true)

  if (
    !isValidId(studentId) ||
    !name ||
    !relationship ||
    (email && !emailSchema.safeParse(email).success)
  ) {
    return { error: 'Check the student and guardian contact details.' }
  }

  const { data: guardian, error: guardianError } = await ctx.client
    .from('guardians')
    .insert({
      institution_id: institutionId,
      full_name: name,
      email: email || null,
      phone: phone || null,
      relationship,
    })
    .select('id')
    .single()

  if (guardianError || !guardian) return { error: 'Guardian record could not be created.' }

  const { error } = await ctx.client.from('student_guardians').insert({
    institution_id: institutionId,
    student_id: studentId,
    guardian_id: guardian.id,
    relationship,
    is_primary: form.get('isPrimary') === 'on',
  })

  if (error) {
    return { error: 'Guardian was created, but could not be linked. Please retry the relationship.' }
  }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Administration',
    actionName: 'GUARDIAN_LINKED_TO_STUDENT',
    resourceType: 'student_guardian',
    resourceId: studentId,
    metadata: { guardianId: guardian.id, relationship },
    summary: `Registered guardian ${name} for student`,
  })

  revalidatePath('/')
  return {}
}

export async function archiveStudent(institutionId: string, studentId: string): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'students.write')
  if (!ctx) return { error: 'Administrator access is required.' }
  if (!isValidId(studentId)) return { error: 'Invalid student record.' }

  const { data, error } = await ctx.client
    .from('students')
    .update({ archived_at: new Date().toISOString(), active: false, status: 'archived' })
    .eq('institution_id', institutionId)
    .eq('id', studentId)
    .is('archived_at', null)
    .select('id, full_name')
    .maybeSingle()

  if (error || !data) return { error: 'Student record could not be archived.' }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Administration',
    actionName: 'STUDENT_ARCHIVED',
    resourceType: 'student',
    resourceId: studentId,
    summary: `Archived student ${data.full_name}`,
  })

  revalidatePath('/')
  return {}
}

export async function updateStudentFoundationProfile(
  institutionId: string,
  studentId: string,
  form: FormData
): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'students.write')
  if (!ctx) return { error: 'Administrator access is required.' }
  if (!isValidId(studentId)) return { error: 'Invalid student record.' }

  const dateOfBirth = cleanTextField(form, 'dateOfBirth', 10)
  const gender = cleanTextField(form, 'gender', 30)
  const email = cleanTextField(form, 'email', 254)
  const phone = cleanTextField(form, 'phone', 40)
  const address = cleanTextField(form, 'address', 500)
  const rollNumber = cleanTextField(form, 'rollNumber', 30)
  const program = cleanTextField(form, 'programId', 36)
  const year = cleanTextField(form, 'academicYearId', 36)
  const classId = cleanTextField(form, 'classId', 36)
  const section = cleanTextField(form, 'sectionId', 36)
  const photoFileId = cleanTextField(form, 'photoFileId', 36)
  const ids = [program, year, classId, section, photoFileId]

  if (
    [dateOfBirth, gender, email, phone, address, rollNumber, ...ids].some(v => v === undefined) ||
    (dateOfBirth && !dateValue(dateOfBirth)) ||
    (gender && !['female', 'male', 'non_binary', 'prefer_not_to_say'].includes(gender)) ||
    (email && !emailSchema.safeParse(email).success) ||
    ids.some(v => v && !isValidId(v))
  ) {
    return { error: 'Check the profile fields and academic relationships.' }
  }

  if (section && !classId) return { error: 'A section must be attached to a class.' }

  if (classId) {
    let classQuery = ctx.client
      .from('classes')
      .select('id, program_id, academic_year_id')
      .eq('institution_id', institutionId)
      .eq('id', classId)
    if (program) classQuery = classQuery.eq('program_id', program)
    if (year) classQuery = classQuery.eq('academic_year_id', year)
    const { data: classRecord } = await classQuery.maybeSingle()
    if (!classRecord) return { error: 'The selected class must belong to the chosen program and academic year.' }

    if (section) {
      const { data: sectionRecord } = await ctx.client
        .from('sections')
        .select('id')
        .eq('institution_id', institutionId)
        .eq('id', section)
        .eq('class_id', classId)
        .maybeSingle()
      if (!sectionRecord) return { error: 'The selected section must belong to the selected class.' }
    }
  }

  const { error } = await ctx.client
    .from('students')
    .update({
      date_of_birth: dateOfBirth || null,
      gender: gender || null,
      email: email || null,
      phone: phone || null,
      address: address || null,
      ...(rollNumber !== null ? { roll_number: rollNumber } : {}),
      program_id: program || null,
      academic_year_id: year || null,
      class_id: classId || null,
      section_id: section || null,
      ...(photoFileId ? { photo_file_id: photoFileId } : {}),
    })
    .eq('institution_id', institutionId)
    .eq('id', studentId)

  if (error) return { error: describeDbError(error, 'Student profile could not be saved.') }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Administration',
    actionName: 'STUDENT_PROFILE_UPDATED',
    resourceType: 'student',
    resourceId: studentId,
    summary: 'Updated student profile and academic placement',
  })

  revalidatePath('/')
  return {}
}

export async function linkGuardianAccount(institutionId: string, form: FormData): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'parents.manage')
  if (!ctx) return { error: 'Administrator access is required.' }

  const guardianId = cleanTextField(form, 'guardianId', 36, true)
  const userId = cleanTextField(form, 'userId', 36, true)
  if (!guardianId || !userId || !isValidId(guardianId) || !isValidId(userId)) {
    return { error: 'Select a guardian and an active parent account.' }
  }

  const [{ data: guardian }, { data: member }] = await Promise.all([
    ctx.client.from('guardians').select('id, full_name').eq('institution_id', institutionId).eq('id', guardianId).maybeSingle(),
    ctx.client.from('institution_memberships').select('user_id').eq('institution_id', institutionId).eq('user_id', userId).eq('role', 'parent').eq('active', true).maybeSingle(),
  ])

  if (!guardian || !member) return { error: 'The guardian or parent account is not active in this institution.' }

  const verifiedAt = new Date().toISOString()
  const { error: guardianError } = await ctx.client
    .from('guardians')
    .update({ user_id: userId, verified_at: verifiedAt })
    .eq('institution_id', institutionId)
    .eq('id', guardianId)

  if (guardianError) return { error: 'The guardian account could not be linked.' }

  const { error: relationshipError } = await ctx.client
    .from('student_guardians')
    .update({ verified_at: verifiedAt })
    .eq('institution_id', institutionId)
    .eq('guardian_id', guardianId)

  if (relationshipError) {
    return { error: 'Account linked, but guardian relationships could not be verified. Please retry.' }
  }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Security',
    actionName: 'GUARDIAN_ACCOUNT_VERIFIED',
    resourceType: 'guardian',
    resourceId: guardianId,
    metadata: { linkedUserId: userId },
    summary: `Verified and linked parent account to ${guardian.full_name}`,
  })

  revalidatePath('/')
  return {}
}

export async function linkTeacherAccount(institutionId: string, form: FormData): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'teachers.write')
  if (!ctx) return { error: 'Administrator access is required.' }

  const staffId = cleanTextField(form, 'staffId', 36, true)
  const userId = cleanTextField(form, 'userId', 36, true)
  if (!staffId || !userId || !isValidId(staffId) || !isValidId(userId)) {
    return { error: 'Select a teacher and an active teacher account.' }
  }

  const [{ data: staff }, { data: member }] = await Promise.all([
    ctx.client
      .from('institution_staff')
      .select('id, full_name')
      .eq('institution_id', institutionId)
      .eq('id', staffId)
      .eq('employee_type', 'teacher')
      .eq('employment_status', 'active')
      .maybeSingle(),
    ctx.client
      .from('institution_memberships')
      .select('user_id')
      .eq('institution_id', institutionId)
      .eq('user_id', userId)
      .eq('role', 'teacher')
      .eq('active', true)
      .maybeSingle(),
  ])

  if (!staff || !member) return { error: 'The teacher or teacher account is not active in this institution.' }

  const { error } = await ctx.client
    .from('institution_staff')
    .update({ user_id: userId })
    .eq('institution_id', institutionId)
    .eq('id', staffId)

  if (error) return { error: 'The teacher account could not be linked.' }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Security',
    actionName: 'TEACHER_ACCOUNT_LINKED',
    resourceType: 'institution_staff',
    resourceId: staffId,
    metadata: { linkedUserId: userId },
    summary: `Linked teacher account to ${staff.full_name}`,
  })

  revalidatePath('/')
  return {}
}

export async function linkStudentAccount(institutionId: string, form: FormData): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'students.write')
  if (!ctx) return { error: 'Administrator access is required.' }

  const studentId = cleanTextField(form, 'studentId', 36, true)
  const userId = cleanTextField(form, 'userId', 36, true)
  if (!studentId || !userId || !isValidId(studentId) || !isValidId(userId)) {
    return { error: 'Select a student record and an active student user account.' }
  }

  const [{ data: stu }, { data: mem }] = await Promise.all([
    ctx.client.from('students').select('id, full_name').eq('institution_id', institutionId).eq('id', studentId).is('archived_at', null).maybeSingle(),
    ctx.client.from('institution_memberships').select('user_id').eq('institution_id', institutionId).eq('user_id', userId).eq('role', 'student').eq('active', true).maybeSingle(),
  ])

  if (!stu || !mem) return { error: 'The student record or student membership is not active in this institution.' }

  const { error } = await ctx.client
    .from('students')
    .update({ user_id: userId })
    .eq('institution_id', institutionId)
    .eq('id', studentId)

  if (error) return { error: 'Could not link student account. That account may already be linked to another student.' }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Security',
    actionName: 'STUDENT_ACCOUNT_LINKED',
    resourceType: 'student',
    resourceId: studentId,
    metadata: { linkedUserId: userId },
    summary: `Verified and linked student login account to ${stu.full_name}`,
  })

  revalidatePath('/')
  return {}
}

export async function inviteInstitutionAccount(
  institutionId: string,
  form: FormData
): Promise<{ error?: string; message?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'users.manage')
  if (!ctx) return { error: 'Administrator access is required.' }

  const email = cleanTextField(form, 'email', 254, true)?.toLowerCase()
  const role = cleanTextField(form, 'role', 24, true)
  const fullName = cleanTextField(form, 'fullName', 150)

  if (!email || !emailSchema.safeParse(email).success || !role || !(INSTITUTION_ROLES as readonly string[]).includes(role)) {
    return { error: 'Enter a valid email address and institution role.' }
  }

  if (role === 'super_admin' && ctx.role !== 'super_admin') {
    return { error: 'Only a Super Administrator can invite another Super Administrator.' }
  }

  const admin = createSupabaseAdminClient()
  if (!admin) {
    return { error: 'Secure account invitations require the server-side invitation service to be configured.' }
  }

  const { data, error } = await admin.auth.admin.inviteUserByEmail(email)
  if (error || !data.user) {
    return { error: 'The invitation could not be sent. Verify the address and confirm it is not already registered.' }
  }

  const { error: membershipError } = await ctx.client.from('institution_memberships').upsert(
    { institution_id: institutionId, user_id: data.user.id, role, active: true },
    { onConflict: 'institution_id,user_id' }
  )

  if (membershipError) {
    return { error: `Invitation sent, but institution access could not be assigned. Account ID: ${data.user.id}` }
  }

  await admin.from('user_profiles').upsert(
    {
      user_id: data.user.id,
      institution_id: institutionId,
      email,
      full_name: fullName || null,
      account_status: 'active',
    },
    { onConflict: 'user_id' }
  )

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Security',
    actionName: 'USER_INVITED',
    resourceType: 'institution_membership',
    resourceId: data.user.id,
    metadata: { email, role },
    summary: `Invited ${email} with ${role} role`,
  })

  revalidatePath('/')
  return { message: `Invitation sent to ${email} with ${role} access.` }
}

export async function setMembershipRole(institutionId: string, form: FormData): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'roles.manage')
  if (!ctx) return { error: 'Administrator access is required.' }

  const userId = cleanTextField(form, 'userId', 36, true)
  const role = cleanTextField(form, 'role', 24, true)
  if (!userId || !isValidId(userId) || !role || !(INSTITUTION_ROLES as readonly string[]).includes(role)) {
    return { error: 'Enter a valid existing account ID and role.' }
  }

  if (role === 'super_admin' && ctx.role !== 'super_admin') {
    return { error: 'Only a platform Super Administrator can assign the Super Administrator role.' }
  }

  // Protect existing Super Admin accounts against demotion or tampering
  const { data: existing } = await ctx.client
    .from('institution_memberships')
    .select('role')
    .eq('institution_id', institutionId)
    .eq('user_id', userId)
    .maybeSingle()

  if (existing?.role === 'super_admin' && role !== 'super_admin') {
    return { error: 'Protected Super Admin identities cannot be demoted through ordinary role management.' }
  }

  const { error } = await ctx.client
    .from('institution_memberships')
    .upsert({ institution_id: institutionId, user_id: userId, role, active: true }, { onConflict: 'institution_id,user_id' })

  if (error) return { error: error.message || 'Role could not be assigned. Confirm that this account exists.' }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Security',
    actionName: 'ROLE_ASSIGNED',
    resourceType: 'institution_membership',
    resourceId: userId,
    metadata: { newRole: role },
    summary: `Assigned role ${role} to user ${userId}`,
  })

  revalidatePath('/')
  return {}
}

export async function setAccountActivation(
  institutionId: string,
  userId: string,
  active: boolean
): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'users.manage')
  if (!ctx || !isValidId(userId)) return { error: 'Administrator access is required.' }

  if (userId === ctx.userId && !active) {
    return { error: 'You cannot deactivate your own active administrator session.' }
  }

  // Protect Super Admin accounts from suspension/deactivation through ordinary UI
  const { data: targetMem } = await ctx.client
    .from('institution_memberships')
    .select('role')
    .eq('institution_id', institutionId)
    .eq('user_id', userId)
    .maybeSingle()

  if (targetMem?.role === 'super_admin' && !active) {
    return { error: 'Protected Super Admin identities cannot be suspended or deactivated through ordinary user management.' }
  }

  const { error: memErr } = await ctx.client
    .from('institution_memberships')
    .update({ active })
    .eq('institution_id', institutionId)
    .eq('user_id', userId)

  if (memErr) return { error: memErr.message || 'Could not update membership status.' }

  await ctx.client
    .from('user_profiles')
    .upsert(
      {
        user_id: userId,
        institution_id: institutionId,
        account_status: active ? 'active' : 'deactivated',
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    )

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Security',
    actionName: active ? 'ACCOUNT_ACTIVATED' : 'ACCOUNT_DEACTIVATED',
    resourceType: 'user_account',
    resourceId: userId,
    summary: `${active ? 'Activated' : 'Deactivated'} user account ${userId}`,
  })

  revalidatePath('/')
  return {}
}
