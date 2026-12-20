'use server'

import { revalidatePath } from 'next/cache'
import { getAuthorizedContext } from '@/lib/auth-context'
import { recordAuditLog } from '@/lib/audit'
import { cleanTextField, dateSchema, emailSchema, parseCsvLine, uuidSchema } from '@/lib/validation'
import { nepalDateKey } from '@/lib/nepal-date'

function describeStudentDbError(
  error: { code?: string; message?: string } | null | undefined,
  fallback: string
): string {
  if (!error) return fallback
  if (error.code === '23505') return 'That admission number or roll number is already in use.'
  if (error.code === '23503') {
    return 'Selected class, section, program, or academic year does not match. Choose a section that belongs to the selected class.'
  }
  if (error.code === '23514') {
    return 'One or more student fields failed validation (check date format, gender, email, or field lengths).'
  }
  if (error.code === '42501') {
    return 'Permission denied by security policy. Ensure your account has student registration permissions.'
  }
  if (error.code === '42703' || error.code === 'PGRST204') {
    return `${fallback} Database schema needs pending Supabase migrations applied.`
  }
  return error.message ? `${fallback} (${error.message.slice(0, 140)})` : fallback
}

function isMissingColumnError(error: { code?: string } | null | undefined): boolean {
  return Boolean(error && (error.code === '42703' || error.code === 'PGRST204'))
}

function generateAdmissionNumber(): string {
  const year = nepalDateKey().slice(0, 4)
  const suffix = crypto.randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase()
  return `STU-${year}-${suffix}`
}

