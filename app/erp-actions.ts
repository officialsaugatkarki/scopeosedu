'use server'

import { revalidatePath } from 'next/cache'
import { getAuthorizedContext } from '@/lib/auth-context'
import { recordAuditLog } from '@/lib/audit'
import { cleanTextField, dateSchema, parsePaisa, uuidSchema } from '@/lib/validation'
import { nepalDateKey } from '@/lib/nepal-date'

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// ============================================================================
// ACADEMIC STRUCTURE & STUDENT PROGRESSION
// ============================================================================

export async function createAcademicSession(institutionId: string, form: FormData): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'sessions.manage')
  if (!ctx) return { error: 'Academic administrator access is required.' }
  const academicYearId = cleanTextField(form, 'academicYearId', 36, true)
  const name = cleanTextField(form, 'name', 100, true)
  const sessionType = cleanTextField(form, 'sessionType', 30, true)
  const startsOn = cleanTextField(form, 'startsOn', 10, true)
  const endsOn = cleanTextField(form, 'endsOn', 10, true)

  if (
    !academicYearId ||
    !uuid.test(academicYearId) ||
    !name ||
    !sessionType ||
    !startsOn ||
    !endsOn ||
    !dateSchema.safeParse(startsOn).success ||
    !dateSchema.safeParse(endsOn).success ||
    endsOn < startsOn
  ) {
    return { error: 'Check the academic session name, year, and date range.' }
  }
  const { error } = await ctx.client.from('academic_sessions').insert({
    institution_id: institutionId,
    academic_year_id: academicYearId,
    name,
    session_type: sessionType,
    starts_on: startsOn,
    ends_on: endsOn,
    is_current: form.get('isCurrent') === 'on',
  })
  if (error) return { error: 'Academic session could not be created.' }
  revalidatePath('/')
  return {}
}

export async function promoteOrTransferStudent(institutionId: string, form: FormData): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'students.write')
  if (!ctx) return { error: 'Academic coordinator or administrator access is required.' }

  const studentId = cleanTextField(form, 'studentId', 36, true)
  const academicYearId = cleanTextField(form, 'academicYearId', 36, true)
  const programId = cleanTextField(form, 'programId', 36)
  const classId = cleanTextField(form, 'classId', 36)
  const sectionId = cleanTextField(form, 'sectionId', 36)
  const status = cleanTextField(form, 'status', 20, true)
  const remarks = cleanTextField(form, 'remarks', 300)

  if (
    !studentId ||
    !uuid.test(studentId) ||
    !academicYearId ||
    !uuid.test(academicYearId) ||
    !status ||
    !['active', 'promoted', 'repeated', 'transferred', 'graduated', 'withdrawn'].includes(status)
  ) {
    return { error: 'Select a valid student, academic year, and progression outcome.' }
  }

  await ctx.client
    .from('student_enrollments')
    .update({
      status: status === 'active' ? 'transferred' : status,
      completed_on: nepalDateKey(),
    })
    .eq('institution_id', institutionId)
    .eq('student_id', studentId)
    .eq('status', 'active')

  const { error: enrollError } = await ctx.client.from('student_enrollments').insert({
    institution_id: institutionId,
    student_id: studentId,
    academic_year_id: academicYearId,
    program_id: programId && uuid.test(programId) ? programId : null,
    class_id: classId && uuid.test(classId) ? classId : null,
    section_id: sectionId && uuid.test(sectionId) ? sectionId : null,
    status: ['graduated', 'withdrawn'].includes(status) ? status : 'active',
    remarks: remarks ?? null,
  })
  if (enrollError) return { error: 'Could not record new student enrollment.' }

  let programName: string | undefined
  if (programId && uuid.test(programId)) {
    const { data: prog } = await ctx.client.from('programs').select('name').eq('id', programId).maybeSingle()
    if (prog?.name) programName = prog.name
  }

  await ctx.client
    .from('students')
    .update({
      academic_year_id: academicYearId,
      ...(programId && uuid.test(programId) ? { program_id: programId } : {}),
      ...(programName ? { program: programName } : {}),
      ...(classId && uuid.test(classId) ? { class_id: classId } : {}),
      ...(sectionId && uuid.test(sectionId) ? { section_id: sectionId } : {}),
      active: !['graduated', 'withdrawn'].includes(status),
      status: ['graduated', 'withdrawn'].includes(status) ? status : 'active',
    })
    .eq('institution_id', institutionId)
    .eq('id', studentId)

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Academics',
    actionName: 'STUDENT_PROGRESSION',
    resourceType: 'student',
    resourceId: studentId,
    metadata: { status, academicYearId, classId },
    summary: `Recorded student progression (${status})`,
  })

  revalidatePath('/')
  return {}
}

// ============================================================================
// ADMISSION CAMPAIGNS & LIFECYCLE
// ============================================================================

