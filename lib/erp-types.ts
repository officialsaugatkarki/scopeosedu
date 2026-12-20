export type AcademicSession = {
  id: string
  academic_year_id: string
  name: string
  session_type: string
  starts_on: string
  ends_on: string
  is_current: boolean
}

export type StudentEnrollment = {
  id: string
  student_id: string
  academic_year_id: string
  program_id: string | null
  class_id: string | null
  section_id: string | null
  stream_name: string | null
  batch_label: string | null
  roll_number: string | null
  status: string
  enrolled_on: string
  completed_on: string | null
  remarks: string | null
}

export type StudentNoteRecord = {
  id: string
  student_id: string
  record_type: string
  title: string
  details: string | null
  recorded_on: string
}

export type AdmissionCampaign = {
  id: string
  title: string
  program_name: string
  class_name: string | null
  stream_name: string | null
  starts_on: string
  deadline: string
  capacity: number
  application_fee_paisa: number
  eligibility: string | null
  required_documents: string | null
  status: 'not_started' | 'open' | 'closed'
}

export type StaffAttendanceRecord = {
  id: string
  staff_id: string
  attendance_date: string
  status: string
  check_in: string | null
  check_out: string | null
}

export type StaffLeave = {
  id: string
  staff_id: string
  leave_type: string
  starts_on: string
  ends_on: string
  reason: string | null
  status: string
}

export type SalaryStructure = {
  id: string
  staff_id: string
  basic_salary_paisa: number
  house_allowance_paisa: number
  transport_allowance_paisa: number
  teaching_allowance_paisa: number
  medical_allowance_paisa: number
  other_allowance_paisa: number
  pf_rate_bps: number
  ssf_rate_bps: number
  tax_rate_bps: number
  other_deduction_paisa: number
  active: boolean
}

export type EmployeeLoanAdvance = {
  id: string
  staff_id: string
  kind: 'advance' | 'loan'
  principal_paisa: number
  monthly_installment_paisa: number
  remaining_paisa: number
  status: string
  notes: string | null
}

export type PayrollPeriod = {
  id: string
  period_year: number
  period_month: number
  label: string
  status: 'open' | 'closed'
}

export type PayrollItem = {
  id: string
  period_id: string
  staff_id: string
  basic_paisa: number
  total_allowances_paisa: number
  gross_paisa: number
  tax_deduction_paisa: number
  pf_deduction_paisa: number
  ssf_deduction_paisa: number
  loan_deduction_paisa: number
  total_deductions_paisa: number
  net_paisa: number
  paid_paisa: number
  status: string
}

export type SalaryPayment = {
  id: string
  payroll_item_id: string
  amount_paisa: number
  method: string
  payment_date: string
  reference_no: string | null
  voucher_id: string | null
}

export type ChartAccount = {
  id: string
  code: string
  name: string
  account_type: 'asset' | 'liability' | 'equity' | 'income' | 'expense'
  active: boolean
}

export type BankCashAccount = {
  id: string
  account_name: string
  account_type: 'cash' | 'bank'
  bank_name: string | null
  account_number: string | null
  chart_account_id: string | null
  opening_balance_paisa: number
  current_balance_paisa: number
}

export type AccountingVoucher = {
  id: string
  voucher_number: string
  voucher_type: string
  voucher_date: string
  reference: string | null
  narration: string
  status: 'draft' | 'posted' | 'reversed'
  total_debit_paisa: number
  total_credit_paisa: number
}

export type JournalLine = {
  id: string
  voucher_id: string
  account_id: string
  debit_paisa: number
  credit_paisa: number
  description: string | null
}

export type BankTransaction = {
  id: string
  bank_account_id: string
  txn_date: string
  txn_type: string
  amount_paisa: number
  reference: string | null
  description: string | null
  reconciled: boolean
}

export type FeeStructure = {
  id: string
  name: string
  category: string
  frequency: string
  amount_paisa: number
  active: boolean
}

