'use server'

import { revalidatePath } from 'next/cache'
import { getAuthorizedContext } from '@/lib/auth-context'
import { recordAuditLog } from '@/lib/audit'
import { cleanTextField, dateSchema, emailSchema, parseCsvLine, uuidSchema } from '@/lib/validation'
import { nepalDateKey } from '@/lib/nepal-date'

export async function createStudentDirect(
  institutionId: string,
  form: FormData
): Promise<{ error?: string; studentId?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'students.write')
  if (!ctx) return { error: 'Administrator or staff access is required.' }

  const fullName = cleanTextField(form, 'fullName', 150, true)
  const admissionNumber = cleanTextField(form, 'admissionNumber', 40) ||
    `HCC-${nepalDateKey().slice(0, 4)}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`
  const rollNumber = cleanTextField(form, 'rollNumber', 30)
  const programName = cleanTextField(form, 'program', 140, true)
  const programId = cleanTextField(form, 'programId', 36)
  const academicYearId = cleanTextField(form, 'academicYearId', 36)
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

  if (
    !fullName ||
    !programName ||
    (dateOfBirth && !dateSchema.safeParse(dateOfBirth).success) ||
    !dateSchema.safeParse(admissionDate).success ||
    (email && !emailSchema.safeParse(email).success) ||
    [programId, academicYearId, classId, sectionId, photoFileId].some(
      id => id && !uuidSchema.safeParse(id).success
    )
  ) {
    return { error: 'Check student name, program, dates, email, and academic assignments.' }
  }

  const { data: created, error } = await ctx.client
    .from('students')
    .insert({
      institution_id: institutionId,
      admission_number: admissionNumber,
      roll_number: rollNumber || null,
      full_name: fullName,
      program: programName,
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
      admission_date: admissionDate,
      enrolled_on: admissionDate,
      photo_file_id: photoFileId || null,
      active: true,
      status: 'active',
    })
    .select('id')
    .single()

  if (error || !created) {
    return {
      error:
        error?.code === '23505'
          ? 'That admission number is already in use.'
          : 'Could not create student record.',
    }
  }

  // Also record initial enrollment history if academicYearId provided
  if (academicYearId) {
    await ctx.client.from('student_enrollments').insert({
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
  }

  // Optional guardian quick creation
  const guardianName = cleanTextField(form, 'guardianName', 150)
  const guardianPhone = cleanTextField(form, 'guardianPhone', 40)
  const guardianEmail = cleanTextField(form, 'guardianEmail', 254)
  if (guardianName) {
    const { data: g } = await ctx.client
      .from('guardians')
      .insert({
        institution_id: institutionId,
        full_name: guardianName,
        phone: guardianPhone || null,
        email: guardianEmail || null,
        relationship: 'Parent / Guardian',
      })
      .select('id')
      .single()
    if (g) {
      await ctx.client.from('student_guardians').insert({
        institution_id: institutionId,
        student_id: created.id,
        guardian_id: g.id,
        relationship: 'Parent / Guardian',
        is_primary: true,
      })
    }
  }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Administration',
    actionName: 'STUDENT_CREATED',
    resourceType: 'student',
    resourceId: created.id,
    metadata: { admissionNumber, programName },
    summary: `Registered student ${fullName} (${admissionNumber})`,
  })

  revalidatePath('/')
  return { studentId: created.id }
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
      `HCC-${nepalDateKey().slice(0, 4)}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`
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