export async function createAdmissionCampaign(institutionId: string, form: FormData): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'admissions.review')
  if (!ctx) return { error: 'Admission officer or administrator access required.' }

  const title = cleanTextField(form, 'title', 160, true)
  const programName = cleanTextField(form, 'programName', 140, true)
  const className = cleanTextField(form, 'className', 100)
  const streamName = cleanTextField(form, 'streamName', 80)
  const startsOn = cleanTextField(form, 'startsOn', 10, true)
  const deadline = cleanTextField(form, 'deadline', 10, true)
  const capacity = Number(form.get('capacity'))
  const feePaisa = parsePaisa(form.get('applicationFee'), true)
  const status = cleanTextField(form, 'status', 20, true)

  if (
    !title ||
    !programName ||
    !startsOn ||
    !deadline ||
    !dateSchema.safeParse(startsOn).success ||
    !dateSchema.safeParse(deadline).success ||
    deadline < startsOn ||
    !Number.isInteger(capacity) ||
    capacity < 1 ||
    feePaisa === null ||
    !status ||
    !['not_started', 'open', 'closed'].includes(status)
  ) {
    return { error: 'Check the campaign title, program, dates, capacity, and fee.' }
  }

  const { error } = await ctx.client.from('admission_campaigns').insert({
    institution_id: institutionId,
    title,
    program_name: programName,
    class_name: className ?? null,
    stream_name: streamName ?? null,
    starts_on: startsOn,
    deadline,
    capacity,
    application_fee_paisa: feePaisa,
    eligibility: cleanTextField(form, 'eligibility', 400) ?? null,
    required_documents: cleanTextField(form, 'requiredDocuments', 400) ?? null,
    status,
  })
  if (error) return { error: 'Admission campaign could not be created.' }
  revalidatePath('/')
  return {}
}

export async function toggleCampaignStatus(
  institutionId: string,
  campaignId: string,
  status: 'not_started' | 'open' | 'closed'
): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'admissions.review')
  if (!ctx || !uuid.test(campaignId)) return { error: 'Unauthorized.' }

  const { error } = await ctx.client
    .from('admission_campaigns')
    .update({ status })
    .eq('institution_id', institutionId)
    .eq('id', campaignId)
  if (error) return { error: 'Could not update campaign status.' }
  revalidatePath('/')
  return {}
}

export async function advanceAdmissionStage(institutionId: string, form: FormData): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'admissions.review')
  if (!ctx) return { error: 'Admissions access required.' }

  const appId = cleanTextField(form, 'applicationId', 36, true)
  const nextStatus = cleanTextField(form, 'status', 30, true)
  const remarks = cleanTextField(form, 'remarks', 500)
  const scoreRaw = cleanTextField(form, 'entranceScore', 10)
  const docsVerified = form.get('documentsVerified') === 'on'

  if (!appId || !uuid.test(appId) || !nextStatus) return { error: 'Select a valid application stage.' }

  const { data: current } = await ctx.client
    .from('admission_applications')
    .select('status')
    .eq('institution_id', institutionId)
    .eq('id', appId)
    .maybeSingle()
  if (!current) return { error: 'Application not found.' }

  const { error } = await ctx.client
    .from('admission_applications')
    .update({
      status: nextStatus,
      ...(remarks ? { internal_remarks: remarks } : {}),
      ...(scoreRaw && !Number.isNaN(Number(scoreRaw)) ? { entrance_score: Number(scoreRaw) } : {}),
      documents_verified: docsVerified,
    })
    .eq('institution_id', institutionId)
    .eq('id', appId)
  if (error) return { error: 'Stage transition could not be saved.' }

  await ctx.client.from('admission_stage_logs').insert({
    institution_id: institutionId,
    application_id: appId,
    from_status: current.status,
    to_status: nextStatus,
    remarks: remarks ?? null,
    changed_by: ctx.userId,
  })

  revalidatePath('/')
  return {}
}

// ============================================================================
// STUDENT INFORMATION SYSTEM (SIS)
// ============================================================================

export async function addStudentNoteRecord(institutionId: string, form: FormData): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'students.write')
  if (!ctx) return { error: 'Staff access required.' }

  const studentId = cleanTextField(form, 'studentId', 36, true)
  const recordType = cleanTextField(form, 'recordType', 20, true)
  const title = cleanTextField(form, 'title', 160, true)
  const details = cleanTextField(form, 'details', 600)

  if (
    !studentId ||
    !uuid.test(studentId) ||
    !recordType ||
    !['document', 'certificate', 'discipline', 'medical', 'asset', 'remark'].includes(recordType) ||
    !title
  ) {
    return { error: 'Check the student record type and title.' }
  }
  const { error } = await ctx.client.from('student_notes_records').insert({
    institution_id: institutionId,
    student_id: studentId,
    record_type: recordType,
    title,
    details: details ?? null,
  })
  if (error) return { error: 'Could not save student note.' }
  revalidatePath('/')
  return {}
}

// ============================================================================
// HR, ATTENDANCE, LEAVES & PAYROLL
// ============================================================================

