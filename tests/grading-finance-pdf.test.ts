import test from 'node:test'
import assert from 'node:assert/strict'
import { calculateGrade, computeScholarshipScore } from '../lib/grading.ts'
import { buildInstitutionalPdf } from '../lib/pdf/simple-pdf.ts'
import { nepalDateKey } from '../lib/nepal-date.ts'

test('Grading: calculates Nepal/HCC grades accurately', () => {
  assert.equal(calculateGrade(94, []).gradeLabel, 'A+')
  assert.equal(calculateGrade(94, []).gradePoint, 4.0)
  assert.equal(calculateGrade(82, []).gradeLabel, 'A')
  assert.equal(calculateGrade(42, []).gradeLabel, 'C')
  assert.equal(calculateGrade(25, []).gradeLabel, 'NG')

  const customScales = [
    { id: '1', scheme_id: 's1', grade_label: 'Distinction', min_percentage: 80, max_percentage: 100, grade_point: 4.0, remarks: null },
    { id: '2', scheme_id: 's1', grade_label: 'Pass', min_percentage: 40, max_percentage: 79.99, grade_point: 2.5, remarks: null },
  ]
  assert.equal(calculateGrade(85, customScales).gradeLabel, 'Distinction')
  assert.equal(calculateGrade(60, customScales).gradeLabel, 'Pass')
})

test('Scholarship support: calculates weighted composite & enforces attendance gate', () => {
  const eligible = computeScholarshipScore({
    studentId: 'stu-1',
    examAvgPct: 88,
    practicalAvgPct: 90,
    assignmentCompletionPct: 100,
    attendancePct: 92,
    weights: { examWeightPct: 45, practicalWeightPct: 25, assignmentWeightPct: 15, attendanceWeightPct: 15 },
    minAttendancePct: 75,
    minScorePct: 70,
  })
  assert.equal(eligible.eligible, true)
  assert.ok(eligible.compositeScorePct > 85)

  const lowAttendance = computeScholarshipScore({
    studentId: 'stu-2',
    examAvgPct: 95,
    practicalAvgPct: 95,
    assignmentCompletionPct: 100,
    attendancePct: 60,
    weights: { examWeightPct: 45, practicalWeightPct: 25, assignmentWeightPct: 15, attendanceWeightPct: 15 },
    minAttendancePct: 75,
    minScorePct: 70,
  })
  assert.equal(lowAttendance.eligible, false)
})

test('PDF generator: emits valid PDF 1.4 structure for receipts and marksheets', () => {
  const bytes = buildInstitutionalPdf({
    title: 'Hetauda City College — Receipt',
    subtitle: 'Hetauda, Nepal',
    lines: [
      { text: 'Receipt Number: RCP-2026-ABC123', bold: true },
      { text: 'Amount Paid: NPR 15,000.00' },
    ],
  })
  const text = Buffer.from(bytes).toString('utf8')
  assert.ok(text.startsWith('%PDF-1.4'))
  assert.ok(text.includes('RCP-2026-ABC123'))
  assert.ok(text.trimEnd().endsWith('%%EOF'))
})

test('Nepal timezone date helper produces YYYY-MM-DD', () => {
  const key = nepalDateKey(new Date('2026-12-10T10:00:00Z'))
  assert.match(key, /^\d{4}-\d{2}-\d{2}$/)
})
