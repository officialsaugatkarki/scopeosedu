'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, CheckCircle2, ClipboardList, Clock, Plus, Search, UserCheck, X } from 'lucide-react'
import { convertAdmission, registerAdmission, reviewAdmission } from '@/app/admissions-actions'
import { advanceAdmissionStage, createAdmissionCampaign, toggleCampaignStatus } from '@/app/erp-actions'
import type { AdmissionCampaign } from '@/lib/erp-types'
import { PageHeader, PastelBadge, SegmentedTabs } from '@/components/ui/workspace-primitives'
import { useAutoDismiss } from '@/components/ui/toast-system'

export type Admission = {
  id: string
  application_number: string
  full_name: string
  desired_program: string
  guardian_name: string
  guardian_phone: string
  status: string
  created_at: string
  stream_name?: string | null
  entrance_score?: number | null
  documents_verified?: boolean
  internal_remarks?: string | null
  campaign_id?: string | null
}

type Props = {
  email: string | null
  institutionId: string | null
  role: string | null
  applications: Admission[]
  campaigns?: AdmissionCampaign[]
  convertedIds: string[]
  loadError: boolean
  onSignIn: () => void
  onBack: () => void
}

const lifecycleStages = [
  'initiated',
  'submitted',
  'documents_uploaded',
  'under_review',
  'entrance_exam',
  'interview',
  'shortlisted',
  'approved',
  'waitlisted',
  'fee_pending',
  'confirmed',
  'rejected',
]