export async function saveStaffAttendance(institutionId: string, form: FormData): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'payroll.manage')
  if (!ctx) return { error: 'HR or administrator access required.' }

  const staffId = cleanTextField(form, 'staffId', 36, true)
  const date = cleanTextField(form, 'date', 10, true)
  const status = cleanTextField(form, 'status', 20, true)
  const checkIn = cleanTextField(form, 'checkIn', 8)
  const checkOut = cleanTextField(form, 'checkOut', 8)

  if (!staffId || !uuid.test(staffId) || !date || !dateSchema.safeParse(date).success || !status) {
    return { error: 'Select employee, date, and attendance status.' }
  }
  const { error } = await ctx.client.from('staff_attendance_records').upsert(
    {
      institution_id: institutionId,
      staff_id: staffId,
      attendance_date: date,
      status,
      check_in: checkIn || null,
      check_out: checkOut || null,
    },
    { onConflict: 'institution_id,staff_id,attendance_date' }
  )
  if (error) return { error: 'Could not save staff attendance.' }
  revalidatePath('/')
  return {}
}

export async function saveSalaryStructure(institutionId: string, form: FormData): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'payroll.manage')
  if (!ctx) return { error: 'HR or administrator access required.' }

  const staffId = cleanTextField(form, 'staffId', 36, true)
  const basic = parsePaisa(form.get('basicSalary'), true)
  const house = parsePaisa(form.get('houseAllowance'), true)
  const transport = parsePaisa(form.get('transportAllowance'), true)
  const teaching = parsePaisa(form.get('teachingAllowance'), true)
  const medical = parsePaisa(form.get('medicalAllowance'), true)
  const pfPct = Number(form.get('pfPercent') || 0)
  const ssfPct = Number(form.get('ssfPercent') || 0)
  const taxPct = Number(form.get('taxPercent') || 0)

  if (!staffId || !uuid.test(staffId) || basic === null || house === null || transport === null || teaching === null || medical === null) {
    return { error: 'Check salary amounts and employee selection.' }
  }

  await ctx.client
    .from('salary_structures')
    .update({ active: false })
    .eq('institution_id', institutionId)
    .eq('staff_id', staffId)
    .eq('active', true)

  const { error } = await ctx.client.from('salary_structures').insert({
    institution_id: institutionId,
    staff_id: staffId,
    basic_salary_paisa: basic,
    house_allowance_paisa: house,
    transport_allowance_paisa: transport,
    teaching_allowance_paisa: teaching,
    medical_allowance_paisa: medical,
    pf_rate_bps: Math.round(pfPct * 100),
    ssf_rate_bps: Math.round(ssfPct * 100),
    tax_rate_bps: Math.round(taxPct * 100),
    active: true,
  })
  if (error) return { error: 'Salary structure could not be saved.' }
  revalidatePath('/')
  return {}
}

export async function generatePayrollRun(institutionId: string, form: FormData): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'payroll.manage')
  if (!ctx) return { error: 'Payroll administrator access required.' }

  const year = Number(form.get('year'))
  const month = Number(form.get('month'))
  if (!Number.isInteger(year) || year < 2020 || year > 2100 || !Number.isInteger(month) || month < 1 || month > 12) {
    return { error: 'Select a valid year and month.' }
  }
  const monthLabel = new Date(year, month - 1, 1).toLocaleDateString('en', { month: 'long', year: 'numeric' })

  const { data: period, error: pErr } = await ctx.client
    .from('payroll_periods')
    .upsert(
      { institution_id: institutionId, period_year: year, period_month: month, label: monthLabel, status: 'open' },
      { onConflict: 'institution_id,period_year,period_month' }
    )
    .select('id')
    .single()
  if (pErr || !period) return { error: 'Could not initialize payroll period.' }

  const [{ data: structures }, { data: loans }] = await Promise.all([
    ctx.client.from('salary_structures').select('*').eq('institution_id', institutionId).eq('active', true),
    ctx.client.from('employee_loans_advances').select('*').eq('institution_id', institutionId).eq('status', 'active'),
  ])
  if (!structures?.length) return { error: 'Configure at least one active employee salary structure first.' }

  for (const s of structures) {
    const allowances =
      Number(s.house_allowance_paisa) +
      Number(s.transport_allowance_paisa) +
      Number(s.teaching_allowance_paisa) +
      Number(s.medical_allowance_paisa) +
      Number(s.other_allowance_paisa)
    const gross = Number(s.basic_salary_paisa) + allowances
    const pf = Math.round((Number(s.basic_salary_paisa) * Number(s.pf_rate_bps)) / 10000)
    const ssf = Math.round((Number(s.basic_salary_paisa) * Number(s.ssf_rate_bps)) / 10000)
    const tax = Math.round((gross * Number(s.tax_rate_bps)) / 10000)
    const activeLoan = (loans ?? []).find(l => l.staff_id === s.staff_id && Number(l.remaining_paisa) > 0)
    const loanDed = activeLoan ? Math.min(Number(activeLoan.monthly_installment_paisa), Number(activeLoan.remaining_paisa)) : 0
    const totalDed = pf + ssf + tax + loanDed + Number(s.other_deduction_paisa)
    const net = Math.max(0, gross - totalDed)

    await ctx.client.from('payroll_items').upsert(
      {
        institution_id: institutionId,
        period_id: period.id,
        staff_id: s.staff_id,
        basic_paisa: s.basic_salary_paisa,
        total_allowances_paisa: allowances,
        gross_paisa: gross,
        tax_deduction_paisa: tax,
        pf_deduction_paisa: pf,
        ssf_deduction_paisa: ssf,
        loan_deduction_paisa: loanDed,
        total_deductions_paisa: totalDed,
        net_paisa: net,
        status: 'pending_approval',
      },
      { onConflict: 'institution_id,period_id,staff_id', ignoreDuplicates: true }
    )
  }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Payroll',
    actionName: 'PAYROLL_GENERATED',
    resourceType: 'payroll_period',
    resourceId: period.id,
    summary: `Generated payroll for ${monthLabel}`,
  })

  revalidatePath('/')
  return {}
}