export type FeeScholarship = {
  id: string
  student_id: string
  title: string
  scholarship_type: string
  discount_kind: 'percent' | 'fixed'
  discount_value: number
  status: string
}

export type FeeInvoice = {
  id: string
  invoice_number: string
  student_id: string
  issue_date: string
  due_date: string
  subtotal_paisa: number
  discount_paisa: number
  total_paisa: number
  paid_paisa: number
  status: string
  notes: string | null
}

export type GradingScale = {
  id: string
  scheme_id: string
  grade_label: string
  min_percentage: number
  max_percentage: number
  grade_point: number
  remarks: string | null
}

export type NoticeItem = {
  id: string
  title: string
  body: string
  category: string
  priority: string
  target_audience: string
  target_audiences?: string[]
  notice_kind?: 'official' | 'class_announcement'
  department_id?: string | null
  academic_year_id?: string | null
  semester_id?: string | null
  target_class_id?: string | null
  target_section_id?: string | null
  status: string
  publish_at: string
  effective_at?: string | null
  expires_at?: string | null
  attachment_file_ids?: string[]
  require_acknowledgement?: boolean
  created_by?: string | null
  approved_by?: string | null
  approved_at?: string | null
  archived_at?: string | null
  version_number?: number
  created_at?: string
  updated_at?: string
}

export type NoticeReadEntry = {
  notice_id: string
  user_id: string
  read_at: string
  acknowledged_at?: string | null
}

export type DepartmentRecord = {
  id: string
  code: string
  name: string
  department_type: 'academic' | 'accounts' | 'admissions' | 'hr' | 'library' | 'administration' | 'other'
  description: string | null
  head_staff_id: string | null
  contact_email: string | null
  contact_phone: string | null
  office_location: string | null
  is_contactable_by_parents: boolean
  is_contactable_by_teachers: boolean
  is_contactable_by_students: boolean
  active: boolean
}

export type StaffDepartmentAssignment = {
  id: string
  staff_id: string
  department_id: string
  role_title: string | null
  is_head: boolean
  is_coordinator: boolean
  is_primary_contact: boolean
  responsibilities: string | null
  active: boolean
}

export type StudentSubjectEnrollment = {
  id: string
  student_id: string
  subject_id: string
  class_id: string | null
  section_id: string | null
  academic_year_id: string
  semester_id: string | null
  status: 'active' | 'completed' | 'dropped'
  enrolled_on: string
}

export type GuardianVerificationLog = {
  id: string
  student_id: string
  guardian_id: string
  action: 'linked' | 'verified' | 'primary_changed' | 'scope_updated' | 'revoked' | 'restored'
  actor_user_id: string | null
  notes: string | null
  created_at: string
}

export type TransportVehicle = {
  id: string
  registration_number: string
  vehicle_name: string
  driver_name: string
  driver_phone: string | null
  capacity: number
  status: string
}

export type TransportRoute = {
  id: string
  vehicle_id: string | null
  route_name: string
  stops: string
  monthly_fee_paisa: number
}

export type TransportAssignment = {
  id: string
  route_id: string
  student_id: string
  stop_name: string
  active: boolean
}

export type HostelRecord = {
  id: string
  name: string
  hostel_type: string
  warden_name: string | null
  total_floors: number
}

export type HostelRoom = {
  id: string
  hostel_id: string
  room_number: string
  floor_number: number
  capacity: number
  monthly_fee_paisa: number
}

export type HostelAllocation = {
  id: string
  room_id: string
  student_id: string
  bed_label: string | null
  checked_in_on: string
  deposit_paisa: number
  status: string
}

export type InstitutionalAsset = {
  id: string
  asset_code: string
  name: string
  category: string
  vendor_name: string | null
  purchase_date: string | null
  purchase_cost_paisa: number
  quantity: number
  assigned_to: string | null
  status: string
}

export type AuditLogEntry = {
  id: string
  actor_user_id?: string | null
  module_name: string
  action_name: string
  resource_type?: string | null
  resource_id?: string | null
  ip_address?: string | null
  metadata?: Record<string, unknown>
  summary: string
  created_at: string
}

