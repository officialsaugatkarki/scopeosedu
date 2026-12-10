import type { GradingScale } from '@/lib/erp-types'

export function calculateGrade(
  percentage: number,
  scales: GradingScale[]
): { gradeLabel: string; gradePoint: number; remarks: string } {
  const clamped = Math.max(0, Math.min(100, percentage))
  const ordered = [...scales].sort((a, b) => b.min_percentage - a.min_percentage)
  for (const s of ordered) {
    if (clamped >= s.min_percentage && clamped <= s.max_percentage) {
      return {
        gradeLabel: s.grade_label,
        gradePoint: Number(s.grade_point),
        remarks: s.remarks || 'Graded',
      }
    }
  }
  // Default Nepal/HCC scale fallback if custom scales haven't been loaded
  if (clamped >= 90) return { gradeLabel: 'A+', gradePoint: 4.0, remarks: 'Outstanding' }
  if (clamped >= 80) return { gradeLabel: 'A', gradePoint: 3.6, remarks: 'Excellent' }
  if (clamped >= 70) return { gradeLabel: 'B+', gradePoint: 3.2, remarks: 'Very Good' }
  if (clamped >= 60) return { gradeLabel: 'B', gradePoint: 2.8, remarks: 'Good' }
  if (clamped >= 50) return { gradeLabel: 'C+', gradePoint: 2.4, remarks: 'Satisfactory' }
  if (clamped >= 40) return { gradeLabel: 'C', gradePoint: 2.0, remarks: 'Acceptable' }
  if (clamped >= 35) return { gradeLabel: 'D', gradePoint: 1.6, remarks: 'Basic' }
  return { gradeLabel: 'NG', gradePoint: 0.0, remarks: 'Not Graded' }
}

export type ScholarshipCandidateScore = {
  studentId: string
  examAvgPct: number
  practicalAvgPct: number
  assignmentCompletionPct: number
  attendancePct: number
  compositeScorePct: number
  eligible: boolean
}

export function computeScholarshipScore(params: {
  studentId: string
  examAvgPct: number
  practicalAvgPct: number
  assignmentCompletionPct: number
  attendancePct: number
  weights: {
    examWeightPct: number
    practicalWeightPct: number
    assignmentWeightPct: number
    attendanceWeightPct: number
  }
  minAttendancePct: number
  minScorePct: number
}): ScholarshipCandidateScore {
  const totalWeight =
    params.weights.examWeightPct +
    params.weights.practicalWeightPct +
    params.weights.assignmentWeightPct +
    params.weights.attendanceWeightPct

  const norm = totalWeight > 0 ? totalWeight : 100
  const composite =
    (params.examAvgPct * params.weights.examWeightPct +
      params.practicalAvgPct * params.weights.practicalWeightPct +
      params.assignmentCompletionPct * params.weights.assignmentWeightPct +
      params.attendancePct * params.weights.attendanceWeightPct) /
    norm

  const rounded = Math.round(composite * 100) / 100
  const eligible =
    params.attendancePct >= params.minAttendancePct && rounded >= params.minScorePct

  return {
    studentId: params.studentId,
    examAvgPct: Math.round(params.examAvgPct * 100) / 100,
    practicalAvgPct: Math.round(params.practicalAvgPct * 100) / 100,
    assignmentCompletionPct: Math.round(params.assignmentCompletionPct * 100) / 100,
    attendancePct: Math.round(params.attendancePct * 100) / 100,
    compositeScorePct: rounded,
    eligible,
  }
}