export async function updatePayrollItemStatus(
  institutionId: string,
  itemId: string,
  status: 'approved' | 'on_hold'
): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'payroll.manage')
  if (!ctx || !uuid.test(itemId)) return { error: 'Unauthorized.' }

  const { error } = await ctx.client
    .from('payroll_items')
    .update({ status, ...(status === 'approved' ? { approved_by: ctx.userId, approved_at: new Date().toISOString() } : {}) })
    .eq('institution_id', institutionId)
    .eq('id', itemId)
    .in('status', ['draft', 'pending_approval', 'on_hold'])
  if (error) return { error: 'Payroll status could not be updated.' }
  revalidatePath('/')
  return {}
}

export async function paySalaryItem(institutionId: string, form: FormData): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'payroll.manage')
  if (!ctx) return { error: 'Accountant or administrator access required.' }

  const itemId = cleanTextField(form, 'payrollItemId', 36, true)
  const method = cleanTextField(form, 'method', 20, true)
  const bankAccountId = cleanTextField(form, 'bankAccountId', 36)
  const reference = cleanTextField(form, 'reference', 80)
  const amount = parsePaisa(form.get('amount'))

  if (!itemId || !uuid.test(itemId) || !method || amount === null) {
    return { error: 'Check salary payment details.' }
  }
  const { error } = await ctx.client.rpc('post_payroll_payment', {
    p_institution: institutionId,
    p_item: itemId,
    p_amount: amount,
    p_method: method,
    p_bank_account: bankAccountId && uuid.test(bankAccountId) ? bankAccountId : null,
    p_reference: reference ?? null,
  })
  if (error) return { error: error.message || 'Salary payment could not be posted.' }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Payroll',
    actionName: 'SALARY_PAID',
    resourceType: 'payroll_item',
    resourceId: itemId,
    metadata: { amountPaisa: amount, method },
    summary: `Disbursed salary payment (${method})`,
  })

  revalidatePath('/')
  return {}
}

// ============================================================================
// FEES, INVOICING, RECEIPTS, REVERSALS, EXPENSES & DOUBLE-ENTRY ACCOUNTING
// ============================================================================

export async function createFeeCategory(institutionId: string, form: FormData): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'finance.fees.manage')
  if (!ctx) return { error: 'Accounts administrator access required.' }

  const code = cleanTextField(form, 'code', 24, true)
  const name = cleanTextField(form, 'name', 120, true)
  const description = cleanTextField(form, 'description', 300)
  if (!code || !name) return { error: 'Enter category code and name.' }

  const { error } = await ctx.client.from('fee_categories').insert({
    institution_id: institutionId,
    code: code.toUpperCase(),
    name,
    description: description || null,
  })
  if (error) return { error: error.code === '23505' ? 'Fee category code already exists.' : 'Could not create fee category.' }
  revalidatePath('/')
  return {}
}

export async function createFeeStructure(institutionId: string, form: FormData): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'finance.fees.manage')
  if (!ctx) return { error: 'Administrator or accountant access required.' }

  const name = cleanTextField(form, 'name', 150, true)
  const category = cleanTextField(form, 'category', 40, true)
  const frequency = cleanTextField(form, 'frequency', 20, true)
  const amount = parsePaisa(form.get('amount'))
  const programId = cleanTextField(form, 'programId', 36)
  const classId = cleanTextField(form, 'classId', 36)

  if (!name || !category || !frequency || amount === null) return { error: 'Check fee structure details.' }
  const { error } = await ctx.client.from('fee_structures').insert({
    institution_id: institutionId,
    name,
    category,
    frequency,
    amount_paisa: amount,
    program_id: programId && uuid.test(programId) ? programId : null,
    class_id: classId && uuid.test(classId) ? classId : null,
  })
  if (error) return { error: 'Fee structure could not be saved.' }
  revalidatePath('/')
  return {}
}