export type UserProfile = {
  user_id: string
  institution_id: string | null
  full_name: string | null
  email: string | null
  phone: string | null
  avatar_file_id: string | null
  account_status: 'active' | 'deactivated' | 'suspended' | 'pending'
  mfa_enabled: boolean
  last_login_at: string | null
  last_login_ip: string | null
}

export type FeeCategory = {
  id: string
  code: string
  name: string
  description: string | null
  is_active: boolean
}

export type FeeInvoicePayment = {
  id: string
  invoice_id: string
  student_id: string
  receipt_number: string
  amount_paisa: number
  method: string
  bank_account_id: string | null
  reference: string | null
  status: 'completed' | 'reversed'
  reversal_of_id: string | null
  reversal_reason: string | null
  notes: string | null
  recorded_at: string
}

export type ExpenseCategory = {
  id: string
  code: string
  name: string
  description: string | null
  is_active: boolean
}

export type InstitutionalExpense = {
  id: string
  expense_number: string
  category_id: string | null
  category_name: string
  expense_date: string
  amount_paisa: number
  payment_method: string
  bank_account_id: string | null
  vendor_name: string | null
  reference: string | null
  description: string
  supporting_file_id: string | null
  status: 'posted' | 'reversed'
  created_at: string
}

export type FeeAdjustment = {
  id: string
  student_id: string
  invoice_id: string | null
  charge_id: string | null
  adjustment_type: 'fine' | 'discount' | 'scholarship' | 'waiver' | 'adjustment'
  amount_paisa: number
  reason: string
  created_at: string
}

export type AttendanceCorrectionLog = {
  id: string
  student_id: string
  attendance_date: string
  previous_status: string | null
  new_status: string
  reason: string | null
  corrected_by: string | null
  created_at: string
}

export type LibraryCategory = {
  id: string
  name: string
  description: string | null
}

export type FileAttachment = {
  id: string
  owner_user_id: string
  storage_provider: string
  bucket: string
  storage_key: string
  original_name: string
  mime_type: string
  size_bytes: number
  entity_type: string
  entity_id: string | null
  scan_status: string
  created_at: string
}

export type EvaluationRubric = {
  id: string
  title: string
  description: string | null
  created_by: string
}

export type RubricCriterion = {
  id: string
  rubric_id: string
  criterion_name: string
  description: string | null
  max_score: number
  weight_order: number
}

export type AssignmentRecord = {
  id: string
  title: string
  assessment_type: 'assignment' | 'project' | 'practical_exam' | 'presentation' | 'internal_assessment'
  instructions: string
  class_id: string | null
  section_id: string | null
  subject_id: string | null
  group_id: string | null
  rubric_id: string | null
  reference_file_ids: string[]
  allowed_formats: string[]
  max_marks: number
  due_at: string
  allow_late: boolean
  allow_resubmission: boolean
  status: 'draft' | 'published' | 'closed'
  results_published_at: string | null
  created_by: string
  created_at: string
}

export type AssignmentSubmission = {
  id: string
  assignment_id: string
  student_id: string
  submitted_by: string
  version_number: number
  is_latest: boolean
  written_response: string | null
  file_ids: string[]
  video_file_id: string | null
  status: 'submitted' | 'late' | 'under_review' | 'evaluated' | 'returned_for_correction'
  submitted_at: string
}

export type SubmissionEvaluation = {
  id: string
  submission_id: string
  assignment_id: string
  student_id: string
  evaluator_user_id: string
  total_marks: number
  rubric_scores: { criterionId: string; criterionName: string; score: number; maxScore: number }[]
  feedback: string | null
  evaluation_status: 'under_review' | 'evaluated' | 'returned_for_correction'
  published_at: string | null
  evaluated_at: string
}

export type ScholarshipEvaluationConfig = {
  id: string
  name: string
  academic_year_id: string | null
  exam_weight_pct: number
  practical_weight_pct: number
  assignment_weight_pct: number
  attendance_weight_pct: number
  min_attendance_pct: number
  min_score_pct: number
}