export function AdmissionsRegister({
  email,
  institutionId,
  role,
  applications,
  campaigns = [],
  convertedIds,
  loadError,
  onSignIn,
  onBack,
}: Props) {
  const router = useRouter()
  const [view, setView] = useState<'applications' | 'campaigns'>('applications')
  const [adding, setAdding] = useState(false)
  const [campaignDialog, setCampaignDialog] = useState(false)
  const [stageTarget, setStageTarget] = useState<Admission | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  useAutoDismiss(message, () => setMessage(''))
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [search, setSearch] = useState('')
  const authorized = Boolean(
    email && institutionId && ['admin', 'super_admin', 'principal', 'admission_officer', 'staff'].includes(role ?? '')
  )
  const canDecide = ['admin', 'super_admin', 'principal', 'admission_officer'].includes(role ?? '')

  const pendingCount = applications.filter(
    a => !['approved', 'confirmed', 'rejected'].includes(a.status)
  ).length
  const approvedCount = applications.filter(a => ['approved', 'confirmed'].includes(a.status)).length
  const registeredCount = applications.filter(a => convertedIds.includes(a.id)).length

  const filtered = applications.filter(item => {
    const matchesStatus =
      statusFilter === 'all' ||
      (statusFilter === 'in_review'
        ? !['approved', 'confirmed', 'rejected'].includes(item.status)
        : item.status === statusFilter)
    const q = search.trim().toLowerCase()
    const matchesQuery =
      !q ||
      [item.full_name, item.application_number, item.desired_program, item.guardian_name].some(v =>
        v.toLowerCase().includes(q)
      )
    return matchesStatus && matchesQuery
  })

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!institutionId || busy) return
    setBusy(true)
    setMessage('')
    try {
      const result = await registerAdmission(institutionId, new FormData(event.currentTarget))
      if (result.error) setMessage(result.error)
      else {
        setAdding(false)
        setMessage('Application registered successfully.')
        router.refresh()
      }
    } catch {
      setMessage('The application could not be saved. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  async function review(id: string, decision: 'approved' | 'rejected') {
    if (!institutionId || busy) return
    setBusy(true)
    setMessage('')
    try {
      const result = await reviewAdmission(institutionId, id, decision)
      setMessage(result.error || `Application ${decision}.`)
      if (!result.error) router.refresh()
    } catch {
      setMessage('The application could not be reviewed. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  async function convert(id: string) {
    if (!institutionId || busy || !window.confirm('Register this approved applicant as a student?')) return
    setBusy(true)
    setMessage('')
    try {
      const result = await convertAdmission(institutionId, id)
      setMessage(result.error || 'Student registered successfully.')
      if (!result.error) router.refresh()
    } catch {
      setMessage('The student could not be registered. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  async function submitCampaign(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!institutionId || busy) return
    setBusy(true)
    setMessage('')
    try {
      const res = await createAdmissionCampaign(institutionId, new FormData(event.currentTarget))
      if (res.error) setMessage(res.error)
      else {
        setCampaignDialog(false)
        setMessage('Admission campaign created.')
        router.refresh()
      }
    } catch {
      setMessage('Could not create campaign.')
    } finally {
      setBusy(false)
    }
  }

  async function submitStage(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!institutionId || busy) return
    setBusy(true)
    setMessage('')
    try {
      const res = await advanceAdmissionStage(institutionId, new FormData(event.currentTarget))
      if (res.error) setMessage(res.error)
      else {
        setStageTarget(null)
        setMessage('Application lifecycle stage updated.')
        router.refresh()
      }
    } catch {
      setMessage('Could not update application stage.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeader
        breadcrumbs={['Academics', 'Admissions']}
        title="Admissions & Campaigns"
        subtitle="Configure per-program admission intakes, track multi-stage applications, and enroll approved students."
        badge={<PastelBadge tone="blue">Enrollment Workflow</PastelBadge>}
        actions={
          authorized && !loadError ? (
            <>
              {canDecide && (
                <button type="button" className="outline-button" onClick={() => setCampaignDialog(true)}>
                  <Plus size={14} /> New campaign
                </button>
              )}
              <button
                type="button"
                className="primary-button"
                onClick={() => {
                  setMessage('')
                  setAdding(true)
                }}
              >
                <Plus size={15} /> Register application
              </button>
            </>
          ) : (
            <button type="button" className="outline-button" onClick={onBack}>
              Back to overview
            </button>
          )
        }
      />

      {!authorized ? (
        <section className="module-empty panel">
          <span className="module-icon">
            <ClipboardList size={22} />
          </span>
          <h2>{email ? 'Admissions access is unavailable' : 'Sign in to access admissions'}</h2>
          <p>
            {email
              ? 'An active administrator or staff membership is required. Contact your institution administrator for access.'
              : 'Admissions records are private to authorized institution staff.'}
          </p>
          {!email && (
            <button type="button" className="primary-button" onClick={onSignIn}>
              Sign in <ArrowRight size={15} />
            </button>
          )}
        </section>
      ) : (
        <>
          <div className="pipeline-ribbon" role="group" aria-label="Admissions pipeline stages">
            {[
              { id: 'all', label: 'All Applications', count: applications.length, sub: `${campaigns.filter(c => c.status === 'open').length} open intakes`, tone: 'pastel-badge-blue' },
              { id: 'under_review', label: 'Review & Exam', count: pendingCount, sub: 'Evaluation stage', tone: 'pastel-badge-cream' },
              { id: 'shortlisted', label: 'Shortlisted', count: applications.filter(a => a.status === 'shortlisted').length, sub: 'Merit review', tone: 'pastel-badge-lavender' },
              { id: 'approved', label: 'Approved', count: approvedCount, sub: 'Ready to enroll', tone: 'pastel-badge-mint' },
              { id: 'confirmed', label: 'Enrolled', count: registeredCount, sub: 'Student accounts', tone: 'pastel-badge-slate' },
            ].map(stage => {
              const isActive = statusFilter === stage.id
              return (
                <button
                  key={stage.id}
                  type="button"
                  onClick={() => { setView('applications'); setStatusFilter(stage.id) }}
                  className={`pipeline-stage-step ${isActive ? 'active' : ''}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`pastel-badge ${stage.tone}`}>{stage.label}</span>
                    <strong className="text-lg font-bold text-slate-900 tabular-nums">{stage.count}</strong>
                  </div>
                  <small className="block mt-2 text-[11.5px] text-slate-500">{stage.sub}</small>
                </button>
              )
            })}
          </div>

          {message && !adding && !campaignDialog && !stageTarget && (
            <p className="admission-message" role="status">
              {message}
            </p>
          )}

          <section className="panel">
            <div className="library-toolbar">
              <SegmentedTabs
                active={view}
                onChange={setView}
                tabs={[
                  { id: 'applications', label: 'Applications', count: applications.length },
                  { id: 'campaigns', label: 'Intake campaigns', count: campaigns.length },
                ]}
              />
              {view === 'applications' && (
                <div className="register-filters">
                  <select
                    className="register-select"
                    value={statusFilter}
                    onChange={e => setStatusFilter(e.target.value)}
                    aria-label="Filter by stage"
                  >
                    <option value="all">All stages</option>
                    <option value="in_review">In pipeline</option>
                    <option value="approved">Approved</option>
                    <option value="confirmed">Confirmed</option>
                    <option value="waitlisted">Waitlisted</option>
                    <option value="rejected">Rejected</option>
                  </select>
                  <label className="library-search">
                    <Search size={15} />
                    <span className="sr-only">Search applications</span>
                    <input
                      value={search}
                      onChange={e => setSearch(e.target.value)}
                      placeholder="Search applicant, ID or program"
                    />
                  </label>
                </div>
              )}
            </div>

            {view === 'campaigns' ? (
              campaigns.length === 0 ? (
                <div className="empty-row">No admission campaigns configured yet.</div>
              ) : (
                <div className="admission-table-wrap">
                  <table className="admission-table">
                    <thead>
                      <tr>
                        <th>CAMPAIGN</th>
                        <th>PROGRAM / CLASS</th>
                        <th>WINDOW</th>
                        <th>CAPACITY</th>
                        <th>APP FEE</th>
                        <th>STATUS</th>
                        <th>ACTION</th>
                      </tr>
                    </thead>
                    <tbody>
                      {campaigns.map(c => (
                        <tr key={c.id}>
                          <td>
                            <strong>{c.title}</strong>
                            {c.eligibility && <small>{c.eligibility}</small>}
                          </td>
                          <td>
                            {c.program_name}
                            {c.class_name && <small>{c.class_name}</small>}
                          </td>
                          <td className="mono" style={{ fontSize: 11.5 }}>
                            {c.starts_on} → {c.deadline}
                          </td>
                          <td className="tabular">{c.capacity} seats</td>
                          <td className="tabular">
                            NPR {(c.application_fee_paisa / 100).toLocaleString('en-NP')}
                          </td>
                          <td>
                            <span
                              className={`status-pill ${
                                c.status === 'open'
                                  ? 'status-approved'
                                  : c.status === 'closed'
                                    ? 'status-rejected'
                                    : 'status-pending'
                              }`}
                            >
                              {c.status.replace('_', ' ')}
                            </span>
                          </td>
                          <td>
                            {canDecide && (
                              <div className="review-actions">
                                {c.status !== 'open' && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={async () => {
                                      setBusy(true)
                                      await toggleCampaignStatus(institutionId!, c.id, 'open')
                                      setBusy(false)
                                      router.refresh()
                                    }}
                                  >
                                    Open
                                  </button>
                                )}
                                {c.status === 'open' && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={async () => {
                                      setBusy(true)
                                      await toggleCampaignStatus(institutionId!, c.id, 'closed')
                                      setBusy(false)
                                      router.refresh()
                                    }}
                                  >
                                    Close
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : loadError ? (
              <div className="empty-row" role="alert">
                Applications could not be loaded. Refresh the page to try again.
              </div>
            ) : filtered.length === 0 ? (
              <div className="empty-row">
                {applications.length
                  ? 'No applications match your current filter.'
                  : 'No applications have been registered yet.'}
              </div>
            ) : (
              <div className="admission-table-wrap">
                <table className="admission-table">
                  <thead>
                    <tr>
                      <th>APPLICATION</th>
                      <th>APPLICANT</th>
                      <th>PROGRAM</th>
                      <th>GUARDIAN</th>
                      <th>STAGE / SCORE</th>
                      <th>RECEIVED</th>
                      <th>ACTIONS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map(item => (
                      <tr key={item.id}>
                        <td className="mono" style={{ fontSize: 11.5 }}>
                          {item.application_number}
                        </td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <span className="attendance-initials" style={{ width: 32, height: 32, fontSize: 11 }}>
                              {item.full_name
                                .split(/\s+/)
                                .map(part => part[0])
                                .slice(0, 2)
                                .join('')
                                .toUpperCase()}
                            </span>
                            <div>
                              <strong>{item.full_name}</strong>
                              {item.documents_verified && <small>Docs verified</small>}
                            </div>
                          </div>
                        </td>
                        <td>
                          {item.desired_program}
                          {item.stream_name && <small>{item.stream_name}</small>}
                        </td>
                        <td>
                          {item.guardian_name}
                          <small>{item.guardian_phone}</small>
                        </td>
                        <td>
                          <span
                            className={`status-pill ${
                              ['approved', 'confirmed'].includes(item.status)
                                ? 'status-approved'
                                : item.status === 'rejected'
                                  ? 'status-rejected'
                                  : 'status-pending'
                            }`}
                          >
                            {item.status.replace('_', ' ')}
                          </span>
                          {item.entrance_score !== null && item.entrance_score !== undefined && (
                            <small className="mono">Score: {item.entrance_score}</small>
                          )}
                        </td>
                        <td className="mono" style={{ fontSize: 11.5 }}>
                          {item.created_at.slice(0, 10)}
                        </td>
                        <td>
                          <div className="review-actions">
                            {!convertedIds.includes(item.id) && (
                              <button type="button" disabled={busy} onClick={() => setStageTarget(item)}>
                                Stage
                              </button>
                            )}
                            {canDecide && item.status === 'pending' && (
                              <>
                                <button type="button" disabled={busy} onClick={() => review(item.id, 'approved')}>
                                  Approve
                                </button>
                                <button type="button" disabled={busy} onClick={() => review(item.id, 'rejected')}>
                                  Reject
                                </button>
                              </>
                            )}
                            {canDecide &&
                              ['approved', 'confirmed'].includes(item.status) &&
                              (convertedIds.includes(item.id) ? (
                                <span className="status-pill status-approved">Enrolled</span>
                              ) : (
                                <button type="button" disabled={busy} onClick={() => convert(item.id)}>
                                  Register student
                                </button>
                              ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {adding && authorized && (
        <div className="modal-backdrop" onClick={() => !busy && setAdding(false)}>
          <section
            className="admission-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="admission-title"
            onClick={e => e.stopPropagation()}
          >
            <button
              type="button"
              className="icon-button close"
              onClick={() => setAdding(false)}
              aria-label="Close application form"
              disabled={busy}
            >
              <X size={18} />
            </button>
            <p className="eyebrow">ADMISSIONS REGISTER</p>
            <h2 id="admission-title">Register an application</h2>
            <p className="login-copy">Enter the applicant details received by your institution.</p>
            <form onSubmit={submit} className="admission-form">
              <div className="admission-fields">
                <label>Student full name<input name="fullName" required maxLength={150} autoFocus /></label>
                <label>Date of birth<input name="dateOfBirth" required type="date" min="1900-01-01" max={new Date().toISOString().slice(0, 10)} /></label>
                <label>Gender <span>(optional)</span><input name="gender" maxLength={50} /></label>
                <label>Desired program<input name="desiredProgram" required maxLength={150} /></label>
                <label>Guardian name<input name="guardianName" required maxLength={150} /></label>
                <label>Guardian phone<input name="guardianPhone" type="tel" required minLength={3} maxLength={30} /></label>
                <label>Guardian email <span>(optional)</span><input name="guardianEmail" type="email" maxLength={254} /></label>
                <label>Previous institution <span>(optional)</span><input name="previousInstitution" maxLength={200} /></label>
                <label className="field-wide">Previous qualifications <span>(optional)</span><input name="previousQualifications" maxLength={500} /></label>
                <label className="field-wide">Address <span>(optional)</span><textarea name="address" maxLength={500} rows={2} /></label>
              </div>
              {message && <p className="form-error" role="alert">{message}</p>}
              <div className="dialog-actions">
                <button type="button" className="outline-button" onClick={() => setAdding(false)} disabled={busy}>Cancel</button>
                <button type="submit" className="primary-button" disabled={busy}>{busy ? 'Saving…' : 'Register application'}</button>
              </div>
            </form>
          </section>
        </div>
      )}

      {campaignDialog && authorized && (
        <div className="modal-backdrop" onClick={() => !busy && setCampaignDialog(false)}>
          <section className="admission-dialog" role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}>
            <button type="button" className="icon-button close" onClick={() => setCampaignDialog(false)} disabled={busy}>
              <X size={18} />
            </button>
            <p className="eyebrow">ADMISSION CAMPAIGN</p>
            <h2>Create intake campaign</h2>
            <form className="admission-form" onSubmit={submitCampaign}>
              <div className="admission-fields">
                <label className="field-wide">Campaign title<input name="title" required placeholder="Grade 11 Science Intake 2027" /></label>
                <label>Program<input name="programName" required placeholder="Grade 11" /></label>
                <label>Class / Grade <span>(optional)</span><input name="className" placeholder="Grade 11 Science" /></label>
                <label>Stream <span>(optional)</span><input name="streamName" placeholder="Science" /></label>
                <label>
                  Status
                  <select name="status" defaultValue="open">
                    <option value="open">Open</option>
                    <option value="not_started">Not started</option>
                    <option value="closed">Closed</option>
                  </select>
                </label>
                <label>Start date<input name="startsOn" type="date" required /></label>
                <label>Deadline<input name="deadline" type="date" required /></label>
                <label>Seat capacity<input name="capacity" type="number" min={1} defaultValue={45} required /></label>
                <label>Application fee (NPR)<input name="applicationFee" type="number" step="0.01" defaultValue="1000" /></label>
                <label className="field-wide">Eligibility<input name="eligibility" maxLength={400} /></label>
                <label className="field-wide">Required documents<input name="requiredDocuments" maxLength={400} /></label>
              </div>
              {message && <p className="form-error">{message}</p>}
              <div className="dialog-actions">
                <button type="button" className="outline-button" onClick={() => setCampaignDialog(false)} disabled={busy}>Cancel</button>
                <button type="submit" className="primary-button" disabled={busy}>{busy ? 'Saving…' : 'Create campaign'}</button>
              </div>
            </form>
          </section>
        </div>
      )}

      {stageTarget && authorized && (
        <div className="modal-backdrop" onClick={() => !busy && setStageTarget(null)}>
          <section className="admission-dialog" role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}>
            <button type="button" className="icon-button close" onClick={() => setStageTarget(null)} disabled={busy}>
              <X size={18} />
            </button>
            <p className="eyebrow">APPLICATION LIFECYCLE</p>
            <h2>Update stage · {stageTarget.full_name}</h2>
            <p className="login-copy mono">{stageTarget.application_number} · {stageTarget.desired_program}</p>
            <form className="admission-form" onSubmit={submitStage}>
              <input type="hidden" name="applicationId" value={stageTarget.id} />
              <div className="admission-fields">
                <label>
                  Next stage
                  <select name="status" defaultValue={stageTarget.status}>
                    {lifecycleStages.map(st => (
                      <option key={st} value={st}>{st.replace('_', ' ')}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Entrance score <span>(optional)</span>
                  <input name="entranceScore" type="number" step="0.1" defaultValue={stageTarget.entrance_score ?? ''} />
                </label>
                <label className="foundation-check field-wide" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <input type="checkbox" name="documentsVerified" defaultChecked={Boolean(stageTarget.documents_verified)} style={{ width: 'auto', minHeight: 'auto' }} />
                  Documents verified
                </label>
                <label className="field-wide">
                  Internal remarks
                  <textarea name="remarks" rows={3} defaultValue={stageTarget.internal_remarks ?? ''} />
                </label>
              </div>
              {message && <p className="form-error">{message}</p>}
              <div className="dialog-actions">
                <button type="button" className="outline-button" onClick={() => setStageTarget(null)} disabled={busy}>Cancel</button>
                <button type="submit" className="primary-button" disabled={busy}>{busy ? 'Updating…' : 'Save stage'}</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  )
}