export async function createFeeScholarship(institutionId: string, form: FormData): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'finance.fees.manage')
  if (!ctx) return { error: 'Accounts administrator access required.' }

  const studentId = cleanTextField(form, 'studentId', 36, true)
  const title = cleanTextField(form, 'title', 140, true)
  const scholarshipType = cleanTextField(form, 'scholarshipType', 40, true)
  const discountKind = cleanTextField(form, 'discountKind', 16, true)
  const val = Number(form.get('discountValue'))

  if (
    !studentId ||
    !uuid.test(studentId) ||
    !title ||
    !scholarshipType ||
    !discountKind ||
    !['percent', 'fixed'].includes(discountKind) ||
    !Number.isFinite(val) ||
    val <= 0 ||
    (discountKind === 'percent' && val > 100)
  ) {
    return { error: 'Check student, scholarship title, and discount value.' }
  }

  const storedVal = discountKind === 'fixed' ? Math.round(val * 100) : val
  const { error } = await ctx.client.from('fee_scholarships').insert({
    institution_id: institutionId,
    student_id: studentId,
    title,
    scholarship_type: scholarshipType,
    discount_kind: discountKind,
    discount_value: storedVal,
    status: 'approved',
    approved_by: ctx.userId,
  })

  if (error) return { error: 'Could not save scholarship.' }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Accounts',
    actionName: 'SCHOLARSHIP_GRANTED',
    resourceType: 'fee_scholarship',
    resourceId: studentId,
    metadata: { title, discountKind, storedVal },
    summary: `Approved scholarship "${title}" for student`,
  })

  revalidatePath('/')
  return {}
}

export async function generateStudentInvoice(institutionId: string, form: FormData): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'finance.fees.manage')
  if (!ctx) return { error: 'Administrator or accountant access required.' }

  const studentId = cleanTextField(form, 'studentId', 36, true)
  const description = cleanTextField(form, 'description', 160, true)
  const category = cleanTextField(form, 'category', 40, true)
  const dueDate = cleanTextField(form, 'dueDate', 10, true)
  const subtotal = parsePaisa(form.get('amount'))
  const discount = parsePaisa(form.get('discount'), true) ?? 0
  const fine = parsePaisa(form.get('fine'), true) ?? 0

  if (
    !studentId ||
    !uuid.test(studentId) ||
    !description ||
    !category ||
    !dueDate ||
    !dateSchema.safeParse(dueDate).success ||
    subtotal === null
  ) {
    return { error: 'Check student, fee item, amount, and due date.' }
  }

  const total = Math.max(0, subtotal - discount + fine)
  const invNo = `INV-${nepalDateKey().slice(0, 4)}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`

  const { data: inv, error } = await ctx.client
    .from('fee_invoices')
    .insert({
      institution_id: institutionId,
      invoice_number: invNo,
      student_id: studentId,
      due_date: dueDate,
      subtotal_paisa: subtotal,
      discount_paisa: discount,
      fine_paisa: fine,
      total_paisa: total,
      status: total === 0 ? 'paid' : 'unpaid',
    })
    .select('id')
    .single()

  if (error || !inv) return { error: 'Invoice could not be generated.' }

  await ctx.client.from('fee_invoice_items').insert({
    institution_id: institutionId,
    invoice_id: inv.id,
    description,
    category,
    amount_paisa: subtotal,
  })

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Accounts',
    actionName: 'INVOICE_GENERATED',
    resourceType: 'fee_invoice',
    resourceId: inv.id,
    metadata: { invoiceNumber: invNo, studentId, totalPaisa: total },
    summary: `Generated invoice ${invNo} (${description})`,
  })

  revalidatePath('/')
  return {}
}

export async function bulkAssignClassFees(institutionId: string, form: FormData): Promise<{ error?: string; count?: number }> {
  const ctx = await getAuthorizedContext(institutionId, 'finance.fees.manage')
  if (!ctx) return { error: 'Accounts administrator access required.' }

  const classId = cleanTextField(form, 'classId', 36, true)
  const sectionId = cleanTextField(form, 'sectionId', 36)
  const description = cleanTextField(form, 'description', 160, true)
  const category = cleanTextField(form, 'category', 40, true)
  const dueDate = cleanTextField(form, 'dueDate', 10, true)
  const amount = parsePaisa(form.get('amount'))

  if (
    !classId ||
    !uuid.test(classId) ||
    (sectionId && !uuid.test(sectionId)) ||
    !description ||
    !category ||
    !dueDate ||
    !dateSchema.safeParse(dueDate).success ||
    amount === null
  ) {
    return { error: 'Check class, fee description, amount, and due date.' }
  }

  const { data: count, error } = await ctx.client.rpc('bulk_assign_class_fees', {
    p_institution: institutionId,
    p_class_id: classId,
    p_section_id: sectionId || null,
    p_description: description,
    p_category: category,
    p_amount: amount,
    p_due_date: dueDate,
  })

  if (error) return { error: error.message || 'Bulk class fee assignment failed.' }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Accounts',
    actionName: 'BULK_CLASS_FEES_ASSIGNED',
    resourceType: 'fee_invoice_batch',
    resourceId: classId,
    metadata: { count, amountPaisa: amount, category },
    summary: `Assigned "${description}" to ${count ?? 0} students in class`,
  })

  revalidatePath('/')
  return { count: Number(count ?? 0) }
}

