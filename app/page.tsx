import { tryCreateSupabaseServerClient } from '@/lib/supabase/server'
import { CollegeWorkspace } from '@/components/college-workspace'
import { PublicLandingPage } from '@/components/public/public-landing'
import type { PublicSubscriptionPlan } from '@/lib/public-requests'
import { hasPermission, isAdminLikeRole } from '@/lib/rbac-shared'
import type { Admission } from '@/components/admissions-register'
import type { Student, Book, Copy, Loan } from '@/components/library-workspace'
import type { Attendance, FeeCharge, FeePayment } from '@/components/attendance-fees'
import type { StaffMember } from '@/components/staff-workspace'
import type { Examination, ExaminationMark } from '@/components/examinations-workspace'
import type { TimetableEvent } from '@/components/timetable-workspace'
import type { FoundationData } from '@/components/foundation-workspace'
import type { ErpBundle, UserProfile } from '@/lib/erp-types'
import type {
  PlatformAdminAccount,
  PlatformBroadcastRecord,
  PlatformCommercialBundle,
  PlatformDiscountRecord,
  PlatformInvoiceRecord,
  PlatformPaymentRecord,
  PlatformSettingsRecord,
  SubscriptionPlanRecord,
  SuperAdminOverviewData,
} from '@/app/platform-actions'
import type { LiveClassRecord, LiveMessageRow, LiveParticipantRow } from '@/components/live-classroom-workspace'
import type { CustomRoleRow, StaffInvitationRow } from '@/components/custom-roles-panel'

const emptyErp: ErpBundle = {
  sessions: [],
  enrollments: [],
  studentNotes: [],
  campaigns: [],
  staffAttendance: [],
  staffLeaves: [],
  salaryStructures: [],
  loansAdvances: [],
  payrollPeriods: [],
  payrollItems: [],
  salaryPayments: [],
  coa: [],
  bankAccounts: [],
  vouchers: [],
  journalLines: [],
  bankTransactions: [],
  feeCategories: [],
  feeStructures: [],
  scholarships: [],
  invoices: [],
  invoicePayments: [],
  feeAdjustments: [],
  expenseCategories: [],
  expenses: [],
  gradingScales: [],
  notices: [],
  vehicles: [],
  routes: [],
  transportAssignments: [],
  hostels: [],
  hostelRooms: [],
  hostelAllocations: [],
  assets: [],
  auditLogs: [],
  attendanceCorrections: [],
  libraryCategories: [],
  assignments: [],
  rubrics: [],
  rubricCriteria: [],
  submissions: [],
  evaluations: [],
  scholarshipConfigs: [],
  studyGroups: [],
  groupInvitations: [],
  groupMemberships: [],
  conversations: [],
  inAppNotifications: [],
  userProfiles: [],
  departments: [],
  staffDepartments: [],
  noticeReads: [],
  guardianVerificationLogs: [],
  studentSubjectEnrollments: [],
}