export async function createStudentDirect(
  institutionId: string,
  form: FormData
): Promise<{ error?: string; message?: string; studentId?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'students.write')
  if (!ctx) return { error: 'Administrator or staff access is required.' }

  const fullName = cleanTextField(form, 'fullName', 150, true)
  const admissionNumber = cleanTextField(form, 'admissionNumber', 40) || generateAdmissionNumber()
  const rollNumber = cleanTextField(form, 'rollNumber', 30)
  const rawProgramName = cleanTextField(form, 'program', 140)
  let programId = cleanTextField(form, 'programId', 36)
  let academicYearId = cleanTextField(form, 'academicYearId', 36)
  const classId = cleanTextField(form, 'classId', 36)
  const sectionId = cleanTextField(form, 'sectionId', 36)
  const dateOfBirth = cleanTextField(form, 'dateOfBirth', 10)
  const gender = cleanTextField(form, 'gender', 30)
  const email = cleanTextField(form, 'email', 254)
  const phone = cleanTextField(form, 'phone', 40)
  const address = cleanTextField(form, 'address', 500)
  const bloodGroup = cleanTextField(form, 'bloodGroup', 10)
  const batchLabel = cleanTextField(form, 'batchLabel', 40)
  const admissionDate = cleanTextField(form, 'admissionDate', 10) || nepalDateKey()
  const photoFileId = cleanTextField(form, 'photoFileId', 36)

  const validGenders = new Set(['female', 'male', 'non_binary', 'prefer_not_to_say'])

  if (
    !fullName ||
    (dateOfBirth && !dateSchema.safeParse(dateOfBirth).success) ||
    !dateSchema.safeParse(admissionDate).success ||
    (gender && !validGenders.has(gender)) ||
    (email && !emailSchema.safeParse(email).success) ||
    [programId, academicYearId, classId, sectionId, photoFileId].some(
      id => id && !uuidSchema.safeParse(id).success
    )
  ) {
    return { error: 'Check student name, dates (YYYY-MM-DD), gender, email, and academic assignments.' }
  }

  if (sectionId && !classId) {
    return { error: 'Please select a class before choosing a section.' }
  }

  // Validate and auto-resolve relational hierarchy so composite FKs never fail silently.
  let resolvedProgramName = rawProgramName || ''
  if (classId) {
    const { data: cls } = await ctx.client
      .from('classes')
      .select('id, name, program_id, academic_year_id')
      .eq('institution_id', institutionId)
      .eq('id', classId)
      .maybeSingle()

    if (!cls) {
      return { error: 'The selected class does not belong to this institution.' }
    }
    if (!programId && cls.program_id) programId = cls.program_id
    if (!academicYearId && cls.academic_year_id) academicYearId = cls.academic_year_id

    if (sectionId) {
      const { data: sec } = await ctx.client
        .from('sections')
        .select('id')
        .eq('institution_id', institutionId)
        .eq('id', sectionId)
        .eq('class_id', classId)
        .maybeSingle()
      if (!sec) {
        return { error: 'The selected section does not belong to the selected class. Please pick a valid section or leave it Unassigned.' }
      }
    }
  }

  if (programId) {
    const { data: prog } = await ctx.client
      .from('programs')
      .select('id, name')
      .eq('institution_id', institutionId)
      .eq('id', programId)
      .maybeSingle()
    if (!prog) return { error: 'The selected program does not belong to this institution.' }
    if (!resolvedProgramName) resolvedProgramName = prog.name
  } else if (resolvedProgramName) {
    const { data: matchedProg } = await ctx.client
      .from('programs')
      .select('id, name')
      .eq('institution_id', institutionId)
      .ilike('name', resolvedProgramName)
      .limit(1)
      .maybeSingle()
    if (matchedProg) {
      programId = matchedProg.id
      resolvedProgramName = matchedProg.name
    }
  }

  if (!resolvedProgramName) {
    return { error: 'Enter or select a program name for the student.' }
  }

  if (academicYearId) {
    const { data: yr } = await ctx.client
      .from('academic_years')
      .select('id')
      .eq('institution_id', institutionId)
      .eq('id', academicYearId)
      .maybeSingle()
    if (!yr) return { error: 'The selected academic year does not belong to this institution.' }
  }

  // Enforce unique roll number within the same class, section, and academic year.
  if (rollNumber && classId && academicYearId) {
    let rollQuery = ctx.client
      .from('students')
      .select('id, full_name')
      .eq('institution_id', institutionId)
      .eq('class_id', classId)
      .eq('academic_year_id', academicYearId)
      .eq('roll_number', rollNumber)
      .is('archived_at', null)
    rollQuery = sectionId ? rollQuery.eq('section_id', sectionId) : rollQuery.is('section_id', null)
    const { data: dupRoll } = await rollQuery.limit(1).maybeSingle()
    if (dupRoll) {
      return { error: `Roll number ${rollNumber} is already assigned to ${dupRoll.full_name} in this class/section.` }
    }
  }

  const basePayload = {
    institution_id: institutionId,
    admission_number: admissionNumber,
    roll_number: rollNumber || null,
    full_name: fullName,
    program: resolvedProgramName,
    program_id: programId || null,
    academic_year_id: academicYearId || null,
    class_id: classId || null,
    section_id: sectionId || null,
    date_of_birth: dateOfBirth || null,
    gender: gender || null,
    email: email || null,
    phone: phone || null,
    address: address || null,
    blood_group: bloodGroup || null,
    batch_label: batchLabel || null,
    enrolled_on: admissionDate,
    active: true,
  }

  const extendedPayload = {
    ...basePayload,
    admission_date: admissionDate,
    photo_file_id: photoFileId || null,
    status: 'active',
  }

  let insertResult = await ctx.client
    .from('students')
    .insert(extendedPayload)
    .select('id')
    .single()

  if (isMissingColumnError(insertResult.error)) {
    insertResult = await ctx.client
      .from('students')
      .insert(basePayload)
      .select('id')
      .single()
  }

  const { data: created, error } = insertResult

  if (error || !created) {
    return {
      error: describeStudentDbError(error, 'Could not create student record.'),
    }
  }

  const warnings: string[] = []

  // Record initial enrollment history if academicYearId provided
  if (academicYearId) {
    const { error: enrollErr } = await ctx.client.from('student_enrollments').insert({
      institution_id: institutionId,
      student_id: created.id,
      academic_year_id: academicYearId,
      program_id: programId || null,
      class_id: classId || null,
      section_id: sectionId || null,
      roll_number: rollNumber || null,
      batch_label: batchLabel || null,
      status: 'active',
      enrolled_on: admissionDate,
    })
    if (enrollErr) {
      warnings.push('enrollment history could not be logged')
    }
  }

  // Optional guardian quick creation + safe rollback if linking fails
  const guardianName = cleanTextField(form, 'guardianName', 150)
  const guardianPhone = cleanTextField(form, 'guardianPhone', 40)
  const guardianEmail = cleanTextField(form, 'guardianEmail', 254)
  if (guardianName) {
    const { data: g, error: gErr } = await ctx.client
      .from('guardians')
      .insert({
        institution_id: institutionId,
        full_name: guardianName,
        phone: guardianPhone || null,
        email: guardianEmail && emailSchema.safeParse(guardianEmail).success ? guardianEmail : null,
        relationship: 'Parent / Guardian',
      })
      .select('id')
      .single()
    if (g && !gErr) {
      const { error: linkErr } = await ctx.client.from('student_guardians').insert({
        institution_id: institutionId,
        student_id: created.id,
        guardian_id: g.id,
        relationship: 'Parent / Guardian',
        is_primary: true,
      })
      if (linkErr) {
        await ctx.client.from('guardians').delete().eq('id', g.id).eq('institution_id', institutionId)
        warnings.push('guardian link could not be created')
      }
    } else if (gErr) {
      warnings.push('guardian record could not be created')
    }
  }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Administration',
    actionName: 'STUDENT_CREATED',
    resourceType: 'student',
    resourceId: created.id,
    metadata: { admissionNumber, programName: resolvedProgramName },
    summary: `Registered student ${fullName} (${admissionNumber})`,
  })

  revalidatePath('/')
  return {
    studentId: created.id,
    message:
      warnings.length > 0
        ? `Student ${fullName} (${admissionNumber}) registered, but note: ${warnings.join('; ')}.`
        : `Student ${fullName} (${admissionNumber}) registered successfully.`,
  }
}