export async function payStudentInvoice(
  institutionId: string,
  form: FormData
): Promise<{ error?: string; receiptNumber?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'finance.payments.record')
  if (!ctx) return { error: 'Administrator or accountant access required.' }

  const invoiceId = cleanTextField(form, 'invoiceId', 36, true)
  const method = cleanTextField(form, 'method', 20, true)
  const bankAccountId = cleanTextField(form, 'bankAccountId', 36)
  const reference = cleanTextField(form, 'reference', 80)
  const request = cleanTextField(form, 'request', 36, true)
  const notes = cleanTextField(form, 'notes', 300)
  const amount = parsePaisa(form.get('amount'))

  if (!invoiceId || !uuid.test(invoiceId) || !method || !request || !uuid.test(request) || amount === null) {
    return { error: 'Check payment amount and details.' }
  }

  const { data, error } = await ctx.client.rpc('record_invoice_payment_v2', {
    p_institution: institutionId,
    p_invoice: invoiceId,
    p_amount: amount,
    p_method: method,
    p_bank_account: bankAccountId && uuid.test(bankAccountId) ? bankAccountId : null,
    p_reference: reference ?? null,
    p_request: request,
    p_notes: notes ?? null,
  })

  if (error) return { error: error.message || 'Invoice payment could not be recorded.' }

  const res = (data ?? {}) as { payment_id?: string; receipt_number?: string; duplicate?: boolean }
  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Accounts',
    actionName: 'INVOICE_PAYMENT_RECORDED',
    resourceType: 'fee_invoice_payment',
    resourceId: res.payment_id ?? invoiceId,
    metadata: { invoiceId, amountPaisa: amount, method, receiptNumber: res.receipt_number },
    summary: `Recorded payment ${res.receipt_number || ''} (${method})`,
  })

  revalidatePath('/')
  return { receiptNumber: res.receipt_number }
}

export async function reverseStudentInvoicePayment(
  institutionId: string,
  paymentId: string,
  reason: string
): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'finance.payments.reverse')
  if (!ctx || !uuid.test(paymentId) || !reason.trim()) {
    return { error: 'Accounts administrator access and a reversal reason are required.' }
  }

  const { data: revId, error } = await ctx.client.rpc('reverse_invoice_payment', {
    p_institution: institutionId,
    p_payment_id: paymentId,
    p_reason: reason.trim().slice(0, 300),
  })
  if (error) return { error: error.message || 'Payment reversal failed.' }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Accounts',
    actionName: 'PAYMENT_REVERSED',
    resourceType: 'fee_invoice_payment',
    resourceId: typeof revId === 'string' ? revId : paymentId,
    metadata: { originalPaymentId: paymentId, reason },
    summary: `Reversed payment ${paymentId}: ${reason}`,
  })

  revalidatePath('/')
  return {}
}

export async function createExpenseCategory(institutionId: string, form: FormData): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'finance.expenses.manage')
  if (!ctx) return { error: 'Accounts administrator access required.' }

  const code = cleanTextField(form, 'code', 24, true)
  const name = cleanTextField(form, 'name', 120, true)
  const description = cleanTextField(form, 'description', 300)
  if (!code || !name) return { error: 'Enter expense category code and name.' }

  const { error } = await ctx.client.from('expense_categories').insert({
    institution_id: institutionId,
    code: code.toUpperCase(),
    name,
    description: description || null,
  })
  if (error) return { error: error.code === '23505' ? 'Expense category code exists.' : 'Could not create category.' }
  revalidatePath('/')
  return {}
}

export async function recordInstitutionalExpense(institutionId: string, form: FormData): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'finance.expenses.manage')
  if (!ctx) return { error: 'Accounts administrator access required.' }

  const categoryId = cleanTextField(form, 'categoryId', 36)
  const categoryName = cleanTextField(form, 'categoryName', 120, true)
  const expenseDate = cleanTextField(form, 'expenseDate', 10, true)
  const amount = parsePaisa(form.get('amount'))
  const method = cleanTextField(form, 'paymentMethod', 20, true)
  const bankAccountId = cleanTextField(form, 'bankAccountId', 36)
  const vendorName = cleanTextField(form, 'vendorName', 140)
  const reference = cleanTextField(form, 'reference', 80)
  const description = cleanTextField(form, 'description', 400, true)
  const supportingFileId = cleanTextField(form, 'supportingFileId', 36)

  if (
    !categoryName ||
    !expenseDate ||
    !dateSchema.safeParse(expenseDate).success ||
    amount === null ||
    !method ||
    !['cash', 'bank_transfer', 'cheque', 'digital'].includes(method) ||
    !description ||
    (supportingFileId && !uuidSchema.safeParse(supportingFileId).success)
  ) {
    return { error: 'Check expense category, date, amount, payment method, and description.' }
  }

  const { data: expId, error } = await ctx.client.rpc('record_institutional_expense', {
    p_institution: institutionId,
    p_category_id: categoryId && uuid.test(categoryId) ? categoryId : null,
    p_category_name: categoryName,
    p_expense_date: expenseDate,
    p_amount: amount,
    p_method: method,
    p_bank_account: bankAccountId && uuid.test(bankAccountId) ? bankAccountId : null,
    p_vendor: vendorName || null,
    p_reference: reference || null,
    p_description: description,
    p_supporting_file_id: supportingFileId || null,
  })

  if (error) return { error: error.message || 'Could not record expense.' }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Accounts',
    actionName: 'EXPENSE_RECORDED',
    resourceType: 'expense',
    resourceId: typeof expId === 'string' ? expId : null,
    metadata: { categoryName, amountPaisa: amount, method },
    summary: `Recorded expense (${categoryName}): ${description}`,
  })

  revalidatePath('/')
  return {}
}

