'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowRight,
  Award,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  Layers,
  Plus,
  Send,
  Video,
  X,
} from 'lucide-react'
import {
  createAssignment,
  createEvaluationRubric,
  evaluateStudentSubmission,
  saveScholarshipEvaluationConfig,
  submitAssignmentWork,
  updateAssignmentStatus,
} from '@/app/assignments-actions'
import { PrivateFileUpload, openPrivateFile } from '@/components/private-file-upload'
import { computeScholarshipScore } from '@/lib/grading'
import { hasPermission } from '@/lib/rbac-shared'
import type {
  AssignmentRecord,
  AssignmentSubmission,
  EvaluationRubric,
  RubricCriterion,
  ScholarshipEvaluationConfig,
  StudyGroup,
  SubmissionEvaluation,
} from '@/lib/erp-types'
import type { Student } from '@/components/library-workspace'
import type { Attendance } from '@/components/attendance-fees'
import type { Examination, ExaminationMark } from '@/components/examinations-workspace'

export function AssignmentsWorkspace({
  email,
  institutionId,
  role,
  currentUserId,
  students,
  classes,
  subjects,
  groups,
  assignments,
  rubrics,
  rubricCriteria,
  submissions,
  evaluations,
  scholarshipConfigs,
  attendance,
  exams,
  marks,
  onSignIn,
  onBack,
}: {
  email: string | null
  institutionId: string | null
  role: string | null
  currentUserId: string | null
  students: Student[]
  classes: { id: string; name: string }[]
  subjects: { id: string; code: string; name: string }[]
  groups: StudyGroup[]
  assignments: AssignmentRecord[]
  rubrics: EvaluationRubric[]
  rubricCriteria: RubricCriterion[]
  submissions: AssignmentSubmission[]
  evaluations: SubmissionEvaluation[]
  scholarshipConfigs: ScholarshipEvaluationConfig[]
  attendance: Attendance[]
  exams: Examination[]
  marks: ExaminationMark[]
  onSignIn: () => void
  onBack: () => void
}) {
  const router = useRouter()
  const canManage = hasPermission(role, 'assignments.manage')
  const canSubmit = hasPermission(role, 'assignments.submit')
  const canEvaluate = hasPermission(role, 'evaluations.grade')
  const canScholarship = hasPermission(role, 'scholarship.evaluate')
  const authorized = Boolean(email && institutionId && hasPermission(role, 'assignments.read'))

  const [tab, setTab] = useState<'assignments' | 'submissions' | 'rubrics' | 'scholarship'>('assignments')
  const [dialog, setDialog] = useState<'create' | 'rubric' | 'submit' | 'evaluate' | 'scholarship_cfg' | null>(null)
  const [activeAssignment, setActiveAssignment] = useState<AssignmentRecord | null>(null)
  const [activeSubmission, setActiveSubmission] = useState<AssignmentSubmission | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  // Submission state
  const [writtenResponse, setWrittenResponse] = useState('')
  const [uploadedFiles, setUploadedFiles] = useState<{ fileId: string; fileName: string }[]>([])
  const [videoFileId, setVideoFileId] = useState<string | null>(null)

  // Rubric builder state
  const [rubricTitle, setRubricTitle] = useState('')
  const [criteriaDraft, setCriteriaDraft] = useState([
    { name: 'Understanding', maxScore: 20 },
    { name: 'Practical execution', maxScore: 25 },
    { name: 'Creativity', maxScore: 15 },
    { name: 'Accuracy', maxScore: 20 },
    { name: 'Presentation', maxScore: 10 },
    { name: 'Completion', maxScore: 10 },
  ])

  // Evaluation state
  const [evalMarks, setEvalMarks] = useState('')
  const [evalFeedback, setEvalFeedback] = useState('')
  const [evalStatus, setEvalStatus] = useState<'under_review' | 'evaluated' | 'returned_for_correction'>('evaluated')
  const [publishNow, setPublishNow] = useState(true)
  const [rubricScoresInput, setRubricScoresInput] = useState<Record<string, number>>({})

  const myStudent = students.find(s => (s as Student & { user_id?: string | null }).user_id === currentUserId) ?? (students.length === 1 ? students[0] : undefined)

  // Scholarship candidates computed live from real DB records
  const activeConfig = scholarshipConfigs[0] ?? {
    id: 'default',
    name: 'Standard HCC Merit & Attendance Criteria',
    academic_year_id: null,
    exam_weight_pct: 45,
    practical_weight_pct: 25,
    assignment_weight_pct: 15,
    attendance_weight_pct: 15,
    min_attendance_pct: 75,
    min_score_pct: 70,
  }

  const scholarshipRows = canScholarship
    ? students
        .filter(s => s.active)
        .map(stu => {
          const stuMarks = marks.filter(m => m.student_id === stu.id)
          const examPcts = stuMarks.flatMap(m => {
            const ex = exams.find(e => e.id === m.examination_id)
            return ex && ex.maximum_marks > 0 ? [(m.marks / ex.maximum_marks) * 100] : []
          })
          const examAvgPct = examPcts.length ? examPcts.reduce((a, b) => a + b, 0) / examPcts.length : 0

          const stuEvals = evaluations.filter(ev => ev.student_id === stu.id)
          const pracPcts = stuEvals.flatMap(ev => {
            const asg = assignments.find(a => a.id === ev.assignment_id)
            return asg && asg.max_marks > 0 ? [(ev.total_marks / asg.max_marks) * 100] : []
          })
          const practicalAvgPct = pracPcts.length ? pracPcts.reduce((a, b) => a + b, 0) / pracPcts.length : 0

          const publishedAssignments = assignments.filter(a => a.status !== 'draft')
          const stuSubmittedIds = new Set(submissions.filter(sub => sub.student_id === stu.id).map(sub => sub.assignment_id))
          const assignmentCompletionPct = publishedAssignments.length
            ? (stuSubmittedIds.size / publishedAssignments.length) * 100
            : 0

          const stuAtt = attendance.filter(a => a.student_id === stu.id)
          const presentCount = stuAtt.filter(a => ['present', 'late'].includes(a.status)).length
          const attendancePct = stuAtt.length ? (presentCount / stuAtt.length) * 100 : 0

          return {
            student: stu,
            ...computeScholarshipScore({
              studentId: stu.id,
              examAvgPct,
              practicalAvgPct,
              assignmentCompletionPct,
              attendancePct,
              weights: {
                examWeightPct: activeConfig.exam_weight_pct,
                practicalWeightPct: activeConfig.practical_weight_pct,
                assignmentWeightPct: activeConfig.assignment_weight_pct,
                attendanceWeightPct: activeConfig.attendance_weight_pct,
              },
              minAttendancePct: activeConfig.min_attendance_pct,
              minScorePct: activeConfig.min_score_pct,
            }),
          }
        })
        .sort((a, b) => b.compositeScorePct - a.compositeScorePct)
    : []

  async function handleCreateAssignment(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!institutionId || busy) return
    setBusy(true)
    setMsg('')
    const res = await createAssignment(institutionId, new FormData(e.currentTarget))
    setBusy(false)
    if (res.error) setMsg(res.error)
    else {
      setDialog(null)
      setMsg('Assessment created and saved.')
      router.refresh()
    }
  }

  async function handleCreateRubric(e: React.FormEvent) {
    e.preventDefault()
    if (!institutionId || busy) return
    setBusy(true)
    setMsg('')
    const res = await createEvaluationRubric(institutionId, {
      title: rubricTitle,
      criteria: criteriaDraft,
    })
    setBusy(false)
    if (res.error) setMsg(res.error)
    else {
      setDialog(null)
      setRubricTitle('')
      setMsg('Evaluation rubric saved.')
      router.refresh()
    }
  }

  async function handleSubmitWork(e: React.FormEvent) {
    e.preventDefault()
    if (!institutionId || !activeAssignment || busy) return
    setBusy(true)
    setMsg('')
    const res = await submitAssignmentWork(institutionId, {
      assignmentId: activeAssignment.id,
      writtenResponse,
      fileIds: uploadedFiles.map(f => f.fileId),
      videoFileId,
    })
    setBusy(false)
    if (res.error) setMsg(res.error)
    else {
      setDialog(null)
      setWrittenResponse('')
      setUploadedFiles([])
      setVideoFileId(null)
      setMsg(`Submission version ${res.versionNumber ?? 1} recorded securely.`)
      router.refresh()
    }
  }

  async function handleEvaluate(e: React.FormEvent) {
    e.preventDefault()
    if (!institutionId || !activeSubmission || busy) return
    setBusy(true)
    setMsg('')
    const asg = assignments.find(a => a.id === activeSubmission.assignment_id)
    const criteria = asg?.rubric_id ? rubricCriteria.filter(c => c.rubric_id === asg.rubric_id) : []
    const rubricScores = criteria.map(c => ({
      criterionId: c.id,
      criterionName: c.criterion_name,
      score: Number(rubricScoresInput[c.id] ?? 0),
      maxScore: c.max_score,
    }))
    const computedSum = criteria.length
      ? rubricScores.reduce((s, r) => s + r.score, 0)
      : Number(evalMarks || 0)

    const res = await evaluateStudentSubmission(institutionId, {
      submissionId: activeSubmission.id,
      totalMarks: evalMarks ? Number(evalMarks) : computedSum,
      rubricScores,
      feedback: evalFeedback,
      evaluationStatus: evalStatus,
      publishNow,
    })
    setBusy(false)
    if (res.error) setMsg(res.error)
    else {
      setDialog(null)
      setMsg('Evaluation and teacher feedback saved.')
      router.refresh()
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="page-eyebrow">
            <span>Academics</span>
            <span>/</span>
            <span>Assignments &amp; Practical Evaluations</span>
          </div>
          <div className="title-line">
            <h1>Assignments &amp; Practical Evaluations</h1>
            <span className="live-badge">
              <span /> RUBRIC ENGINE
            </span>
          </div>
          <p>Manage assignments, projects, practical exams, video submissions, evaluation rubrics, and scholarship criteria.</p>
        </div>
        {authorized ? (
          <div className="library-actions">
            {canManage && (
              <>
                <button type="button" className="outline-button" onClick={() => { setMsg(''); setDialog('rubric') }}>
                  <Layers size={14} /> New rubric
                </button>
                <button type="button" className="primary-button" onClick={() => { setMsg(''); setDialog('create') }}>
                  <Plus size={15} /> Create assessment
                </button>
              </>
            )}
          </div>
        ) : (
          <button type="button" className="outline-button" onClick={onBack}>
            Back to overview
          </button>
        )}
      </div>

      {!authorized ? (
        <section className="module-empty panel">
          <span className="module-icon">
            <ClipboardCheck size={22} />
          </span>
          <h2>{email ? 'Assignments access is unavailable' : 'Sign in to access assignments'}</h2>
          <p>Authorized institutional access is required to view assessments and evaluations.</p>
          {!email && (
            <button type="button" className="primary-button" onClick={onSignIn}>
              Sign in <ArrowRight size={15} />
            </button>
          )}
        </section>
      ) : (
        <>
          <div className="metrics">
            <article className="metric">
              <div className="metric-top">
                <span>Assessments</span>
                <FileText size={16} />
              </div>
              <strong className="tabular">{assignments.length}</strong>
              <small>{assignments.filter(a => a.status === 'published').length} published</small>
            </article>
            <article className="metric">
              <div className="metric-top">
                <span>Submissions</span>
                <CheckCircle2 size={16} />
              </div>
              <strong className="tabular">{submissions.filter(s => s.is_latest).length}</strong>
              <small>{submissions.length} total versions archived</small>
            </article>
            <article className="metric">
              <div className="metric-top">
                <span>Evaluated</span>
              </div>
              <strong className="tabular">{evaluations.length}</strong>
              <small>{rubrics.length} configured rubrics</small>
            </article>
            <article className="metric">
              <div className="metric-top">
                <span>Practical / Video</span>
                <Video size={16} />
              </div>
              <strong className="tabular">
                {assignments.filter(a => ['practical_exam', 'project', 'presentation'].includes(a.assessment_type)).length}
              </strong>
              <small>Practical &amp; project tasks</small>
            </article>
          </div>

          {msg && !dialog && (
            <p className="admission-message" role="status">
              {msg}
            </p>
          )}

          <section className="panel">
            <div className="library-toolbar">
              <div className="library-tabs" role="tablist">
                <button type="button" aria-pressed={tab === 'assignments'} onClick={() => setTab('assignments')}>
                  Assessments ({assignments.length})
                </button>
                <button type="button" aria-pressed={tab === 'submissions'} onClick={() => setTab('submissions')}>
                  Submissions &amp; History ({submissions.length})
                </button>
                <button type="button" aria-pressed={tab === 'rubrics'} onClick={() => setTab('rubrics')}>
                  Evaluation Rubrics ({rubrics.length})
                </button>
                {canScholarship && (
                  <button type="button" aria-pressed={tab === 'scholarship'} onClick={() => setTab('scholarship')}>
                    <Award size={13} /> Scholarship Support
                  </button>
                )}
              </div>
            </div>

            {tab === 'assignments' && (
              assignments.length === 0 ? (
                <div className="empty-row">No assignments or practical evaluations created yet.</div>
              ) : (
                <div className="admission-table-wrap">
                  <table className="admission-table">
                    <thead>
                      <tr>
                        <th>ASSESSMENT</th>
                        <th>TYPE</th>
                        <th>DEADLINE</th>
                        <th>MAX MARKS</th>
                        <th>STATUS</th>
                        <th>ACTIONS</th>
                      </tr>
                    </thead>
                    <tbody>
                      {assignments.map(asg => {
                        const myLatest = myStudent
                          ? submissions.find(s => s.assignment_id === asg.id && s.student_id === myStudent.id && s.is_latest)
                          : undefined
                        const myEval = myLatest ? evaluations.find(ev => ev.submission_id === myLatest.id) : undefined
                        return (
                          <tr key={asg.id}>
                            <td>
                              <strong>{asg.title}</strong>
                              <small>{asg.instructions.slice(0, 90)}</small>
                              {asg.reference_file_ids.length > 0 && (
                                <button
                                  type="button"
                                  className="text-button"
                                  style={{ fontSize: 11, marginTop: 4 }}
                                  onClick={() => openPrivateFile(asg.reference_file_ids[0])}
                                >
                                  Download reference material
                                </button>
                              )}
                            </td>
                            <td style={{ textTransform: 'capitalize' }}>{asg.assessment_type.replace('_', ' ')}</td>
                            <td className="mono" style={{ fontSize: 11.5 }}>{asg.due_at.slice(0, 16).replace('T', ' ')}</td>
                            <td className="tabular">{asg.max_marks}</td>
                            <td>
                              <span className={`status-pill ${asg.status === 'published' ? 'status-approved' : asg.status === 'closed' ? 'status-rejected' : 'status-pending'}`}>
                                {asg.status}
                              </span>
                              {myLatest && (
                                <small style={{ display: 'block', marginTop: 4 }}>
                                  You: {myLatest.status} (v{myLatest.version_number})
                                  {myEval ? ` · ${myEval.total_marks}/${asg.max_marks}` : ''}
                                </small>
                              )}
                            </td>
                            <td>
                              <div className="review-actions">
                                {canSubmit && asg.status === 'published' && (!myLatest || asg.allow_resubmission || myLatest.status === 'returned_for_correction') && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActiveAssignment(asg)
                                      setMsg('')
                                      setDialog('submit')
                                    }}
                                  >
                                    <Send size={12} /> {myLatest ? 'Resubmit' : 'Submit work'}
                                  </button>
                                )}
                                {canManage && asg.status === 'draft' && (
                                  <button type="button" onClick={() => updateAssignmentStatus(institutionId!, asg.id, 'publish').then(() => router.refresh())}>
                                    Publish
                                  </button>
                                )}
                                {canManage && asg.status === 'published' && (
                                  <button type="button" onClick={() => updateAssignmentStatus(institutionId!, asg.id, 'close').then(() => router.refresh())}>
                                    Close
                                  </button>
                                )}
                                {canManage && !asg.results_published_at && (
                                  <button type="button" onClick={() => updateAssignmentStatus(institutionId!, asg.id, 'publish_results').then(() => router.refresh())}>
                                    Publish results
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )
            )}

            {tab === 'submissions' && (
              submissions.length === 0 ? (
                <div className="empty-row">No student submissions recorded yet.</div>
              ) : (
                <div className="admission-table-wrap">
                  <table className="admission-table">
                    <thead>
                      <tr>
                        <th>STUDENT</th>
                        <th>ASSESSMENT</th>
                        <th>VERSION</th>
                        <th>ARTIFACTS</th>
                        <th>STATUS / SCORE</th>
                        <th>ACTION</th>
                      </tr>
                    </thead>
                    <tbody>
                      {submissions.map(sub => {
                        const stu = students.find(s => s.id === sub.student_id)
                        const asg = assignments.find(a => a.id === sub.assignment_id)
                        const ev = evaluations.find(e => e.submission_id === sub.id)
                        return (
                          <tr key={sub.id}>
                            <td>
                              <strong>{stu?.full_name ?? 'Student'}</strong>
                              <small className="mono">{stu?.admission_number}</small>
                            </td>
                            <td>
                              <strong>{asg?.title ?? 'Assessment'}</strong>
                              <small className="mono">{sub.submitted_at.slice(0, 16).replace('T', ' ')}</small>
                            </td>
                            <td className="mono">
                              v{sub.version_number} {sub.is_latest ? '(Latest)' : '(History)'}
                            </td>
                            <td>
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                                {sub.file_ids.map((fid, idx) => (
                                  <button key={fid} type="button" className="text-button" style={{ fontSize: 11.5 }} onClick={() => openPrivateFile(fid)}>
                                    File #{idx + 1}
                                  </button>
                                ))}
                                {sub.video_file_id && (
                                  <button type="button" className="text-button" style={{ fontSize: 11.5 }} onClick={() => openPrivateFile(sub.video_file_id!)}>
                                    <Video size={12} /> Practical Video
                                  </button>
                                )}
                                {sub.written_response && <small>{sub.written_response.slice(0, 50)}…</small>}
                              </div>
                            </td>
                            <td>
                              <span className={`status-pill ${sub.status === 'evaluated' ? 'status-approved' : sub.status === 'late' || sub.status === 'returned_for_correction' ? 'status-rejected' : 'status-pending'}`}>
                                {sub.status.replace('_', ' ')}
                              </span>
                              {ev && (
                                <small style={{ display: 'block', marginTop: 4 }}>
                                  <strong>{ev.total_marks}/{asg?.max_marks ?? 100}</strong> · {ev.feedback || 'Evaluated'}
                                </small>
                              )}
                            </td>
                            <td>
                              {canEvaluate && sub.is_latest && (
                                <div className="review-actions">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActiveSubmission(sub)
                                      setEvalMarks(ev ? String(ev.total_marks) : '')
                                      setEvalFeedback(ev?.feedback ?? '')
                                      setRubricScoresInput({})
                                      setMsg('')
                                      setDialog('evaluate')
                                    }}
                                  >
                                    {ev ? 'Update evaluation' : 'Evaluate'}
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )
            )}

            {tab === 'rubrics' && (
              <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
                {rubrics.length === 0 ? (
                  <div className="empty-row">No evaluation rubrics created yet.</div>
                ) : (
                  rubrics.map(r => (
                    <div key={r.id} className="foundation-row">
                      <span>
                        <strong>{r.title}</strong>
                        <small>
                          {rubricCriteria
                            .filter(c => c.rubric_id === r.id)
                            .map(c => `${c.criterion_name} (${c.max_score})`)
                            .join(' · ')}
                        </small>
                      </span>
                      <span className="foundation-status">
                        {rubricCriteria.filter(c => c.rubric_id === r.id).reduce((s, c) => s + Number(c.max_score), 0)} pts
                      </span>
                    </div>
                  ))
                )}
              </div>
            )}

            {tab === 'scholarship' && canScholarship && (
              <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div className="library-toolbar" style={{ padding: 0 }}>
                  <div>
                    <h2 style={{ fontSize: 15 }}>Scholarship Candidate Evaluation Report</h2>
                    <p style={{ fontSize: 12, color: 'var(--muted)' }}>
                      Config: {activeConfig.name} · Weights: Exam {activeConfig.exam_weight_pct}% / Practical {activeConfig.practical_weight_pct}% / Assignments {activeConfig.assignment_weight_pct}% / Attendance {activeConfig.attendance_weight_pct}% · Human institutional review required.
                    </p>
                  </div>
                  <button type="button" className="outline-button" onClick={() => setDialog('scholarship_cfg')}>
                    Configure criteria
                  </button>
                </div>
                <div className="admission-table-wrap">
                  <table className="admission-table">
                    <thead>
                      <tr>
                        <th>STUDENT</th>
                        <th>EXAM AVG</th>
                        <th>PRACTICAL AVG</th>
                        <th>ASSIGNMENTS</th>
                        <th>ATTENDANCE</th>
                        <th>COMPOSITE</th>
                        <th>STATUS</th>
                      </tr>
                    </thead>
                    <tbody>
                      {scholarshipRows.map(row => (
                        <tr key={row.student.id}>
                          <td>
                            <strong>{row.student.full_name}</strong>
                            <small className="mono">{row.student.admission_number} · {row.student.program}</small>
                          </td>
                          <td className="tabular">{row.examAvgPct}%</td>
                          <td className="tabular">{row.practicalAvgPct}%</td>
                          <td className="tabular">{row.assignmentCompletionPct}%</td>
                          <td className="tabular">{row.attendancePct}%</td>
                          <td className="tabular"><strong>{row.compositeScorePct}%</strong></td>
                          <td>
                            <span className={`status-pill ${row.eligible ? 'status-approved' : 'status-pending'}`}>
                              {row.eligible ? 'Meets criteria' : 'Below threshold'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>
        </>
      )}

      {dialog === 'create' && canManage && (
        <div className="modal-backdrop" onClick={() => !busy && setDialog(null)}>
          <section className="admission-dialog" role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}>
            <button type="button" className="icon-button close" onClick={() => setDialog(null)} disabled={busy}><X size={18} /></button>
            <p className="eyebrow">ASSESSMENT &amp; PRACTICALS</p>
            <h2>Create assignment or practical evaluation</h2>
            <form className="admission-form" onSubmit={handleCreateAssignment}>
              <div className="admission-fields">
                <label className="field-wide">Title<input name="title" required maxLength={160} /></label>
                <label>
                  Assessment type
                  <select name="assessmentType" defaultValue="assignment">
                    <option value="assignment">Assignment</option>
                    <option value="project">Project</option>
                    <option value="practical_exam">Practical examination</option>
                    <option value="presentation">Presentation</option>
                    <option value="internal_assessment">Internal assessment</option>
                  </select>
                </label>
                <label>Maximum marks<input name="maxMarks" type="number" step="0.5" min="1" defaultValue="100" required /></label>
                <label>Deadline<input name="dueAt" type="datetime-local" required /></label>
                <label>
                  Class
                  <select name="classId" defaultValue="">
                    <option value="">All classes</option>
                    {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </label>
                <label>
                  Subject
                  <select name="subjectId" defaultValue="">
                    <option value="">General</option>
                    {subjects.map(s => <option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}
                  </select>
                </label>
                <label>
                  Study group (optional)
                  <select name="groupId" defaultValue="">
                    <option value="">Class-wide</option>
                    {groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
                  </select>
                </label>
                <label>
                  Evaluation rubric
                  <select name="rubricId" defaultValue="">
                    <option value="">Standard total marks</option>
                    {rubrics.map(r => <option key={r.id} value={r.id}>{r.title}</option>)}
                  </select>
                </label>
                <label>
                  Status
                  <select name="status" defaultValue="published">
                    <option value="published">Publish immediately</option>
                    <option value="draft">Save as draft</option>
                  </select>
                </label>
                <label className="field-wide">Instructions<textarea name="instructions" required rows={3} maxLength={3000} /></label>
                <label style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <input type="checkbox" name="allowLate" defaultChecked /> Allow late submissions
                </label>
                <label style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <input type="checkbox" name="allowResubmission" defaultChecked /> Allow resubmission
                </label>
              </div>
              {msg && <p className="form-error">{msg}</p>}
              <div className="dialog-actions">
                <button type="button" className="outline-button" onClick={() => setDialog(null)}>Cancel</button>
                <button type="submit" className="primary-button" disabled={busy}>{busy ? 'Saving…' : 'Create assessment'}</button>
              </div>
            </form>
          </section>
        </div>
      )}

      {dialog === 'rubric' && canManage && (
        <div className="modal-backdrop" onClick={() => !busy && setDialog(null)}>
          <section className="admission-dialog" role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}>
            <button type="button" className="icon-button close" onClick={() => setDialog(null)} disabled={busy}><X size={18} /></button>
            <p className="eyebrow">EVALUATION RUBRIC</p>
            <h2>Define practical &amp; project rubric</h2>
            <form className="admission-form" onSubmit={handleCreateRubric}>
              <div className="admission-fields">
                <label className="field-wide">
                  Rubric title
                  <input value={rubricTitle} onChange={e => setRubricTitle(e.target.value)} required placeholder="e.g. Practical Lab Evaluation Rubric" />
                </label>
                <div className="field-wide" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {criteriaDraft.map((c, idx) => (
                    <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1fr 90px', gap: 8 }}>
                      <input
                        value={c.name}
                        onChange={e => {
                          const next = [...criteriaDraft]
                          next[idx] = { ...next[idx], name: e.target.value }
                          setCriteriaDraft(next)
                        }}
                        placeholder="Criterion"
                        required
                      />
                      <input
                        type="number"
                        min={1}
                        value={c.maxScore}
                        onChange={e => {
                          const next = [...criteriaDraft]
                          next[idx] = { ...next[idx], maxScore: Number(e.target.value) }
                          setCriteriaDraft(next)
                        }}
                        required
                      />
                    </div>
                  ))}
                  <button
                    type="button"
                    className="outline-button"
                    onClick={() => setCriteriaDraft([...criteriaDraft, { name: '', maxScore: 10 }])}
                  >
                    + Add criterion
                  </button>
                </div>
              </div>
              {msg && <p className="form-error">{msg}</p>}
              <div className="dialog-actions">
                <button type="button" className="outline-button" onClick={() => setDialog(null)}>Cancel</button>
                <button type="submit" className="primary-button" disabled={busy}>{busy ? 'Saving…' : 'Save rubric'}</button>
              </div>
            </form>
          </section>
        </div>
      )}

      {dialog === 'submit' && activeAssignment && institutionId && (
        <div className="modal-backdrop" onClick={() => !busy && setDialog(null)}>
          <section className="admission-dialog" role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}>
            <button type="button" className="icon-button close" onClick={() => setDialog(null)} disabled={busy}><X size={18} /></button>
            <p className="eyebrow">STUDENT SUBMISSION</p>
            <h2>{activeAssignment.title}</h2>
            <p className="login-copy">Previous submission versions are preserved automatically.</p>
            <form className="admission-form" onSubmit={handleSubmitWork}>
              <div className="admission-fields">
                <label className="field-wide">
                  Written response / notes
                  <textarea rows={4} value={writtenResponse} onChange={e => setWrittenResponse(e.target.value)} placeholder="Write your response or project summary…" />
                </label>
                <div className="field-wide">
                  <PrivateFileUpload
                    institutionId={institutionId}
                    entityType="submission"
                    entityId={activeAssignment.id}
                    label="Upload document / project file / image"
                    onUploaded={file => setUploadedFiles(prev => [...prev, file])}
                  />
                </div>
                <div className="field-wide">
                  <PrivateFileUpload
                    institutionId={institutionId}
                    entityType="submission_video"
                    entityId={activeAssignment.id}
                    accept="video/mp4,video/webm,video/quicktime"
                    label="Upload practical examination video"
                    onUploaded={file => setVideoFileId(file.fileId)}
                  />
                </div>
              </div>
              {msg && <p className="form-error">{msg}</p>}
              <div className="dialog-actions">
                <button type="button" className="outline-button" onClick={() => setDialog(null)}>Cancel</button>
                <button type="submit" className="primary-button" disabled={busy}>{busy ? 'Submitting…' : 'Submit work'}</button>
              </div>
            </form>
          </section>
        </div>
      )}

      {dialog === 'evaluate' && activeSubmission && (
        <div className="modal-backdrop" onClick={() => !busy && setDialog(null)}>
          <section className="admission-dialog" role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}>
            <button type="button" className="icon-button close" onClick={() => setDialog(null)} disabled={busy}><X size={18} /></button>
            <p className="eyebrow">EVALUATE SUBMISSION</p>
            <h2>Award marks &amp; feedback</h2>
            <form className="admission-form" onSubmit={handleEvaluate}>
              <div className="admission-fields">
                {(() => {
                  const asg = assignments.find(a => a.id === activeSubmission.assignment_id)
                  const criteria = asg?.rubric_id ? rubricCriteria.filter(c => c.rubric_id === asg.rubric_id) : []
                  return criteria.length > 0 ? (
                    <div className="field-wide" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <strong style={{ fontSize: 12 }}>Rubric Criteria</strong>
                      {criteria.map(c => (
                        <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                          <span>{c.criterion_name} (max {c.max_score})</span>
                          <input
                            type="number"
                            step="0.5"
                            min={0}
                            max={c.max_score}
                            value={rubricScoresInput[c.id] ?? 0}
                            onChange={e => {
                              const next = { ...rubricScoresInput, [c.id]: Number(e.target.value) }
                              setRubricScoresInput(next)
                              const sum = criteria.reduce((acc, cr) => acc + (next[cr.id] ?? 0), 0)
                              setEvalMarks(String(sum))
                            }}
                            style={{ width: 90 }}
                          />
                        </div>
                      ))}
                    </div>
                  ) : null
                })()}
                <label>
                  Total marks
                  <input type="number" step="0.5" min={0} value={evalMarks} onChange={e => setEvalMarks(e.target.value)} required />
                </label>
                <label>
                  Status
                  <select value={evalStatus} onChange={e => setEvalStatus(e.target.value as typeof evalStatus)}>
                    <option value="evaluated">Evaluated</option>
                    <option value="under_review">Under review</option>
                    <option value="returned_for_correction">Return for correction</option>
                  </select>
                </label>
                <label className="field-wide">
                  Teacher feedback
                  <textarea rows={3} value={evalFeedback} onChange={e => setEvalFeedback(e.target.value)} />
                </label>
                <label className="field-wide" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <input type="checkbox" checked={publishNow} onChange={e => setPublishNow(e.target.checked)} />
                  Publish marks &amp; notify student/parent immediately
                </label>
              </div>
              {msg && <p className="form-error">{msg}</p>}
              <div className="dialog-actions">
                <button type="button" className="outline-button" onClick={() => setDialog(null)}>Cancel</button>
                <button type="submit" className="primary-button" disabled={busy}>{busy ? 'Saving…' : 'Save evaluation'}</button>
              </div>
            </form>
          </section>
        </div>
      )}

      {dialog === 'scholarship_cfg' && canScholarship && (
        <div className="modal-backdrop" onClick={() => !busy && setDialog(null)}>
          <section className="admission-dialog" role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}>
            <button type="button" className="icon-button close" onClick={() => setDialog(null)} disabled={busy}><X size={18} /></button>
            <p className="eyebrow">SCHOLARSHIP EVALUATION</p>
            <h2>Configure weighted criteria</h2>
            <form
              className="admission-form"
              onSubmit={async e => {
                e.preventDefault()
                setBusy(true)
                const res = await saveScholarshipEvaluationConfig(institutionId!, new FormData(e.currentTarget))
                setBusy(false)
                if (res.error) setMsg(res.error)
                else {
                  setDialog(null)
                  router.refresh()
                }
              }}
            >
              <div className="admission-fields">
                <label className="field-wide">Configuration name<input name="name" required defaultValue="HCC Merit Criteria 2026" /></label>
                <label>Exam weight (%)<input name="examWeightPct" type="number" defaultValue={45} required /></label>
                <label>Practical weight (%)<input name="practicalWeightPct" type="number" defaultValue={25} required /></label>
                <label>Assignment weight (%)<input name="assignmentWeightPct" type="number" defaultValue={15} required /></label>
                <label>Attendance weight (%)<input name="attendanceWeightPct" type="number" defaultValue={15} required /></label>
                <label>Min attendance (%)<input name="minAttendancePct" type="number" defaultValue={75} required /></label>
                <label>Min composite (%)<input name="minScorePct" type="number" defaultValue={70} required /></label>
              </div>
              <div className="dialog-actions">
                <button type="button" className="outline-button" onClick={() => setDialog(null)}>Cancel</button>
                <button type="submit" className="primary-button" disabled={busy}>Save configuration</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  )
}
