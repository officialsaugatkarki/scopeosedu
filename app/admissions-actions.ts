'use server'

import { revalidatePath } from 'next/cache'
import { getAuthorizedContext } from '@/lib/auth-context'
import { recordAuditLog } from '@/lib/audit'
import { nepalDateKey } from '@/lib/nepal-date'
import { cleanTextField, dateSchema, emailSchema, uuidSchema } from '@/lib/validation'

export async function registerAdmission(institutionId: string, form: FormData): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'admissions.read')
  if (!ctx) return { error: 'You do not have permission to register applications.' }

  const fullName = cleanTextField(form, 'fullName', 150, true)
  const dateOfBirth = cleanTextField(form, 'dateOfBirth', 10, true)
  const gender = cleanTextField(form, 'gender', 50)
  const address = cleanTextField(form, 'address', 500)
  const previousInstitution = cleanTextField(form, 'previousInstitution', 200)
  const previousQualifications = cleanTextField(form, 'previousQualifications', 500)
  const desiredProgram = cleanTextField(form, 'desiredProgram', 150, true)
  const guardianName = cleanTextField(form, 'guardianName', 150, true)
  const guardianPhone = cleanTextField(form, 'guardianPhone', 30, true)
  const guardianEmail = cleanTextField(form, 'guardianEmail', 254)
  const campaignId = cleanTextField(form, 'campaignId', 36)

  const values = [
    fullName,
    dateOfBirth,
    gender,
    address,
    previousInstitution,
    previousQualifications,
    desiredProgram,
    guardianName,
    guardianPhone,
    guardianEmail,
  ]

  if (
    values.some(v => v === undefined) ||
    !dateOfBirth ||
    !dateSchema.safeParse(dateOfBirth).success ||
    dateOfBirth < '1900-01-01' ||
    dateOfBirth > nepalDateKey() ||
    !guardianPhone ||
    guardianPhone.length < 3 ||
    (guardianEmail && !emailSchema.safeParse(guardianEmail).success) ||
    (campaignId && !uuidSchema.safeParse(campaignId).success)
  ) {
    return { error: 'Check the required fields, date of birth, phone number and email address.' }
  }

  const appNo = `APP-${nepalDateKey().slice(0, 4)}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`

  const { data: created, error } = await ctx.client
    .from('admission_applications')
    .insert({
      institution_id: institutionId,
      application_number: appNo,
      full_name: fullName,
      date_of_birth: dateOfBirth,
      gender,
      address,
      previous_institution: previousInstitution,
      previous_qualifications: previousQualifications,
      desired_program: desiredProgram,
      guardian_name: guardianName,
      guardian_phone: guardianPhone,
      guardian_email: guardianEmail,
      campaign_id: campaignId || null,
    })
    .select('id')
    .single()

  if (error || !created) return { error: 'The application could not be saved. Please try again.' }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Admissions',
    actionName: 'ADMISSION_REGISTERED',
    resourceType: 'admission_application',
    resourceId: created.id,
    metadata: { applicationNumber: appNo, desiredProgram },
    summary: `Registered admission application ${appNo} for ${fullName}`,
  })

  revalidatePath('/')
  return {}
}

export async function convertAdmission(institutionId: string, applicationId: string): Promise<{ error?: string }> {
  if (!uuidSchema.safeParse(applicationId).success) return { error: 'Invalid application.' }
  const ctx = await getAuthorizedContext(institutionId, 'admissions.convert')
  if (!ctx) return { error: 'You do not have permission to register students.' }

  const { data: application, error: lookupError } = await ctx.client
    .from('admission_applications')
    .select('id, full_name, status')
    .eq('id', applicationId)
    .eq('institution_id', institutionId)
    .in('status', ['approved', 'confirmed'])
    .maybeSingle()

  if (lookupError || !application) return { error: 'The approved application is unavailable.' }

  const { data: studentId, error } = await ctx.client.rpc('convert_admission_to_student', {
    p_application_id: applicationId,
  })
  if (error) return { error: 'The student could not be registered. This application may already have been converted.' }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Admissions',
    actionName: 'ADMISSION_CONVERTED_TO_STUDENT',
    resourceType: 'student',
    resourceId: typeof studentId === 'string' ? studentId : applicationId,
    metadata: { applicationId },
    summary: `Converted approved applicant ${application.full_name} into student record`,
  })

  revalidatePath('/')
  return {}
}

export async function reviewAdmission(
  institutionId: string,
  applicationId: string,
  decision: string
): Promise<{ error?: string }> {
  if (!uuidSchema.safeParse(applicationId).success || !['approved', 'rejected'].includes(decision)) {
    return { error: 'Invalid review request.' }
  }
  const ctx = await getAuthorizedContext(institutionId, 'admissions.review')
  if (!ctx) return { error: 'You do not have permission to review applications.' }

  const { data: application, error: lookupError } = await ctx.client
    .from('admission_applications')
    .select('id, full_name')
    .eq('id', applicationId)
    .eq('institution_id', institutionId)
    .maybeSingle()

  if (lookupError || !application) return { error: 'Application is unavailable.' }

  const { error } = await ctx.client.rpc('review_admission_application', {
    p_application_id: applicationId,
    p_decision: decision,
  })

  if (error) return { error: 'The application could not be reviewed. It may have already been reviewed.' }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Admissions',
    actionName: `ADMISSION_${decision.toUpperCase()}`,
    resourceType: 'admission_application',
    resourceId: applicationId,
    summary: `${decision === 'approved' ? 'Approved' : 'Rejected'} admission application for ${application.full_name}`,
  })

  revalidatePath('/')
  return {}
}
