import { NextRequest, NextResponse } from 'next/server'
import { getAuthorizedContext } from '@/lib/auth-context'
import { hasPermission } from '@/lib/rbac-shared'
import { nepalDateKey } from '@/lib/nepal-date'

function buildCsv(headers: string[], rows: (string | number | null | undefined)[][]): string {
  const esc = (v: string | number | null | undefined) => {
    const str = String(v ?? '')
    // Guard against CSV spreadsheet formula injection
    const safe = /^[=+\-@]/.test(str) ? `'${str}` : str
    return `"${safe.replace(/"/g, '""')}"`
  }
  return [headers.map(esc).join(','), ...rows.map(r => r.map(esc).join(','))].join('\n')
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ report: string }> }
) {
  const { report } = await context.params
  const institutionId = request.nextUrl.searchParams.get('institutionId') || ''
  const ctx = await getAuthorizedContext(institutionId)
  if (!ctx) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let csv = ''
  const dateTag = nepalDateKey()

  if (report === 'students') {
    if (!hasPermission(ctx.role, 'students.read')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }
    const { data } = await ctx.client
      .from('students')
      .select('admission_number, full_name, program, roll_number, stream_name, email, phone, status, active')
      .eq('institution_id', institutionId)
      .is('archived_at', null)
      .order('full_name')
      .limit(2000)

    csv = buildCsv(
      ['Admission No', 'Full Name', 'Program', 'Roll No', 'Stream', 'Email', 'Phone', 'Status'],
      (data ?? []).map(s => [s.admission_number, s.full_name, s.program, s.roll_number, s.stream_name, s.email, s.phone, s.status || (s.active ? 'active' : 'inactive')])
    )
  } else if (report === 'teachers') {
    if (!hasPermission(ctx.role, 'teachers.read')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }
    const { data } = await ctx.client
      .from('institution_staff')
      .select('employee_number, full_name, employee_type, department, job_title, email, phone, employment_status')
      .eq('institution_id', institutionId)
      .order('full_name')
      .limit(1000)

    csv = buildCsv(
      ['Employee No', 'Full Name', 'Type', 'Department', 'Job Title', 'Email', 'Phone', 'Status'],
      (data ?? []).map(t => [t.employee_number, t.full_name, t.employee_type, t.department, t.job_title, t.email, t.phone, t.employment_status])
    )
  } else if (report === 'financial-collections') {
    if (!hasPermission(ctx.role, 'finance.reports')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }
    const { data } = await ctx.client
      .from('fee_invoice_payments')
      .select('receipt_number, amount_paisa, method, reference, status, recorded_at, students(full_name, admission_number)')
      .eq('institution_id', institutionId)
      .order('recorded_at', { ascending: false })
      .limit(5000)

    csv = buildCsv(
      ['Receipt No', 'Student', 'Admission No', 'Amount (NPR)', 'Method', 'Reference', 'Status', 'Recorded At'],
      (data ?? []).map((p: Record<string, unknown>) => {
        const stu = p.students as { full_name?: string; admission_number?: string } | null
        return [
          String(p.receipt_number),
          stu?.full_name ?? '',
          stu?.admission_number ?? '',
          (Number(p.amount_paisa) / 100).toFixed(2),
          String(p.method),
          String(p.reference ?? ''),
          String(p.status),
          String(p.recorded_at),
        ]
      })
    )
  } else if (report === 'expenses') {
    if (!hasPermission(ctx.role, 'finance.reports')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }
    const { data } = await ctx.client
      .from('expenses')
      .select('expense_number, category_name, expense_date, amount_paisa, payment_method, vendor_name, description, status')
      .eq('institution_id', institutionId)
      .order('expense_date', { ascending: false })
      .limit(5000)

    csv = buildCsv(
      ['Expense No', 'Category', 'Date', 'Amount (NPR)', 'Method', 'Vendor', 'Description', 'Status'],
      (data ?? []).map(e => [
        e.expense_number,
        e.category_name,
        e.expense_date,
        (Number(e.amount_paisa) / 100).toFixed(2),
        e.payment_method,
        e.vendor_name,
        e.description,
        e.status,
      ])
    )
  } else if (report === 'library-overdue') {
    if (!hasPermission(ctx.role, 'library.read')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }
    const { data } = await ctx.client
      .from('library_issues')
      .select('issued_on, due_on, borrower_type, fine_paisa, library_book_copies(copy_number, library_books(title)), students(full_name, admission_number)')
      .eq('institution_id', institutionId)
      .is('returned_at', null)
      .lt('due_on', dateTag)
      .limit(2000)

    csv = buildCsv(
      ['Book Title', 'Copy No', 'Borrower Type', 'Student Name', 'Admission No', 'Issued On', 'Due On'],
      (data ?? []).map((l: Record<string, unknown>) => {
        const cp = l.library_book_copies as { copy_number?: string; library_books?: { title?: string } | null } | null
        const st = l.students as { full_name?: string; admission_number?: string } | null
        return [
          cp?.library_books?.title ?? '',
          cp?.copy_number ?? '',
          String(l.borrower_type ?? 'student'),
          st?.full_name ?? '',
          st?.admission_number ?? '',
          String(l.issued_on),
          String(l.due_on),
        ]
      })
    )
  } else {
    return NextResponse.json({ error: 'Unknown export report type' }, { status: 404 })
  }

  return new NextResponse(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="scopeos-${report}-${dateTag}.csv"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