export async function createChartAccount(institutionId: string, form: FormData): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'finance.fees.manage')
  if (!ctx) return { error: 'Accountant or administrator access required.' }

  const code = cleanTextField(form, 'code', 20, true)
  const name = cleanTextField(form, 'name', 140, true)
  const accountType = cleanTextField(form, 'accountType', 20, true)
  if (!code || !name || !accountType || !['asset', 'liability', 'equity', 'income', 'expense'].includes(accountType)) {
    return { error: 'Enter valid account code, name, and type.' }
  }
  const { error } = await ctx.client.from('chart_of_accounts').insert({
    institution_id: institutionId,
    code: code.toUpperCase(),
    name,
    account_type: accountType,
  })
  if (error) return { error: error.code === '23505' ? 'Account code already exists.' : 'Could not add ledger account.' }
  revalidatePath('/')
  return {}
}

export async function createAndPostVoucher(institutionId: string, form: FormData): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'finance.fees.manage')
  if (!ctx) return { error: 'Accountant or administrator access required.' }

  const voucherType = cleanTextField(form, 'voucherType', 20, true)
  const voucherDate = cleanTextField(form, 'voucherDate', 10, true)
  const narration = cleanTextField(form, 'narration', 300, true)
  const debitAccountId = cleanTextField(form, 'debitAccountId', 36, true)
  const creditAccountId = cleanTextField(form, 'creditAccountId', 36, true)
  const amount = parsePaisa(form.get('amount'))

  if (
    !voucherType ||
    !voucherDate ||
    !dateSchema.safeParse(voucherDate).success ||
    !narration ||
    !debitAccountId ||
    !uuid.test(debitAccountId) ||
    !creditAccountId ||
    !uuid.test(creditAccountId) ||
    debitAccountId === creditAccountId ||
    amount === null
  ) {
    return { error: 'Choose distinct debit and credit accounts and a valid positive amount.' }
  }

  const voucherNo = `${voucherType.slice(0, 2).toUpperCase()}-${nepalDateKey().slice(0, 4)}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`
  const { data: voucher, error: vErr } = await ctx.client
    .from('accounting_vouchers')
    .insert({
      institution_id: institutionId,
      voucher_number: voucherNo,
      voucher_type: voucherType,
      voucher_date: voucherDate,
      reference: cleanTextField(form, 'reference', 80) ?? null,
      narration,
      status: 'draft',
      created_by: ctx.userId,
    })
    .select('id')
    .single()
  if (vErr || !voucher) return { error: 'Voucher could not be created.' }

  const { error: lineErr } = await ctx.client.from('journal_lines').insert([
    { institution_id: institutionId, voucher_id: voucher.id, account_id: debitAccountId, debit_paisa: amount, credit_paisa: 0, description: narration },
    { institution_id: institutionId, voucher_id: voucher.id, account_id: creditAccountId, debit_paisa: 0, credit_paisa: amount, description: narration },
  ])
  if (lineErr) return { error: 'Journal lines could not be saved.' }

  const { error: postErr } = await ctx.client.rpc('post_accounting_voucher', {
    p_institution: institutionId,
    p_voucher: voucher.id,
  })
  if (postErr) return { error: postErr.message || 'Voucher could not be posted.' }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Accounting',
    actionName: 'VOUCHER_POSTED',
    resourceType: 'accounting_voucher',
    resourceId: voucher.id,
    metadata: { voucherNo, amountPaisa: amount },
    summary: `Posted voucher ${voucherNo}: ${narration}`,
  })

  revalidatePath('/')
  return {}
}

export async function reverseVoucher(institutionId: string, voucherId: string): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'finance.payments.reverse')
  if (!ctx || !uuid.test(voucherId)) return { error: 'Unauthorized.' }

  const { error } = await ctx.client.rpc('reverse_accounting_voucher', {
    p_institution: institutionId,
    p_voucher: voucherId,
    p_reason: 'Administrative adjustment reversal',
  })
  if (error) return { error: error.message || 'Voucher reversal failed.' }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Accounting',
    actionName: 'VOUCHER_REVERSED',
    resourceType: 'accounting_voucher',
    resourceId: voucherId,
    summary: `Reversed accounting voucher ${voucherId}`,
  })

  revalidatePath('/')
  return {}
}

// ============================================================================
// NOTICES, TRANSPORT, HOSTEL, INVENTORY & GRADING
// ============================================================================

