import type { Admission } from '@/components/admissions-register'
import type { Attendance } from '@/components/attendance-fees'
import type { Examination, ExaminationMark } from '@/components/examinations-workspace'
import type { FoundationData } from '@/components/foundation-workspace'
import type { Loan, Student } from '@/components/library-workspace'
import type { StaffMember } from '@/components/staff-workspace'
import type { TimetableEvent } from '@/components/timetable-workspace'
import type { ErpBundle } from '@/lib/erp-types'
import { nepalDateKey } from '@/lib/nepal-date'
import { hasPermission } from '@/lib/rbac-shared'

export type ActionPriority = 'urgent' | 'high' | 'normal' | 'low'
export type ActionWorkflowStatus = 'overdue' | 'pending' | 'completed'

export type ActionCenterItem = {
  id: string
  title: string
  description: string
  entityLabel: string
  priority: ActionPriority
  deadline: string | null
  status: ActionWorkflowStatus
  actionLabel: string
  targetModule: string
  href?: string
}

const formatNpr = (paisa: number) =>
  `NPR ${(paisa / 100).toLocaleString('en-NP', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export function buildActionCenterItems(input: {
  role: string | null
  currentUserId: string | null
  students: Student[]
  admissions: Admission[]
  attendance: Attendance[]
  exams: Examination[]
  marks: ExaminationMark[]
  timetable: TimetableEvent[]
  staff: StaffMember[]
  loans: Loan[]
  erp: ErpBundle
  foundation?: FoundationData
}): ActionCenterItem[] {
  const { role, currentUserId, students, admissions, attendance, exams, marks, timetable, staff, loans, erp, foundation } = input
  if (!role) return []

  const today = nepalDateKey()
  const items: ActionCenterItem[] = []
  const seen = new Set<string>()

  const pushUnique = (item: ActionCenterItem) => {
    if (seen.has(item.id)) return
    seen.add(item.id)
    items.push(item)
  }

  // -------------------------------------------------------------------------
  // 1. STUDENT WORKFLOWS
  // -------------------------------------------------------------------------
  if (role === 'student') {
    const me = students.find(s => s.user_id && s.user_id === currentUserId) ?? students[0] ?? null
    const myLatestSubs = new Set(
      (erp.submissions ?? []).filter(s => (!me || s.student_id === me.id) && s.is_latest).map(s => s.assignment_id)
    )

    for (const asg of erp.assignments ?? []) {
      if (asg.status !== 'published') continue
      const dueDate = asg.due_at.slice(0, 10)
      if (myLatestSubs.has(asg.id)) {
        pushUnique({
          id: `stu-asg-done-${asg.id}`,
          title: `Submitted: ${asg.title}`,
          description: `Submission recorded (${asg.max_marks} marks max).`,
          entityLabel: asg.assessment_type.replace('_', ' '),
          priority: 'low',
          deadline: dueDate,
          status: 'completed',
          actionLabel: 'View feedback',
          targetModule: 'Assignments',
        })
      } else {
        const isOverdue = dueDate < today
        pushUnique({
          id: `stu-asg-due-${asg.id}`,
          title: isOverdue ? `Overdue Assignment: ${asg.title}` : `Submit Assignment: ${asg.title}`,
          description: `Due ${dueDate} · ${asg.max_marks} marks (${asg.assessment_type.replace('_', ' ')}).`,
          entityLabel: asg.assessment_type.replace('_', ' '),
          priority: isOverdue ? 'urgent' : 'high',
          deadline: dueDate,
          status: isOverdue ? 'overdue' : 'pending',
          actionLabel: 'Upload work',
          targetModule: 'Assignments',
        })
      }
    }

    for (const inv of erp.invoices ?? []) {
      if (me && inv.student_id !== me.id) continue
      const due = Math.max(0, inv.total_paisa - inv.paid_paisa)
      if (due > 0) {
        const isOverdue = inv.status === 'overdue' || inv.due_date < today
        pushUnique({
          id: `stu-inv-${inv.id}`,
          title: isOverdue ? `Overdue Fee Invoice ${inv.invoice_number}` : `Fee Balance Due: ${inv.invoice_number}`,
          description: `${formatNpr(due)} remaining due on ${inv.due_date}.`,
          entityLabel: formatNpr(due),
          priority: isOverdue ? 'urgent' : 'high',
          deadline: inv.due_date,
          status: isOverdue ? 'overdue' : 'pending',
          actionLabel: 'View invoice',
          targetModule: 'Fees & Payments',
        })
      } else {
        pushUnique({
          id: `stu-inv-paid-${inv.id}`,
          title: `Fee Settled: ${inv.invoice_number}`,
          description: `${formatNpr(inv.total_paisa)} paid in full.`,
          entityLabel: 'Paid',
          priority: 'low',
          deadline: inv.due_date,
          status: 'completed',
          actionLabel: 'Receipts',
          targetModule: 'Fees & Payments',
        })
      }
    }

    if (me) {
      const myAtt = attendance.filter(a => a.student_id === me.id)
      const present = myAtt.filter(a => ['present', 'late'].includes(a.status)).length
      const pct = myAtt.length > 0 ? Math.round((present / myAtt.length) * 100) : 100
      if (myAtt.length >= 3 && pct < 75) {
        pushUnique({
          id: `stu-att-warn-${me.id}`,
          title: `Attendance Standing Alert (${pct}%)`,
          description: `Recorded attendance is below the 75% minimum requirement (${present}/${myAtt.length}).`,
          entityLabel: `${pct}% Attendance`,
          priority: 'urgent',
          deadline: today,
          status: 'overdue',
          actionLabel: 'Check register',
          targetModule: 'Attendance',
        })
      }

      for (const ex of exams.filter(e => Boolean(e.published_at))) {
        const mk = marks.find(m => m.examination_id === ex.id && m.student_id === me.id)
        if (mk) {
          pushUnique({
            id: `stu-res-${ex.id}`,
            title: `Published Result: ${ex.subject}`,
            description: `${ex.title} score: ${mk.marks}/${ex.maximum_marks}.`,
            entityLabel: ex.title,
            priority: 'normal',
            deadline: ex.exam_date,
            status: 'completed',
            actionLabel: 'Download PDF',
            targetModule: 'Exams',
            href: `/api/marksheets/${me.id}`,
          })
        }
      }
    }
  }

  // -------------------------------------------------------------------------
  // 2. TEACHER WORKFLOWS
  // -------------------------------------------------------------------------
  if (role === 'teacher') {
    const evalSet = new Set((erp.evaluations ?? []).map(e => e.submission_id))
    for (const sub of (erp.submissions ?? []).filter(s => s.is_latest)) {
      const stu = students.find(s => s.id === sub.student_id)
      const asg = (erp.assignments ?? []).find(a => a.id === sub.assignment_id)
      if (!evalSet.has(sub.id)) {
        pushUnique({
          id: `tch-eval-${sub.id}`,
          title: `Evaluate: ${stu?.full_name ?? 'Student'}`,
          description: `${asg?.title ?? 'Assessment'} (Version ${sub.version_number}) submitted ${sub.submitted_at.slice(0, 10)}.`,
          entityLabel: asg?.title ?? 'Submission',
          priority: 'high',
          deadline: asg?.due_at.slice(0, 10) ?? null,
          status: 'pending',
          actionLabel: 'Grade work',
          targetModule: 'Assignments',
        })
      } else {
        pushUnique({
          id: `tch-eval-done-${sub.id}`,
          title: `Evaluated: ${stu?.full_name ?? 'Student'}`,
          description: `${asg?.title ?? 'Assessment'} graded and recorded.`,
          entityLabel: asg?.title ?? 'Submission',
          priority: 'low',
          deadline: null,
          status: 'completed',
          actionLabel: 'Review',
          targetModule: 'Assignments',
        })
      }
    }

    const todaySessions = timetable.filter(t => t.event_date === today)
    const todayAttCount = attendance.filter(a => a.attendance_date === today).length
    if (todaySessions.length > 0 && todayAttCount === 0) {
      pushUnique({
        id: `tch-att-today-${today}`,
        title: `Attendance Pending for Today (${todaySessions.length} classes)`,
        description: `Today's timetable includes ${todaySessions.map(s => s.subject).slice(0, 2).join(', ')}.`,
        entityLabel: `${todaySessions.length} sessions`,
        priority: 'high',
        deadline: today,
        status: 'pending',
        actionLabel: 'Mark attendance',
        targetModule: 'Attendance',
      })
    }

    for (const gm of (erp.groupMemberships ?? []).filter(g => g.status === 'pending')) {
      const grp = (erp.studyGroups ?? []).find(g => g.id === gm.group_id)
      pushUnique({
        id: `tch-grp-${gm.id}`,
        title: `Approve Student Group Request`,
        description: `Student awaiting approval to join "${grp?.name ?? 'Study Group'}".`,
        entityLabel: grp?.name ?? 'Study Group',
        priority: 'normal',
        deadline: null,
        status: 'pending',
        actionLabel: 'Review member',
        targetModule: 'Messages',
      })
    }

    for (const ex of exams.filter(e => !e.published_at)) {
      const exMarks = marks.filter(m => m.examination_id === ex.id)
      if (exMarks.length > 0) {
        pushUnique({
          id: `tch-exam-unpub-${ex.id}`,
          title: `Draft Exam Marks Ready: ${ex.subject}`,
          description: `${exMarks.length} student marks recorded for "${ex.title}". Review before publication.`,
          entityLabel: ex.program,
          priority: 'normal',
          deadline: ex.exam_date,
          status: 'pending',
          actionLabel: 'Open exams',
          targetModule: 'Exams',
        })
      }
    }
  }

  // -------------------------------------------------------------------------
  // 3. PARENT / GUARDIAN WORKFLOWS
  // -------------------------------------------------------------------------
  if (role === 'parent') {
    for (const inv of erp.invoices ?? []) {
      const due = Math.max(0, inv.total_paisa - inv.paid_paisa)
      const child = students.find(s => s.id === inv.student_id)
      if (due > 0) {
        const isOverdue = inv.status === 'overdue' || inv.due_date < today
        pushUnique({
          id: `par-inv-${inv.id}`,
          title: isOverdue
            ? `Overdue Fee for ${child?.full_name ?? 'Student'}`
            : `Pending Fee Invoice (${inv.invoice_number})`,
          description: `${formatNpr(due)} due by ${inv.due_date}.`,
          entityLabel: child?.full_name ?? inv.invoice_number,
          priority: isOverdue ? 'urgent' : 'high',
          deadline: inv.due_date,
          status: isOverdue ? 'overdue' : 'pending',
          actionLabel: 'View balance',
          targetModule: 'Fees & Payments',
        })
      }
    }

    for (const att of attendance.filter(a => a.status === 'absent').slice(0, 4)) {
      const child = students.find(s => s.id === att.student_id)
      pushUnique({
        id: `par-abs-${att.id}`,
        title: `Absence Alert: ${child?.full_name ?? 'Student'}`,
        description: `Marked absent on ${att.attendance_date}. Contact class teacher if unexpected.`,
        entityLabel: att.attendance_date,
        priority: 'high',
        deadline: att.attendance_date,
        status: 'pending',
        actionLabel: 'Message teacher',
        targetModule: 'Messages',
      })
    }

    for (const ex of exams.filter(e => Boolean(e.published_at)).slice(0, 3)) {
      pushUnique({
        id: `par-exam-${ex.id}`,
        title: `Published Result: ${ex.subject}`,
        description: `${ex.title} is released for verified parent review.`,
        entityLabel: ex.exam_date,
        priority: 'low',
        deadline: ex.exam_date,
        status: 'completed',
        actionLabel: 'View marksheet',
        targetModule: 'Exams',
      })
    }
  }

  // -------------------------------------------------------------------------
  // 4. ACCOUNTS OFFICER & PAYROLL WORKFLOWS
  // -------------------------------------------------------------------------
  if (hasPermission(role, 'finance.fees.manage') || hasPermission(role, 'finance.read')) {
    for (const inv of erp.invoices ?? []) {
      const due = Math.max(0, inv.total_paisa - inv.paid_paisa)
      const stu = students.find(s => s.id === inv.student_id)
      if (due > 0 && (inv.status === 'overdue' || inv.due_date < today)) {
        pushUnique({
          id: `acct-overdue-${inv.id}`,
          title: `Overdue Invoice ${inv.invoice_number}`,
          description: `${stu?.full_name ?? 'Student'} · ${formatNpr(due)} past due (${inv.due_date}).`,
          entityLabel: stu?.admission_number ?? inv.invoice_number,
          priority: 'urgent',
          deadline: inv.due_date,
          status: 'overdue',
          actionLabel: 'Collect payment',
          targetModule: 'Fees & Payments',
        })
      } else if (inv.status === 'paid') {
        pushUnique({
          id: `acct-paid-${inv.id}`,
          title: `Settled Invoice ${inv.invoice_number}`,
          description: `${stu?.full_name ?? 'Student'} · ${formatNpr(inv.total_paisa)} reconciled.`,
          entityLabel: 'Paid',
          priority: 'low',
          deadline: inv.due_date,
          status: 'completed',
          actionLabel: 'Inspect',
          targetModule: 'Fees & Payments',
        })
      }
    }

    for (const v of (erp.vouchers ?? []).filter(v => v.status === 'draft')) {
      pushUnique({
        id: `acct-vch-${v.id}`,
        title: `Post Draft Journal Voucher ${v.voucher_number}`,
        description: `${v.narration} (${formatNpr(v.total_debit_paisa)}).`,
        entityLabel: v.voucher_type,
        priority: 'high',
        deadline: v.voucher_date,
        status: 'pending',
        actionLabel: 'Post voucher',
        targetModule: 'Accounting',
      })
    }
  }

  if (hasPermission(role, 'payroll.manage')) {
    for (const pi of (erp.payrollItems ?? []).filter(p => p.status === 'approved' || p.status === 'partially_paid')) {
      const emp = staff.find(s => s.id === pi.staff_id)
      const rem = Math.max(0, pi.net_paisa - pi.paid_paisa)
      if (rem > 0) {
        pushUnique({
          id: `pay-disburse-${pi.id}`,
          title: `Disburse Salary: ${emp?.full_name ?? 'Staff'}`,
          description: `${formatNpr(rem)} approved and awaiting bank/cash disbursement.`,
          entityLabel: emp?.employee_number ?? 'Payroll',
          priority: 'normal',
          deadline: null,
          status: 'pending',
          actionLabel: 'Pay salary',
          targetModule: 'Payroll',
        })
      }
    }
  }

  // -------------------------------------------------------------------------
  // 5. ADMIN, ADMISSIONS, HR & LIBRARIAN WORKFLOWS
  // -------------------------------------------------------------------------
  if (hasPermission(role, 'admissions.review') || hasPermission(role, 'admissions.convert')) {
    for (const adm of admissions) {
      if (['submitted', 'documents_uploaded', 'under_review', 'entrance_exam', 'interview'].includes(adm.status)) {
        pushUnique({
          id: `adm-rev-${adm.id}`,
          title: `Review Application: ${adm.full_name}`,
          description: `${adm.desired_program} · Stage: ${adm.status.replace('_', ' ')} (${adm.application_number}).`,
          entityLabel: adm.application_number,
          priority: 'high',
          deadline: null,
          status: 'pending',
          actionLabel: 'Review applicant',
          targetModule: 'Admissions',
        })
      } else if (adm.status === 'approved') {
        pushUnique({
          id: `adm-conv-${adm.id}`,
          title: `Enroll Approved Applicant: ${adm.full_name}`,
          description: `Approved for ${adm.desired_program}. Convert application into official student record.`,
          entityLabel: adm.application_number,
          priority: 'normal',
          deadline: null,
          status: 'pending',
          actionLabel: 'Convert to student',
          targetModule: 'Admissions',
        })
      } else if (adm.status === 'confirmed') {
        pushUnique({
          id: `adm-done-${adm.id}`,
          title: `Enrolled Student: ${adm.full_name}`,
          description: `${adm.desired_program} admission completed.`,
          entityLabel: adm.application_number,
          priority: 'low',
          deadline: null,
          status: 'completed',
          actionLabel: 'View admissions',
          targetModule: 'Admissions',
        })
      }
    }
  }

  if (hasPermission(role, 'library.manage') || hasPermission(role, 'library.read')) {
    for (const ln of loans.filter(l => !l.returned_at && l.due_on < today)) {
      const stu = students.find(s => s.id === ln.student_id)
      pushUnique({
        id: `lib-over-${ln.id}`,
        title: `Overdue Library Return`,
        description: `${stu?.full_name ?? 'Borrower'} was due ${ln.due_on}. Follow up for return / fine calculation.`,
        entityLabel: `Due ${ln.due_on}`,
        priority: 'urgent',
        deadline: ln.due_on,
        status: 'overdue',
        actionLabel: 'Record return',
        targetModule: 'Library',
      })
    }
  }

  if (hasPermission(role, 'system.configure') && foundation) {
    const unverifiedLinks = foundation.guardianLinks.filter(l => !l.verified_at)
    if (unverifiedLinks.length > 0) {
      pushUnique({
        id: 'setup-unverified-guardians',
        title: `${unverifiedLinks.length} Pending Parent-Student Verifications`,
        description: 'Verify guardian relationships before enabling parent portal access.',
        entityLabel: 'Parent Verification',
        priority: 'high',
        deadline: null,
        status: 'pending',
        actionLabel: 'Verify links',
        targetModule: 'Institution setup',
      })
    }
    const unlinkedStudents = students.filter(s => s.active && !s.user_id)
    if (unlinkedStudents.length > 0) {
      pushUnique({
        id: 'setup-unlinked-students',
        title: `${unlinkedStudents.length} Students Missing Portal Identity`,
        description: 'Invite or link student authentication accounts so they can access assignments & results.',
        entityLabel: `${unlinkedStudents.length} profiles`,
        priority: 'normal',
        deadline: null,
        status: 'pending',
        actionLabel: 'Provision accounts',
        targetModule: 'Institution setup',
      })
    }
  }

  if (hasPermission(role, 'teachers.write')) {
    for (const lv of (erp.staffLeaves ?? []).filter(l => l.status === 'pending')) {
      const emp = staff.find(s => s.id === lv.staff_id)
      pushUnique({
        id: `hr-leave-${lv.id}`,
        title: `Staff Leave Request: ${emp?.full_name ?? 'Employee'}`,
        description: `${lv.leave_type} (${lv.starts_on} → ${lv.ends_on}).`,
        entityLabel: lv.leave_type,
        priority: 'normal',
        deadline: lv.starts_on,
        status: 'pending',
        actionLabel: 'Manage HR',
        targetModule: 'Payroll',
      })
    }
  }

  // Sort overdue first, then urgent -> high -> normal -> completed
  const weightStatus: Record<ActionWorkflowStatus, number> = { overdue: 0, pending: 1, completed: 2 }
  const weightPrio: Record<ActionPriority, number> = { urgent: 0, high: 1, normal: 2, low: 3 }

  return items.sort((a, b) => {
    const ws = weightStatus[a.status] - weightStatus[b.status]
    if (ws !== 0) return ws
    return weightPrio[a.priority] - weightPrio[b.priority]
  })
}