export default async function Page() {
  const empty = {
    currentUserId: null as string | null,
    currentProfile: null as UserProfile | null,
    admissions: [] as Admission[],
    admissionsError: false,
    students: [] as Student[],
    books: [] as Book[],
    copies: [] as Copy[],
    loans: [] as Loan[],
    studentsError: false,
    libraryError: false,
    attendance: [] as Attendance[],
    charges: [] as FeeCharge[],
    payments: [] as FeePayment[],
    attendanceError: false,
    feesError: false,
    staff: [] as StaffMember[],
    staffError: false,
    exams: [] as Examination[],
    marks: [] as ExaminationMark[],
    examinationsError: false,
    timetable: [] as TimetableEvent[],
    timetableError: false,
    erp: emptyErp,
  }

  const supabase = await tryCreateSupabaseServerClient()
  if (!supabase) {
    return <PublicLandingPage plans={[]} authError={false} configMissing={true} />
  }
  const db = supabase

  let user: Awaited<ReturnType<typeof supabase.auth.getUser>>['data']['user'] = null
  let authError: Awaited<ReturnType<typeof supabase.auth.getUser>>['error'] = null
  try {
    const authRes = await supabase.auth.getUser()
    user = authRes.data.user
    authError = authRes.error
  } catch (err) {
    console.error(
      '[ScopeOS page] Auth service unreachable:',
      err instanceof Error ? err.name : 'UnknownError'
    )
    return <PublicLandingPage plans={[]} authError={true} />
  }

  if (!user) {
    let publicPlans: PublicSubscriptionPlan[] = []
    try {
      const { data: planRows } = await supabase
        .from('subscription_plans')
        .select(
          'id, code, name, description, currency_code, monthly_price_minor, quarterly_price_minor, annual_price_minor, max_students, max_staff, storage_limit_gb, live_minutes_monthly, support_level, trial_days, features'
        )
        .eq('active', true)
        .eq('is_custom', false)
        .order('monthly_price_minor', { ascending: true })
        .limit(6)
      if (Array.isArray(planRows)) {
        publicPlans = planRows.map(row => ({
          ...row,
          features: Array.isArray(row.features) ? row.features.map(String) : [],
        }))
      }
    } catch {
      publicPlans = []
    }

    return (
      <PublicLandingPage
        plans={publicPlans}
        authError={Boolean(authError && authError.name !== 'AuthSessionMissingError')}
      />
    )
  }

  const [{ data, error }, { data: profileData }] = await Promise.all([
    supabase
      .from('institution_memberships')
      .select('institution_id, role, institutions(name)')
      .eq('user_id', user.id)
      .eq('active', true)
      .limit(2),
    supabase
      .from('user_profiles')
      .select('user_id, institution_id, full_name, email, phone, avatar_file_id, account_status, mfa_enabled, last_login_at, last_login_ip')
      .eq('user_id', user.id)
      .maybeSingle(),
  ])

  const currentProfile = (profileData ?? null) as UserProfile | null
  if (currentProfile && currentProfile.account_status !== 'active') {
    return (
      <CollegeWorkspace
        email={user.email ?? null}
        membership={null}
        accessError={true}
        {...empty}
      />
    )
  }

  const rows = (data ?? []) as unknown as {
    institution_id: string
    role: string
    institutions: { name: string } | null
  }[]
  const membership =
    rows.length === 1
      ? {
          institutionId: rows[0].institution_id,
          role: rows[0].role,
          institutionName: rows[0].institutions?.name ?? 'ScopeOS Institution',
        }
      : null

  if (!membership) {
    return (
      <CollegeWorkspace
        email={user.email ?? null}
        membership={null}
        accessError={Boolean(error) || rows.length > 1}
        {...empty}
      />
    )
  }

  const role = membership.role
  const isAdmin = isAdminLikeRole(role)
  const isPortalRole = role === 'student' || role === 'parent'

  const canReadStudents = hasPermission(role, 'students.read') || isPortalRole
  const canReadAdmissions = hasPermission(role, 'admissions.read')
  const canReadLibrary = hasPermission(role, 'library.read')
  const canReadAttendance = hasPermission(role, 'attendance.read') || isPortalRole
  const canReadFees = hasPermission(role, 'finance.read') || role === 'parent'
  const canReadHR = hasPermission(role, 'payroll.read') || hasPermission(role, 'teachers.read') || isPortalRole
  const canReadExams = hasPermission(role, 'exams.read') || isPortalRole
  const canReadTimetable = hasPermission(role, 'timetable.read')
  const canReadAssignments = hasPermission(role, 'assignments.read')
  const canReadMessaging = hasPermission(role, 'messaging.directory') || hasPermission(role, 'groups.read')
  const canReadFoundation = isAdmin || role === 'academic_coordinator' || role === 'teacher' || isPortalRole

  async function loadBounded<T>(
    table: string,
    fields: string,
    limitRows = 1500
  ): Promise<{ data: T[]; error: boolean }> {
    const result = await db
      .from(table)
      .select(fields)
      .eq('institution_id', membership!.institutionId)
      .order('id')
      .limit(limitRows)
    if (result.error) return { data: [], error: true }
    return { data: (result.data ?? []) as unknown as T[], error: false }
  }

  const [
    admissionsResult,
    studentResult,
    bookResult,
    copyResult,
    loanResult,
    attendanceResult,
    chargeResult,
    paymentResult,
    examinationResult,
    markResult,
    scheduleResult,
    staffResult,
  ] = await Promise.all([
    canReadAdmissions
      ? supabase
          .from('admission_applications')
          .select('id, application_number, full_name, desired_program, guardian_name, guardian_phone, status, created_at, stream_name, entrance_score, documents_verified, internal_remarks, campaign_id')
          .eq('institution_id', membership.institutionId)
          .order('created_at', { ascending: false })
          .limit(300)
      : Promise.resolve({ data: [], error: null }),
    canReadStudents
      ? loadBounded<Student>('students', 'id, admission_application_id, admission_number, full_name, program, active, blood_group, roll_number, stream_name, batch_label, financial_hold, user_id, status, photo_file_id, class_id, section_id', 1500)
      : Promise.resolve({ data: [] as Student[], error: false }),
    canReadLibrary
      ? loadBounded<Book>('library_books', 'id, title, author, isbn, publisher, category, edition, active, shelf_location', 1500)
      : Promise.resolve({ data: [] as Book[], error: false }),
    canReadLibrary
      ? loadBounded<Copy>('library_book_copies', 'id, book_id, copy_number', 3000)
      : Promise.resolve({ data: [] as Copy[], error: false }),
    canReadLibrary
      ? loadBounded<Loan>('library_issues', 'id, copy_id, student_id, staff_id, borrower_type, issued_on, due_on, returned_at, fine_paisa, fine_paid', 2000)
      : Promise.resolve({ data: [] as Loan[], error: false }),
    canReadAttendance
      ? supabase
          .from('attendance_records')
          .select('id, student_id, attendance_date, status, class_id, section_id, subject_id')
          .eq('institution_id', membership.institutionId)
          .order('attendance_date', { ascending: false })
          .limit(3000)
          .then(r => ({ data: (r.data ?? []) as Attendance[], error: Boolean(r.error) }))
      : Promise.resolve({ data: [] as Attendance[], error: false }),
    canReadFees
      ? loadBounded<FeeCharge>('student_fee_charges', 'id, student_id, description, category, amount_paisa, due_date, created_at', 2000)
      : Promise.resolve({ data: [] as FeeCharge[], error: false }),
    canReadFees
      ? loadBounded<FeePayment>('student_fee_payments', 'id, charge_id, amount_paisa, method, recorded_at', 2000)
      : Promise.resolve({ data: [] as FeePayment[], error: false }),
    canReadExams
      ? loadBounded<Examination>('examinations', 'id, title, program, subject, exam_date, maximum_marks, published_at, practical_max_marks, internal_max_marks, assignment_max_marks', 500)
      : Promise.resolve({ data: [] as Examination[], error: false }),
    canReadExams
      ? loadBounded<ExaminationMark>('examination_marks', 'id, examination_id, student_id, marks, theory_marks, practical_marks, internal_marks, assignment_marks, attendance_marks, grade_label, grade_point', 3000)
      : Promise.resolve({ data: [] as ExaminationMark[], error: false }),
    canReadTimetable
      ? loadBounded<TimetableEvent>('timetable_events', 'id, program, subject, room, teacher, event_date, starts_at, ends_at, event_type', 1000)
      : Promise.resolve({ data: [] as TimetableEvent[], error: false }),
    canReadHR
      ? supabase
          .from('institution_staff')
          .select('id, employee_number, full_name, employee_type, department, job_title, email, phone, employment_status, contract_type, joining_date, qualification, experience_years, user_id, share_contact_phone, availability_status, photo_file_id')
          .eq('institution_id', membership.institutionId)
          .order('full_name')
          .limit(500)
          .then(async res => {
            if (res.error && (res.error.code === '42703' || res.error.code === 'PGRST204')) {
              return supabase
                .from('institution_staff')
                .select('id, employee_number, full_name, employee_type, department, job_title, email, phone, employment_status, contract_type, joining_date, qualification, experience_years, user_id')
                .eq('institution_id', membership.institutionId)
                .order('full_name')
                .limit(500)
            }
            return res
          })
      : Promise.resolve({ data: [], error: null }),
  ])

  // Privacy invariant: NEVER leak staff private phone numbers to parents/students unless share_contact_phone = true
  const sanitizedStaff = ((staffResult.data ?? []) as StaffMember[]).map(member => {
    if (!isPortalRole) return member
    if (member.employee_type !== 'teacher') return member
    return {
      ...member,
      phone: member.share_contact_phone ? member.phone : null,
      email: null,
    }
  })

  const foundationResult = canReadFoundation
    ? await Promise.all([
        supabase
          .from('institution_settings')
          .select('legal_name, address, phone, email, website, timezone, currency_code, communication_config, notice_config, attendance_config, exam_config, group_config')
          .eq('institution_id', membership.institutionId)
          .maybeSingle()
          .then(async res => {
            if (res.error && (res.error.code === '42703' || res.error.code === 'PGRST204')) {
              return supabase
                .from('institution_settings')
                .select('legal_name, address, phone, email, website, timezone, currency_code')
                .eq('institution_id', membership.institutionId)
                .maybeSingle()
            }
            return res
          }),
        supabase.from('academic_years').select('id, name, starts_on, ends_on, is_current, archived_at').eq('institution_id', membership.institutionId).order('starts_on', { ascending: false }).limit(50),
        supabase.from('programs').select('id, code, name, award, duration_semesters, active').eq('institution_id', membership.institutionId).order('name').limit(100),
        supabase.from('semesters').select('id, program_id, academic_year_id, semester_number, name, starts_on, ends_on').eq('institution_id', membership.institutionId).order('semester_number').limit(200),
        supabase.from('classes').select('id, program_id, academic_year_id, semester_id, name, active').eq('institution_id', membership.institutionId).order('name').limit(200),
        supabase.from('sections').select('id, class_id, code, capacity, active').eq('institution_id', membership.institutionId).order('code').limit(400),
        supabase.from('subjects').select('id, program_id, code, name, credit_hours, active').eq('institution_id', membership.institutionId).order('name').limit(500),
        isAdmin || role === 'academic_coordinator'
          ? supabase.from('students').select('id, admission_number, full_name, program, date_of_birth, gender, email, phone, address, program_id, academic_year_id, class_id, section_id').eq('institution_id', membership.institutionId).is('archived_at', null).order('full_name').limit(1500)
          : Promise.resolve({ data: [], error: null }),
        isAdmin || role === 'teacher'
          ? supabase.from('guardians').select('id, full_name, email, phone, relationship, user_id, verified_at').eq('institution_id', membership.institutionId).order('full_name').limit(1500)
          : Promise.resolve({ data: [], error: null }),
        supabase
          .from('teacher_class_assignments')
          .select('id, teacher_id, class_id, academic_year_id, section_id, is_class_teacher, effective_from, effective_to, active')
          .eq('institution_id', membership.institutionId)
          .limit(1000)
          .then(async res => {
            if (res.error && (res.error.code === '42703' || res.error.code === 'PGRST204')) {
              return supabase
                .from('teacher_class_assignments')
                .select('id, teacher_id, class_id, academic_year_id, section_id')
                .eq('institution_id', membership.institutionId)
                .limit(1000)
            }
            return res
          }),
        supabase
          .from('teacher_subject_assignments')
          .select('id, teacher_id, subject_id, class_id, academic_year_id, section_id, effective_from, effective_to, active')
          .eq('institution_id', membership.institutionId)
          .limit(1000)
          .then(async res => {
            if (res.error && (res.error.code === '42703' || res.error.code === 'PGRST204')) {
              return supabase
                .from('teacher_subject_assignments')
                .select('id, teacher_id, subject_id, class_id, academic_year_id, section_id')
                .eq('institution_id', membership.institutionId)
                .limit(1000)
            }
            return res
          }),
        isAdmin
          ? supabase.from('institution_memberships').select('id, user_id, role, active').eq('institution_id', membership.institutionId).order('created_at', { ascending: false }).limit(1500)
          : Promise.resolve({ data: [], error: null }),
        isAdmin || role === 'teacher'
          ? supabase
              .from('student_guardians')
              .select('student_id, guardian_id, relationship, is_primary, verified_at, revoked_at, revoke_reason, access_scope')
              .eq('institution_id', membership.institutionId)
              .limit(2000)
              .then(async res => {
                if (res.error && (res.error.code === '42703' || res.error.code === 'PGRST204')) {
                  return supabase
                    .from('student_guardians')
                    .select('student_id, guardian_id, relationship, is_primary, verified_at')
                    .eq('institution_id', membership.institutionId)
                    .limit(2000)
                }
                return res
              })
          : Promise.resolve({ data: [], error: null }),
      ])
    : null

  const foundation = foundationResult
    ? {
        settings: foundationResult[0].data,
        years: foundationResult[1].data ?? [],
        programs: foundationResult[2].data ?? [],
        semesters: foundationResult[3].data ?? [],
        classes: foundationResult[4].data ?? [],
        sections: foundationResult[5].data ?? [],
        subjects: foundationResult[6].data ?? [],
        students: foundationResult[7].data ?? [],
        guardians: foundationResult[8].data ?? [],
        classAssignments: foundationResult[9].data ?? [],
        subjectAssignments: foundationResult[10].data ?? [],
        memberships: foundationResult[11].data ?? [],
        guardianLinks: foundationResult[12].data ?? [],
        loadError: foundationResult.some(result => Boolean(result.error)),
      }
    : {
        settings: null,
        years: [],
        programs: [],
        semesters: [],
        classes: [],
        sections: [],
        subjects: [],
        students: [],
        guardians: [],
        classAssignments: [],
        subjectAssignments: [],
        memberships: [],
        guardianLinks: [],
        loadError: false,
      }

  const canPayroll = hasPermission(role, 'payroll.read')
  const canOps = hasPermission(role, 'campus_ops.manage')
  const canAudit = hasPermission(role, 'audit.view')

  const [
    sessionsRes,
    enrollmentsRes,
    notesRes,
    campaignsRes,
    staffAttRes,
    leavesRes,
    salStructRes,
    loansAdvRes,
    payPeriodsRes,
    payItemsRes,
    salPayRes,
    coaRes,
    bankAccRes,
    vouchersRes,
    journalRes,
    bankTxnRes,
    feeCatsRes,
    feeStructRes,
    scholarRes,
    invoicesRes,
    invPayRes,
    expCatsRes,
    expensesRes,
    scalesRes,
    noticesRes,
    vehRes,
    routesRes,
    transAssignRes,
    hostelsRes,
    roomsRes,
    hostelAllocRes,
    assetsRes,
    auditRes,
    libCatRes,
    assignmentsRes,
    rubricsRes,
    criteriaRes,
    submissionsRes,
    evaluationsRes,
    scholarCfgRes,
    groupsRes,
    invitesRes,
    groupMemRes,
    convsRes,
    notifRes,
    deptsRes,
    staffDeptsRes,
    noticeReadsRes,
    guardianLogsRes,
  ] = await Promise.all([
    canReadStudents ? supabase.from('academic_sessions').select('id, academic_year_id, name, session_type, starts_on, ends_on, is_current').eq('institution_id', membership.institutionId).order('starts_on') : Promise.resolve({ data: [] }),
    canReadStudents ? supabase.from('student_enrollments').select('id, student_id, academic_year_id, program_id, class_id, section_id, stream_name, batch_label, roll_number, status, enrolled_on, completed_on, remarks').eq('institution_id', membership.institutionId).order('enrolled_on', { ascending: false }).limit(1500) : Promise.resolve({ data: [] }),
    canReadStudents && !isPortalRole ? supabase.from('student_notes_records').select('id, student_id, record_type, title, details, recorded_on').eq('institution_id', membership.institutionId).order('recorded_on', { ascending: false }).limit(500) : Promise.resolve({ data: [] }),
    canReadAdmissions ? supabase.from('admission_campaigns').select('id, title, program_name, class_name, stream_name, starts_on, deadline, capacity, application_fee_paisa, eligibility, required_documents, status').eq('institution_id', membership.institutionId).order('starts_on', { ascending: false }) : Promise.resolve({ data: [] }),
    canPayroll ? supabase.from('staff_attendance_records').select('id, staff_id, attendance_date, status, check_in, check_out').eq('institution_id', membership.institutionId).order('attendance_date', { ascending: false }).limit(500) : Promise.resolve({ data: [] }),
    canPayroll ? supabase.from('staff_leaves').select('id, staff_id, leave_type, starts_on, ends_on, reason, status').eq('institution_id', membership.institutionId).order('starts_on', { ascending: false }).limit(300) : Promise.resolve({ data: [] }),
    canPayroll ? supabase.from('salary_structures').select('id, staff_id, basic_salary_paisa, house_allowance_paisa, transport_allowance_paisa, teaching_allowance_paisa, medical_allowance_paisa, other_allowance_paisa, pf_rate_bps, ssf_rate_bps, tax_rate_bps, other_deduction_paisa, active').eq('institution_id', membership.institutionId).eq('active', true) : Promise.resolve({ data: [] }),
    canPayroll ? supabase.from('employee_loans_advances').select('id, staff_id, kind, principal_paisa, monthly_installment_paisa, remaining_paisa, status, notes').eq('institution_id', membership.institutionId).order('created_at', { ascending: false }) : Promise.resolve({ data: [] }),
    canPayroll ? supabase.from('payroll_periods').select('id, period_year, period_month, label, status').eq('institution_id', membership.institutionId).order('period_year', { ascending: false }).order('period_month', { ascending: false }) : Promise.resolve({ data: [] }),
    canPayroll ? supabase.from('payroll_items').select('id, period_id, staff_id, basic_paisa, total_allowances_paisa, gross_paisa, tax_deduction_paisa, pf_deduction_paisa, ssf_deduction_paisa, loan_deduction_paisa, total_deductions_paisa, net_paisa, paid_paisa, status').eq('institution_id', membership.institutionId).order('created_at', { ascending: false }).limit(1000) : Promise.resolve({ data: [] }),
    canPayroll ? supabase.from('salary_payments').select('id, payroll_item_id, amount_paisa, method, payment_date, reference_no, voucher_id').eq('institution_id', membership.institutionId).order('payment_date', { ascending: false }).limit(1000) : Promise.resolve({ data: [] }),
    hasPermission(role, 'finance.fees.manage') ? supabase.from('chart_of_accounts').select('id, code, name, account_type, active').eq('institution_id', membership.institutionId).order('code') : Promise.resolve({ data: [] }),
    hasPermission(role, 'finance.fees.manage') ? supabase.from('bank_cash_accounts').select('id, account_name, account_type, bank_name, account_number, chart_account_id, opening_balance_paisa, current_balance_paisa').eq('institution_id', membership.institutionId).order('account_name') : Promise.resolve({ data: [] }),
    hasPermission(role, 'finance.fees.manage') ? supabase.from('accounting_vouchers').select('id, voucher_number, voucher_type, voucher_date, reference, narration, status, total_debit_paisa, total_credit_paisa').eq('institution_id', membership.institutionId).order('voucher_date', { ascending: false }).limit(200) : Promise.resolve({ data: [] }),
    hasPermission(role, 'finance.fees.manage') ? supabase.from('journal_lines').select('id, voucher_id, account_id, debit_paisa, credit_paisa, description').eq('institution_id', membership.institutionId).limit(1000) : Promise.resolve({ data: [] }),
    hasPermission(role, 'finance.fees.manage') ? supabase.from('bank_transactions').select('id, bank_account_id, txn_date, txn_type, amount_paisa, reference, description, reconciled').eq('institution_id', membership.institutionId).order('txn_date', { ascending: false }).limit(300) : Promise.resolve({ data: [] }),
    hasPermission(role, 'finance.fees.manage') ? supabase.from('fee_categories').select('id, code, name, description, is_active').eq('institution_id', membership.institutionId).order('name') : Promise.resolve({ data: [] }),
    hasPermission(role, 'finance.fees.manage') ? supabase.from('fee_structures').select('id, name, category, frequency, amount_paisa, active').eq('institution_id', membership.institutionId).order('name') : Promise.resolve({ data: [] }),
    hasPermission(role, 'finance.fees.manage') ? supabase.from('fee_scholarships').select('id, student_id, title, scholarship_type, discount_kind, discount_value, status').eq('institution_id', membership.institutionId) : Promise.resolve({ data: [] }),
    canReadFees ? supabase.from('fee_invoices').select('id, invoice_number, student_id, issue_date, due_date, subtotal_paisa, discount_paisa, total_paisa, paid_paisa, status, notes').eq('institution_id', membership.institutionId).order('issue_date', { ascending: false }).limit(1500) : Promise.resolve({ data: [] }),
    canReadFees ? supabase.from('fee_invoice_payments').select('id, invoice_id, student_id, receipt_number, amount_paisa, method, bank_account_id, reference, status, reversal_of_id, reversal_reason, notes, recorded_at').eq('institution_id', membership.institutionId).order('recorded_at', { ascending: false }).limit(1500) : Promise.resolve({ data: [] }),
    hasPermission(role, 'finance.expenses.manage') ? supabase.from('expense_categories').select('id, code, name, description, is_active').eq('institution_id', membership.institutionId).order('name') : Promise.resolve({ data: [] }),
    hasPermission(role, 'finance.expenses.manage') ? supabase.from('expenses').select('id, expense_number, category_id, category_name, expense_date, amount_paisa, payment_method, bank_account_id, vendor_name, reference, description, supporting_file_id, status, created_at').eq('institution_id', membership.institutionId).order('expense_date', { ascending: false }).limit(500) : Promise.resolve({ data: [] }),
    supabase.from('grading_scales').select('id, scheme_id, grade_label, min_percentage, max_percentage, grade_point, remarks').eq('institution_id', membership.institutionId).order('min_percentage', { ascending: false }),
    supabase
      .from('notices')
      .select('id, title, body, category, priority, target_audience, target_audiences, notice_kind, department_id, academic_year_id, semester_id, target_class_id, target_section_id, status, publish_at, effective_at, expires_at, attachment_file_ids, require_acknowledgement, created_by, approved_by, approved_at, archived_at, version_number, created_at, updated_at')
      .eq('institution_id', membership.institutionId)
      .order('publish_at', { ascending: false })
      .limit(100)
      .then(async res => {
        if (res.error && (res.error.code === '42703' || res.error.code === 'PGRST204')) {
          return supabase
            .from('notices')
            .select('id, title, body, category, priority, target_audience, status, publish_at, expires_at, attachment_file_ids, created_by')
            .eq('institution_id', membership.institutionId)
            .order('publish_at', { ascending: false })
            .limit(100)
        }
        return res
      }),
    canOps ? supabase.from('transport_vehicles').select('id, registration_number, vehicle_name, driver_name, driver_phone, capacity, status').eq('institution_id', membership.institutionId) : Promise.resolve({ data: [] }),
    canOps ? supabase.from('transport_routes').select('id, vehicle_id, route_name, stops, monthly_fee_paisa').eq('institution_id', membership.institutionId) : Promise.resolve({ data: [] }),
    canOps ? supabase.from('transport_assignments').select('id, route_id, student_id, stop_name, active').eq('institution_id', membership.institutionId) : Promise.resolve({ data: [] }),
    canOps ? supabase.from('hostels').select('id, name, hostel_type, warden_name, total_floors').eq('institution_id', membership.institutionId) : Promise.resolve({ data: [] }),
    canOps ? supabase.from('hostel_rooms').select('id, hostel_id, room_number, floor_number, capacity, monthly_fee_paisa').eq('institution_id', membership.institutionId) : Promise.resolve({ data: [] }),
    canOps ? supabase.from('hostel_allocations').select('id, room_id, student_id, bed_label, checked_in_on, deposit_paisa, status').eq('institution_id', membership.institutionId) : Promise.resolve({ data: [] }),
    canOps ? supabase.from('institutional_assets').select('id, asset_code, name, category, vendor_name, purchase_date, purchase_cost_paisa, quantity, assigned_to, status').eq('institution_id', membership.institutionId).order('asset_code') : Promise.resolve({ data: [] }),
    canAudit ? supabase.from('audit_logs').select('id, actor_user_id, module_name, action_name, resource_type, resource_id, ip_address, summary, created_at').eq('institution_id', membership.institutionId).order('created_at', { ascending: false }).limit(100) : Promise.resolve({ data: [] }),
    canReadLibrary ? supabase.from('library_categories').select('id, name, description').eq('institution_id', membership.institutionId).order('name') : Promise.resolve({ data: [] }),
    canReadAssignments ? supabase.from('assignments').select('id, title, assessment_type, instructions, class_id, section_id, subject_id, group_id, rubric_id, reference_file_ids, allowed_formats, max_marks, due_at, allow_late, allow_resubmission, status, results_published_at, created_by, created_at').eq('institution_id', membership.institutionId).order('due_at', { ascending: false }).limit(300) : Promise.resolve({ data: [] }),
    canReadAssignments ? supabase.from('evaluation_rubrics').select('id, title, description, created_by').eq('institution_id', membership.institutionId).limit(100) : Promise.resolve({ data: [] }),
    canReadAssignments ? supabase.from('rubric_criteria').select('id, rubric_id, criterion_name, description, max_score, weight_order').eq('institution_id', membership.institutionId).order('weight_order').limit(500) : Promise.resolve({ data: [] }),
    canReadAssignments ? supabase.from('assignment_submissions').select('id, assignment_id, student_id, submitted_by, version_number, is_latest, written_response, file_ids, video_file_id, status, submitted_at').eq('institution_id', membership.institutionId).order('submitted_at', { ascending: false }).limit(1000) : Promise.resolve({ data: [] }),
    canReadAssignments ? supabase.from('submission_evaluations').select('id, submission_id, assignment_id, student_id, evaluator_user_id, total_marks, rubric_scores, feedback, evaluation_status, published_at, evaluated_at').eq('institution_id', membership.institutionId).order('evaluated_at', { ascending: false }).limit(1000) : Promise.resolve({ data: [] }),
    hasPermission(role, 'scholarship.evaluate') ? supabase.from('scholarship_evaluation_configs').select('id, name, academic_year_id, exam_weight_pct, practical_weight_pct, assignment_weight_pct, attendance_weight_pct, min_attendance_pct, min_score_pct').eq('institution_id', membership.institutionId).order('created_at', { ascending: false }).limit(20) : Promise.resolve({ data: [] }),
    canReadMessaging ? supabase.from('study_groups').select('id, name, description, avatar_file_id, class_id, section_id, subject_id, created_by, allow_student_posts, allow_attachments, is_closed, created_at').eq('institution_id', membership.institutionId).order('created_at', { ascending: false }).limit(100) : Promise.resolve({ data: [] }),
    canReadMessaging && hasPermission(role, 'groups.manage') ? supabase.from('group_invitations').select('id, group_id, token, expires_at, revoked_at, max_uses, uses_count, created_at').eq('institution_id', membership.institutionId).order('created_at', { ascending: false }).limit(100) : Promise.resolve({ data: [] }),
    canReadMessaging ? supabase.from('group_memberships').select('id, group_id, user_id, student_id, member_role, status, approved_at, created_at').eq('institution_id', membership.institutionId).limit(500) : Promise.resolve({ data: [] }),
    canReadMessaging
      ? supabase
          .from('conversations')
          .select('id, conversation_type, group_id, student_id, department_id, channel_key, context_label, title, created_by, last_message_at')
          .eq('institution_id', membership.institutionId)
          .order('last_message_at', { ascending: false })
          .limit(100)
          .then(async res => {
            if (res.error && (res.error.code === '42703' || res.error.code === 'PGRST204')) {
              return supabase
                .from('conversations')
                .select('id, conversation_type, group_id, student_id, title, created_by, last_message_at')
                .eq('institution_id', membership.institutionId)
                .order('last_message_at', { ascending: false })
                .limit(100)
            }
            return res
          })
      : Promise.resolve({ data: [] }),
    supabase.from('notifications').select('id, event_type, title, body, link_module, link_entity_id, read_at, created_at').eq('institution_id', membership.institutionId).eq('recipient_user_id', user.id).order('created_at', { ascending: false }).limit(30),
    supabase.from('departments').select('id, code, name, department_type, description, head_staff_id, contact_email, contact_phone, office_location, is_contactable_by_parents, is_contactable_by_teachers, is_contactable_by_students, active').eq('institution_id', membership.institutionId).order('name').then(r => (r.error ? { data: [] } : r)),
    !isPortalRole ? supabase.from('staff_department_assignments').select('id, staff_id, department_id, role_title, is_head, is_coordinator, is_primary_contact, responsibilities, active').eq('institution_id', membership.institutionId).then(r => (r.error ? { data: [] } : r)) : Promise.resolve({ data: [] }),
    supabase.from('notice_reads').select('notice_id, user_id, read_at, acknowledged_at').eq('institution_id', membership.institutionId).then(async r => {
      if (r.error && (r.error.code === '42703' || r.error.code === 'PGRST204')) {
        return supabase.from('notice_reads').select('notice_id, user_id, read_at').eq('institution_id', membership.institutionId)
      }
      return r.error ? { data: [] } : r
    }),
    isAdmin ? supabase.from('guardian_verification_logs').select('id, student_id, guardian_id, action, actor_user_id, notes, created_at').eq('institution_id', membership.institutionId).order('created_at', { ascending: false }).limit(50).then(r => (r.error ? { data: [] } : r)) : Promise.resolve({ data: [] }),
  ])

  let superAdminOverview: SuperAdminOverviewData | null = null
  let platformSettings: PlatformSettingsRecord | null = null
  let platformCommercial: PlatformCommercialBundle | undefined = undefined
  if (role === 'super_admin') {
    const { createSupabaseAdminClient } = await import('@/lib/supabase/admin')
    const adminDb = createSupabaseAdminClient()
    const [ovRes, psRes, plansRes, subsRes, discRes, invRes, payRes, bcRes, liveCntRes, logsRes, demoReqRes, dataReqRes, unsubCntRes] = await Promise.all([
      supabase.rpc('get_super_admin_overview'),
      supabase.from('platform_settings').select('*').eq('id', 'scopeos-default').maybeSingle(),
      supabase.from('subscription_plans').select('*').order('monthly_price_minor').then(r => (r.error ? { data: [] } : r)),
      supabase.from('institution_subscriptions').select('*').order('created_at', { ascending: false }).limit(200).then(r => (r.error ? { data: [] } : r)),
      supabase.from('platform_discounts').select('*').order('created_at', { ascending: false }).limit(200).then(r => (r.error ? { data: [] } : r)),
      supabase.from('platform_invoices').select('*').order('created_at', { ascending: false }).limit(300).then(r => (r.error ? { data: [] } : r)),
      supabase.from('platform_payments').select('*').order('recorded_at', { ascending: false }).limit(300).then(r => (r.error ? { data: [] } : r)),
      supabase.from('platform_broadcasts').select('*').order('created_at', { ascending: false }).limit(100).then(r => (r.error ? { data: [] } : r)),
      supabase.from('live_classes').select('id', { count: 'exact', head: true }).then(r => (r.error ? { count: 0 } : r)),
      supabase.from('notification_delivery_logs').select('id, event_type, channel, status, created_at, last_error').order('created_at', { ascending: false }).limit(50).then(r => (r.error ? { data: [] } : r)),
      supabase.from('public_demo_requests').select('id, request_type, full_name, email, phone, institution_name, institution_type, country, estimated_students, message, status, internal_notes, created_at').order('created_at', { ascending: false }).limit(100).then(r => (r.error ? { data: [] } : r)),
      supabase.from('data_deletion_requests').select('id, reference_code, request_type, full_name, email, institution_name, role_description, details, status, notes, created_at').order('created_at', { ascending: false }).limit(100).then(r => (r.error ? { data: [] } : r)),
      supabase.from('email_unsubscribes').select('id', { count: 'exact', head: true }).then(r => (r.error ? { count: 0 } : r)),
    ])
    superAdminOverview = (ovRes.data ?? null) as SuperAdminOverviewData | null
    platformSettings = (psRes.data ?? null) as PlatformSettingsRecord | null

    let admins: PlatformAdminAccount[] = []
    if (adminDb) {
      const [{ data: memRows }, { data: profRows }] = await Promise.all([
        adminDb.from('institution_memberships').select('user_id, institution_id, role, active, institutions(name)').eq('role', 'admin').limit(200),
        adminDb.from('user_profiles').select('user_id, full_name, email, last_login_at, account_status').limit(500),
      ])
      const profMap = new Map((profRows ?? []).map(p => [p.user_id, p]))
      admins = (memRows ?? []).map(m => {
        const p = profMap.get(m.user_id)
        const inst = m.institutions as unknown as { name?: string } | null
        return {
          user_id: m.user_id,
          institution_id: m.institution_id,
          institution_name: inst?.name || m.institution_id.slice(0, 8),
          role: m.role,
          active: Boolean(m.active),
          full_name: p?.full_name ?? null,
          email: p?.email ?? null,
          last_login_at: p?.last_login_at ?? null,
          account_status: p?.account_status ?? 'active',
        }
      })
    }

    platformCommercial = {
      plans: (plansRes.data ?? []) as SubscriptionPlanRecord[],
      subscriptions: (subsRes.data ?? []) as PlatformCommercialBundle['subscriptions'],
      discounts: (discRes.data ?? []) as PlatformDiscountRecord[],
      invoices: (invRes.data ?? []) as PlatformInvoiceRecord[],
      payments: (payRes.data ?? []) as PlatformPaymentRecord[],
      broadcasts: (bcRes.data ?? []) as PlatformBroadcastRecord[],
      admins,
      liveSessionsCount: liveCntRes.count ?? 0,
      deliveryLogs: (logsRes.data ?? []) as PlatformCommercialBundle['deliveryLogs'],
      demoRequests: (demoReqRes.data ?? []) as PlatformCommercialBundle['demoRequests'],
      dataRequests: (dataReqRes.data ?? []) as PlatformCommercialBundle['dataRequests'],
      unsubscribedCount: unsubCntRes.count ?? 0,
    }
  }

  const [customRolesRes, staffInvRes, liveClassesRes, livePartRes, liveMsgRes] = await Promise.all([
    isAdmin ? supabase.from('institution_roles').select('id, name, slug, description, base_role, template_key, active').eq('institution_id', membership.institutionId).order('name').then(r => (r.error ? { data: [] } : r)) : Promise.resolve({ data: [] }),
    isAdmin ? supabase.from('staff_invitations').select('id, email, full_name, designation, base_role, status, created_at, provider_message').eq('institution_id', membership.institutionId).order('created_at', { ascending: false }).limit(50).then(r => (r.error ? { data: [] } : r)) : Promise.resolve({ data: [] }),
    supabase.from('live_classes').select('id, title, description, subject_id, class_id, section_id, host_user_id, meeting_code, provider, provider_room_name, scheduled_date, starts_at, ends_at, timezone, status, waiting_room_enabled, recording_enabled, is_locked, min_attendance_pct, attendance_synced_at').eq('institution_id', membership.institutionId).order('scheduled_date', { ascending: false }).limit(100).then(r => (r.error ? { data: [] } : r)),
    supabase.from('live_class_participants').select('id, live_class_id, user_id, display_name, participant_role, admission_status, is_muted, hand_raised').eq('institution_id', membership.institutionId).limit(300).then(r => (r.error ? { data: [] } : r)),
    supabase.from('live_class_messages').select('id, live_class_id, sender_name, body, created_at').eq('institution_id', membership.institutionId).order('created_at', { ascending: true }).limit(300).then(r => (r.error ? { data: [] } : r)),
  ])

  const erp: ErpBundle = {
    sessions: (sessionsRes.data ?? []) as ErpBundle['sessions'],
    enrollments: (enrollmentsRes.data ?? []) as ErpBundle['enrollments'],
    studentNotes: (notesRes.data ?? []) as ErpBundle['studentNotes'],
    campaigns: (campaignsRes.data ?? []) as ErpBundle['campaigns'],
    staffAttendance: (staffAttRes.data ?? []) as ErpBundle['staffAttendance'],
    staffLeaves: (leavesRes.data ?? []) as ErpBundle['staffLeaves'],
    salaryStructures: (salStructRes.data ?? []) as ErpBundle['salaryStructures'],
    loansAdvances: (loansAdvRes.data ?? []) as ErpBundle['loansAdvances'],
    payrollPeriods: (payPeriodsRes.data ?? []) as ErpBundle['payrollPeriods'],
    payrollItems: (payItemsRes.data ?? []) as ErpBundle['payrollItems'],
    salaryPayments: (salPayRes.data ?? []) as ErpBundle['salaryPayments'],
    coa: (coaRes.data ?? []) as ErpBundle['coa'],
    bankAccounts: (bankAccRes.data ?? []) as ErpBundle['bankAccounts'],
    vouchers: (vouchersRes.data ?? []) as ErpBundle['vouchers'],
    journalLines: (journalRes.data ?? []) as ErpBundle['journalLines'],
    bankTransactions: (bankTxnRes.data ?? []) as ErpBundle['bankTransactions'],
    feeCategories: (feeCatsRes.data ?? []) as ErpBundle['feeCategories'],
    feeStructures: (feeStructRes.data ?? []) as ErpBundle['feeStructures'],
    scholarships: (scholarRes.data ?? []) as ErpBundle['scholarships'],
    invoices: (invoicesRes.data ?? []) as ErpBundle['invoices'],
    invoicePayments: (invPayRes.data ?? []) as ErpBundle['invoicePayments'],
    expenseCategories: (expCatsRes.data ?? []) as ErpBundle['expenseCategories'],
    expenses: (expensesRes.data ?? []) as ErpBundle['expenses'],
    gradingScales: (scalesRes.data ?? []) as ErpBundle['gradingScales'],
    notices: (noticesRes.data ?? []) as ErpBundle['notices'],
    vehicles: (vehRes.data ?? []) as ErpBundle['vehicles'],
    routes: (routesRes.data ?? []) as ErpBundle['routes'],
    transportAssignments: (transAssignRes.data ?? []) as ErpBundle['transportAssignments'],
    hostels: (hostelsRes.data ?? []) as ErpBundle['hostels'],
    hostelRooms: (roomsRes.data ?? []) as ErpBundle['hostelRooms'],
    hostelAllocations: (hostelAllocRes.data ?? []) as ErpBundle['hostelAllocations'],
    assets: (assetsRes.data ?? []) as ErpBundle['assets'],
    auditLogs: (auditRes.data ?? []) as ErpBundle['auditLogs'],
    libraryCategories: (libCatRes.data ?? []) as ErpBundle['libraryCategories'],
    assignments: (assignmentsRes.data ?? []) as ErpBundle['assignments'],
    rubrics: (rubricsRes.data ?? []) as ErpBundle['rubrics'],
    rubricCriteria: (criteriaRes.data ?? []) as ErpBundle['rubricCriteria'],
    submissions: (submissionsRes.data ?? []) as ErpBundle['submissions'],
    evaluations: (evaluationsRes.data ?? []) as ErpBundle['evaluations'],
    scholarshipConfigs: (scholarCfgRes.data ?? []) as ErpBundle['scholarshipConfigs'],
    studyGroups: (groupsRes.data ?? []) as ErpBundle['studyGroups'],
    groupInvitations: (invitesRes.data ?? []) as ErpBundle['groupInvitations'],
    groupMemberships: (groupMemRes.data ?? []) as ErpBundle['groupMemberships'],
    conversations: (convsRes.data ?? []) as ErpBundle['conversations'],
    inAppNotifications: (notifRes.data ?? []) as ErpBundle['inAppNotifications'],
    departments: (deptsRes.data ?? []) as ErpBundle['departments'],
    staffDepartments: (staffDeptsRes.data ?? []) as ErpBundle['staffDepartments'],
    noticeReads: (noticeReadsRes.data ?? []) as ErpBundle['noticeReads'],
    guardianVerificationLogs: (guardianLogsRes.data ?? []) as ErpBundle['guardianVerificationLogs'],
  }

  const rawSettings = foundation.settings as unknown as {
    communication_config?: FoundationData['communicationConfig']
    notice_config?: FoundationData['noticeConfig']
    attendance_config?: FoundationData['attendanceConfig']
    exam_config?: FoundationData['examConfig']
    group_config?: FoundationData['groupConfig']
  } | null

  return (
    <CollegeWorkspace
      currentUserId={user.id}
      currentProfile={currentProfile}
      exams={examinationResult.data.sort((a, b) => (b.exam_date || '').localeCompare(a.exam_date || ''))}
      marks={markResult.data}
      examinationsError={studentResult.error || examinationResult.error || markResult.error}
      timetable={scheduleResult.data}
      timetableError={scheduleResult.error}
      staff={sanitizedStaff}
      staffError={Boolean(staffResult.error)}
      email={user.email ?? null}
      membership={membership}
      foundation={
        {
          ...foundation,
          institutionId: membership.institutionId,
          institutionName: membership.institutionName,
          role: membership.role,
          staff: sanitizedStaff as FoundationData['staff'],
          auditLogs: erp.auditLogs,
          departments: erp.departments ?? [],
          staffDepartments: erp.staffDepartments ?? [],
          guardianVerificationLogs: erp.guardianVerificationLogs ?? [],
          communicationConfig: rawSettings?.communication_config ?? null,
          noticeConfig: rawSettings?.notice_config ?? null,
          attendanceConfig: rawSettings?.attendance_config ?? null,
          examConfig: rawSettings?.exam_config ?? null,
          groupConfig: rawSettings?.group_config ?? null,
          customRoles: (customRolesRes.data ?? []) as CustomRoleRow[],
          staffInvitations: (staffInvRes.data ?? []) as StaffInvitationRow[],
        } as FoundationData
      }
      accessError={false}
      admissions={(admissionsResult.data ?? []) as Admission[]}
      admissionsError={Boolean(admissionsResult.error) || (isAdmin && studentResult.error)}
      students={studentResult.data}
      studentsError={studentResult.error}
      books={bookResult.data}
      copies={copyResult.data}
      loans={loanResult.data.sort((a, b) => (b.issued_on || '').localeCompare(a.issued_on || ''))}
      libraryError={studentResult.error || bookResult.error || copyResult.error || loanResult.error}
      attendance={attendanceResult.data}
      charges={chargeResult.data.sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''))}
      payments={paymentResult.data.sort((a, b) => (b.recorded_at || '').localeCompare(a.recorded_at || ''))}
      attendanceError={studentResult.error || attendanceResult.error}
      feesError={studentResult.error || chargeResult.error || paymentResult.error}
      erp={erp}
      superAdminOverview={superAdminOverview}
      platformSettings={platformSettings}
      platformCommercial={platformCommercial}
      liveClasses={(liveClassesRes.data ?? []) as LiveClassRecord[]}
      liveParticipants={(livePartRes.data ?? []) as LiveParticipantRow[]}
      liveMessages={(liveMsgRes.data ?? []) as LiveMessageRow[]}
    />
  )
}