export type StudyGroup = {
  id: string
  name: string
  description: string | null
  avatar_file_id: string | null
  class_id: string | null
  section_id: string | null
  subject_id: string | null
  created_by: string
  allow_student_posts: boolean
  allow_attachments: boolean
  is_closed: boolean
  created_at: string
}

export type GroupInvitation = {
  id: string
  group_id: string
  token: string
  expires_at: string | null
  revoked_at: string | null
  max_uses: number | null
  uses_count: number
  created_at: string
}

export type GroupMembership = {
  id: string
  group_id: string
  user_id: string
  student_id: string | null
  member_role: 'owner' | 'moderator' | 'student'
  status: 'pending' | 'approved' | 'rejected' | 'removed'
  approved_at: string | null
  created_at: string
}

export type ConversationRecord = {
  id: string
  conversation_type: 'group' | 'teacher_parent' | 'department' | 'direct_staff'
  group_id: string | null
  student_id: string | null
  department_id?: string | null
  channel_key?: string | null
  context_label?: string | null
  title: string | null
  created_by: string
  last_message_at: string
}

export type MessageRecord = {
  id: string
  conversation_id: string
  sender_user_id: string
  body: string
  attachment_file_ids: string[]
  is_announcement: boolean
  edited_at: string | null
  deleted_at: string | null
  created_at: string
}

export type InAppNotification = {
  id: string
  event_type: string
  title: string
  body: string
  link_module: string | null
  link_entity_id: string | null
  read_at: string | null
  created_at: string
}

export type ErpBundle = {
  sessions: AcademicSession[]
  enrollments: StudentEnrollment[]
  studentNotes: StudentNoteRecord[]
  campaigns: AdmissionCampaign[]
  staffAttendance: StaffAttendanceRecord[]
  staffLeaves: StaffLeave[]
  salaryStructures: SalaryStructure[]
  loansAdvances: EmployeeLoanAdvance[]
  payrollPeriods: PayrollPeriod[]
  payrollItems: PayrollItem[]
  salaryPayments: SalaryPayment[]
  coa: ChartAccount[]
  bankAccounts: BankCashAccount[]
  vouchers: AccountingVoucher[]
  journalLines: JournalLine[]
  bankTransactions: BankTransaction[]
  feeCategories?: FeeCategory[]
  feeStructures: FeeStructure[]
  scholarships: FeeScholarship[]
  invoices: FeeInvoice[]
  invoicePayments?: FeeInvoicePayment[]
  feeAdjustments?: FeeAdjustment[]
  expenseCategories?: ExpenseCategory[]
  expenses?: InstitutionalExpense[]
  gradingScales: GradingScale[]
  notices: NoticeItem[]
  vehicles: TransportVehicle[]
  routes: TransportRoute[]
  transportAssignments: TransportAssignment[]
  hostels: HostelRecord[]
  hostelRooms: HostelRoom[]
  hostelAllocations: HostelAllocation[]
  assets: InstitutionalAsset[]
  auditLogs: AuditLogEntry[]
  attendanceCorrections?: AttendanceCorrectionLog[]
  libraryCategories?: LibraryCategory[]
  assignments?: AssignmentRecord[]
  rubrics?: EvaluationRubric[]
  rubricCriteria?: RubricCriterion[]
  submissions?: AssignmentSubmission[]
  evaluations?: SubmissionEvaluation[]
  scholarshipConfigs?: ScholarshipEvaluationConfig[]
  studyGroups?: StudyGroup[]
  groupInvitations?: GroupInvitation[]
  groupMemberships?: GroupMembership[]
  conversations?: ConversationRecord[]
  inAppNotifications?: InAppNotification[]
  userProfiles?: UserProfile[]
  departments?: DepartmentRecord[]
  staffDepartments?: StaffDepartmentAssignment[]
  noticeReads?: NoticeReadEntry[]
  guardianVerificationLogs?: GuardianVerificationLog[]
  studentSubjectEnrollments?: StudentSubjectEnrollment[]
}