export async function createNotice(institutionId: string, form: FormData): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'notices.manage')
  if (!ctx) return { error: 'Staff access required.' }

  const title = cleanTextField(form, 'title', 160, true)
  const body = cleanTextField(form, 'body', 2000, true)
  const category = cleanTextField(form, 'category', 20, true)
  const priority = cleanTextField(form, 'priority', 20, true)
  const audience = cleanTextField(form, 'audience', 20, true)
  const status = cleanTextField(form, 'status', 20, true) || 'published'
  const targetClassId = cleanTextField(form, 'targetClassId', 36)
  const targetSectionId = cleanTextField(form, 'targetSectionId', 36)
  const targetGroupId = cleanTextField(form, 'targetGroupId', 36)
  const publishAt = cleanTextField(form, 'publishAt', 30)
  const expiresAt = cleanTextField(form, 'expiresAt', 30)

  if (!title || !body || !category || !priority || !audience) {
    return { error: 'Complete all required notice fields.' }
  }

  const { data: created, error } = await ctx.client
    .from('notices')
    .insert({
      institution_id: institutionId,
      title,
      body,
      category,
      priority,
      target_audience: audience,
      status,
      target_class_id: targetClassId && uuid.test(targetClassId) ? targetClassId : null,
      target_section_id: targetSectionId && uuid.test(targetSectionId) ? targetSectionId : null,
      target_group_id: targetGroupId && uuid.test(targetGroupId) ? targetGroupId : null,
      publish_at: publishAt || new Date().toISOString(),
      expires_at: expiresAt || null,
      created_by: ctx.userId,
    })
    .select('id')
    .single()

  if (error || !created) return { error: 'Notice could not be saved.' }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Notices',
    actionName: 'NOTICE_SAVED',
    resourceType: 'notice',
    resourceId: created.id,
    metadata: { audience, priority, status },
    summary: `Saved notice "${title}" (${status})`,
  })

  revalidatePath('/')
  return {}
}

export async function createTransportRoute(institutionId: string, form: FormData): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'campus_ops.manage')
  if (!ctx) return { error: 'Staff access required.' }

  const routeName = cleanTextField(form, 'routeName', 140, true)
  const stops = cleanTextField(form, 'stops', 400, true)
  const fee = parsePaisa(form.get('monthlyFee'), true) ?? 0
  const vehicleId = cleanTextField(form, 'vehicleId', 36)

  if (!routeName || !stops) return { error: 'Enter route name and stops.' }
  const { error } = await ctx.client.from('transport_routes').insert({
    institution_id: institutionId,
    route_name: routeName,
    stops,
    monthly_fee_paisa: fee,
    vehicle_id: vehicleId && uuid.test(vehicleId) ? vehicleId : null,
  })
  if (error) return { error: 'Transport route could not be created.' }
  revalidatePath('/')
  return {}
}

export async function assignTransportStudent(institutionId: string, form: FormData): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'campus_ops.manage')
  if (!ctx) return { error: 'Staff access required.' }

  const routeId = cleanTextField(form, 'routeId', 36, true)
  const studentId = cleanTextField(form, 'studentId', 36, true)
  const stopName = cleanTextField(form, 'stopName', 100, true)
  if (!routeId || !uuid.test(routeId) || !studentId || !uuid.test(studentId) || !stopName) {
    return { error: 'Select route, student, and boarding stop.' }
  }
  const { error } = await ctx.client.from('transport_assignments').insert({
    institution_id: institutionId,
    route_id: routeId,
    student_id: studentId,
    stop_name: stopName,
  })
  if (error) return { error: 'Could not assign student to route.' }
  revalidatePath('/')
  return {}
}

export async function allocateHostelStudent(institutionId: string, form: FormData): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'campus_ops.manage')
  if (!ctx) return { error: 'Staff access required.' }

  const roomId = cleanTextField(form, 'roomId', 36, true)
  const studentId = cleanTextField(form, 'studentId', 36, true)
  const bedLabel = cleanTextField(form, 'bedLabel', 40)
  const deposit = parsePaisa(form.get('deposit'), true) ?? 0
  if (!roomId || !uuid.test(roomId) || !studentId || !uuid.test(studentId)) {
    return { error: 'Select room and student.' }
  }
  const { error } = await ctx.client.from('hostel_allocations').insert({
    institution_id: institutionId,
    room_id: roomId,
    student_id: studentId,
    bed_label: bedLabel ?? null,
    deposit_paisa: deposit,
  })
  if (error) return { error: 'Could not allocate hostel bed.' }
  revalidatePath('/')
  return {}
}

export async function createInstitutionalAsset(institutionId: string, form: FormData): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'campus_ops.manage')
  if (!ctx) return { error: 'Staff access required.' }

  const assetCode = cleanTextField(form, 'assetCode', 40, true)
  const name = cleanTextField(form, 'name', 140, true)
  const category = cleanTextField(form, 'category', 30, true)
  const quantity = Number(form.get('quantity'))
  const cost = parsePaisa(form.get('cost'), true) ?? 0
  const assignedTo = cleanTextField(form, 'assignedTo', 120)
  if (!assetCode || !name || !category || !Number.isInteger(quantity) || quantity < 0) {
    return { error: 'Check asset code, name, category, and quantity.' }
  }
  const { error } = await ctx.client.from('institutional_assets').insert({
    institution_id: institutionId,
    asset_code: assetCode.toUpperCase(),
    name,
    category,
    quantity,
    purchase_cost_paisa: cost,
    assigned_to: assignedTo ?? null,
    status: assignedTo ? 'assigned' : 'available',
  })
  if (error) return { error: error.code === '23505' ? 'Asset code already exists.' : 'Asset could not be saved.' }
  revalidatePath('/')
  return {}
}
