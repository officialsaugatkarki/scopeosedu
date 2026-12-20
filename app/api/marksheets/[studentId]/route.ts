import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { buildInstitutionalPdf, type PdfLine } from '@/lib/pdf/simple-pdf'
import { calculateGrade } from '@/lib/grading'
import { uuidSchema } from '@/lib/validation'

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ studentId: string }> }
) {
  const { studentId } = await context.params
  if (!uuidSchema.safeParse(studentId).success) {
    return NextResponse.json({ error: 'Invalid student ID' }, { status: 400 })
  }

  const client = await createSupabaseServerClient()
  const {
    data: { user },
  } = await client.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  // RLS on students strictly authorizes admin/staff/teacher-of-student/student-self/verified-parent
  const { data: student } = await client
    .from('students')
    .select('id, institution_id, full_name, admission_number, roll_number, program')
    .eq('id', studentId)
    .maybeSingle()

  if (!student) {
    return NextResponse.json({ error: 'Student marksheet not found or access denied' }, { status: 404 })
  }

  const { data: mem } = await client
    .from('institution_memberships')
    .select('role')
    .eq('institution_id', student.institution_id)
    .eq('user_id', user.id)
    .eq('active', true)
    .maybeSingle()

  const isPrivileged = mem && ['super_admin', 'admin', 'principal', 'academic_coordinator', 'teacher'].includes(mem.role)

  const [{ data: inst }, { data: settings }, { data: scales }, { data: marks }] = await Promise.all([
    client.from('institutions').select('name').eq('id', student.institution_id).maybeSingle(),
    client.from('institution_settings').select('legal_name, address, phone').eq('institution_id', student.institution_id).maybeSingle(),
    client.from('grading_scales').select('*').eq('institution_id', student.institution_id),
    client
      .from('examination_marks')
      .select('examination_id, marks, theory_marks, practical_marks, internal_marks, assignment_marks, attendance_marks, examinations(title, subject, exam_date, maximum_marks, published_at)')
      .eq('institution_id', student.institution_id)
      .eq('student_id', student.id),
  ])

  type MarkRow = {
    examination_id: string
    marks: number
    theory_marks: number | null
    practical_marks: number | null
    internal_marks: number | null
    assignment_marks: number | null
    attendance_marks: number | null
    examinations: {
      title: string
      subject: string
      exam_date: string
      maximum_marks: number
      published_at: string | null
    } | null
  }

  const visibleMarks = ((marks ?? []) as unknown as MarkRow[]).filter(m =>
    m.examinations && (isPrivileged || m.examinations.published_at !== null)
  )

  const lines: PdfLine[] = [
    { text: `Student Name: ${student.full_name}`, bold: true, size: 12 },
    { text: `Admission Number: ${student.admission_number}   |   Roll No: ${student.roll_number || 'N/A'}` },
    { text: `Program: ${student.program}`, yStep: 20 },
    { text: '--------------------------------------------------------------------------', yStep: 16 },
    { text: 'SUBJECT / EXAMINATION                  SCORE        PCT      GRADE    GPA', bold: true, size: 9.5, yStep: 18 },
  ]

  let totalGpa = 0
  for (const row of visibleMarks) {
    const ex = row.examinations!
    const pct = ex.maximum_marks > 0 ? (Number(row.marks) / ex.maximum_marks) * 100 : 0
    const grade = calculateGrade(pct, (scales ?? []) as never[])
    totalGpa += grade.gradePoint
    const label = `${ex.subject} (${ex.title})`.slice(0, 36).padEnd(38, ' ')
    const score = `${row.marks}/${ex.maximum_marks}`.padEnd(12, ' ')
    const pctStr = `${pct.toFixed(1)}%`.padEnd(8, ' ')
    lines.push({
      text: `${label} ${score} ${pctStr} ${grade.gradeLabel.padEnd(7, ' ')} ${grade.gradePoint.toFixed(2)}`,
      size: 9.5,
    })
  }

  if (visibleMarks.length === 0) {
    lines.push({ text: 'No published examination results available yet.', yStep: 20 })
  } else {
    const avgGpa = totalGpa / visibleMarks.length
    lines.push({ text: '--------------------------------------------------------------------------', yStep: 18 })
    lines.push({
      text: `Cumulative GPA: ${avgGpa.toFixed(2)} / 4.00 (${visibleMarks.length} published subjects)`,
      bold: true,
      size: 11,
      yStep: 20,
    })
  }

  const institutionName = settings?.legal_name || inst?.name || 'Institution'
  const pdf = buildInstitutionalPdf({
    title: `${institutionName} — Academic Marksheet`,
    subtitle: `${settings?.address || ''} ${settings?.phone ? `· ${settings.phone}` : ''}`.trim() || 'Official Academic Transcript',
    lines,
    footer: `${institutionName} · Powered by ScopeOS (https://scopeos.com.np) · Asia/Kathmandu`,
  })

  return new NextResponse(Buffer.from(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="marksheet-${student.admission_number}.pdf"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