export async function importStudentsCsv(
  institutionId: string,
  csvText: string,
  defaultProgram: string
): Promise<{ error?: string; importedCount?: number; skippedCount?: number; errors?: string[] }> {
  const ctx = await getAuthorizedContext(institutionId, 'students.write')
  if (!ctx) return { error: 'Administrator access is required for CSV student import.' }

  const lines = csvText
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean)

  if (lines.length < 2) {
    return { error: 'CSV must contain a header row and at least one student row.' }
  }
  if (lines.length > 501) {
    return { error: 'Import batches are limited to 500 students per upload.' }
  }

  const headers = parseCsvLine(lines[0]).map(h => h.toLowerCase().replace(/\s+/g, '_'))
  const idx = (names: string[]) => headers.findIndex(h => names.includes(h))
  const iName = idx(['full_name', 'name', 'student_name'])
  const iAdm = idx(['admission_number', 'admission_no', 'adm_no'])
  const iRoll = idx(['roll_number', 'roll_no', 'roll'])
  const iProg = idx(['program', 'course', 'faculty'])
  const iEmail = idx(['email'])
  const iPhone = idx(['phone', 'mobile', 'contact'])
  const iDob = idx(['date_of_birth', 'dob'])
  const iAddress = idx(['address'])

  if (iName < 0) {
    return { error: 'CSV header must include a full_name (or name) column.' }
  }

  let importedCount = 0
  let skippedCount = 0
  const rowErrors: string[] = []

  for (let rowIdx = 1; rowIdx < lines.length; rowIdx++) {
    const cols = parseCsvLine(lines[rowIdx])
    const fullName = (cols[iName] || '').trim().slice(0, 150)
    if (!fullName) {
      skippedCount++
      rowErrors.push(`Row ${rowIdx + 1}: Missing student name`)
      continue
    }

    const admissionNumber =
      (iAdm >= 0 ? cols[iAdm] : '')?.trim().slice(0, 40) ||
      generateAdmissionNumber()
    const program = (iProg >= 0 ? cols[iProg] : '')?.trim().slice(0, 140) || defaultProgram || 'General'
    const rollNumber = iRoll >= 0 ? cols[iRoll]?.trim().slice(0, 30) || null : null
    const email = iEmail >= 0 ? cols[iEmail]?.trim().slice(0, 254) || null : null
    const phone = iPhone >= 0 ? cols[iPhone]?.trim().slice(0, 40) || null : null
    const dobRaw = iDob >= 0 ? cols[iDob]?.trim() || null : null
    const dob = dobRaw && dateSchema.safeParse(dobRaw).success ? dobRaw : null
    const address = iAddress >= 0 ? cols[iAddress]?.trim().slice(0, 500) || null : null

    const { error } = await ctx.client.from('students').insert({
      institution_id: institutionId,
      admission_number: admissionNumber,
      roll_number: rollNumber,
      full_name: fullName,
      program,
      email: email && emailSchema.safeParse(email).success ? email : null,
      phone,
      date_of_birth: dob,
      address,
      active: true,
      status: 'active',
    })

    if (error) {
      skippedCount++
      rowErrors.push(`Row ${rowIdx + 1} (${fullName}): ${error.code === '23505' ? 'Duplicate admission number' : 'Insert failed'}`)
    } else {
      importedCount++
    }
  }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Administration',
    actionName: 'STUDENTS_CSV_IMPORTED',
    resourceType: 'student_batch',
    metadata: { importedCount, skippedCount },
    summary: `Imported ${importedCount} students via CSV (${skippedCount} skipped)`,
  })

  revalidatePath('/')
  return { importedCount, skippedCount, errors: rowErrors.slice(0, 10) }
}
