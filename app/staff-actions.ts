'use server'

import { revalidatePath } from 'next/cache'
import { getAuthorizedContext } from '@/lib/auth-context'
import { recordAuditLog } from '@/lib/audit'
import { cleanTextField, emailSchema, uuidSchema } from '@/lib/validation'

export async function saveStaff(
  institutionId: string,
  staffId: string | null,
  form: FormData
): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'teachers.write')
  if (!ctx || (staffId !== null && !uuidSchema.safeParse(staffId).success)) {
    return { error: 'You do not have permission to manage staff.' }
  }

  const employeeNumber = cleanTextField(form, 'employeeNumber', 40, true)
  const fullName = cleanTextField(form, 'fullName', 150, true)
  const employeeType = cleanTextField(form, 'employeeType', 30, true)
  const department = cleanTextField(form, 'department', 150)
  const jobTitle = cleanTextField(form, 'jobTitle', 150)
  const email = cleanTextField(form, 'email', 254)
  const phone = cleanTextField(form, 'phone', 30)
  const employmentStatus = cleanTextField(form, 'employmentStatus', 20, true)

  const validTypes = ['teacher', 'staff', 'accountant', 'receptionist', 'librarian', 'lab_assistant', 'support', 'management', 'custom']
  const validStatuses = ['active', 'on_leave', 'probation', 'resigned', 'terminated', 'inactive']

  if (
    [employeeNumber, fullName, employeeType, department, jobTitle, email, phone, employmentStatus].some(v => v === undefined) ||
    !employeeNumber ||
    !fullName ||
    !employeeType ||
    !employmentStatus ||
    !validTypes.includes(employeeType) ||
    !validStatuses.includes(employmentStatus) ||
    (email && !emailSchema.safeParse(email).success)
  ) {
    return { error: 'Check the required fields and email address.' }
  }

  const values = {
    employee_number: employeeNumber,
    full_name: fullName,
    employee_type: employeeType,
    department,
    job_title: jobTitle,
    email,
    phone,
    employment_status: employmentStatus,
  }

  const result = staffId
    ? await ctx.client
        .from('institution_staff')
        .update(values)
        .eq('id', staffId)
        .eq('institution_id', institutionId)
        .select('id')
        .maybeSingle()
    : await ctx.client
        .from('institution_staff')
        .insert({ ...values, institution_id: institutionId })
        .select('id')
        .maybeSingle()

  if (result.error?.code === '23505') return { error: 'That employee number is already in use at this institution.' }
  if (result.error || !result.data) return { error: 'The staff record could not be saved. Please try again.' }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'HR',
    actionName: staffId ? 'STAFF_UPDATED' : 'STAFF_CREATED',
    resourceType: 'institution_staff',
    resourceId: result.data.id,
    metadata: { employeeNumber, employeeType, employmentStatus },
    summary: `${staffId ? 'Updated' : 'Created'} ${employeeType} record for ${fullName}`,
  })

  revalidatePath('/')
  return {}
}
