'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, Download, Plus, Search, Users, X } from 'lucide-react'
import { saveStaff } from '@/app/staff-actions'

export type StaffMember = {
  id: string
  employee_number: string
  full_name: string
  employee_type: string
  department: string | null
  job_title: string | null
  email: string | null
  phone: string | null
  employment_status: string
  contract_type?: string | null
  joining_date?: string | null
  qualification?: string | null
  experience_years?: number | null
}

type Props = {
  email: string | null
  institutionId: string | null
  role: string | null
  records: StaffMember[]
  loadError: boolean
  onSignIn: () => void
  onBack: () => void
}

export function StaffWorkspace({
  email,
  institutionId,
  role,
  records,
  loadError,
  onSignIn,
  onBack,
}: Props) {
  const router = useRouter()
  const [editing, setEditing] = useState<StaffMember | 'new' | null>(null)
  const [query, setQuery] = useState('')
  const [typeFilter, setTypeFilter] = useState<'all' | 'teacher' | 'staff'>('all')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const authorized = Boolean(
    email && institutionId && ['admin', 'super_admin', 'principal', 'hr_manager'].includes(role ?? '')
  )

  const teachersCount = records.filter(r => r.employee_type === 'teacher' && r.employment_status === 'active').length
  const staffCount = records.filter(r => r.employee_type === 'staff' && r.employment_status === 'active').length
  const leaveCount = records.filter(r => r.employment_status === 'on_leave').length

  const filtered = records.filter(record => {
    const matchesType = typeFilter === 'all' || record.employee_type === typeFilter
    const q = query.trim().toLowerCase()
    const matchesQuery =
      !q ||
      [record.full_name, record.employee_number, record.department, record.job_title].some(value =>
        value?.toLowerCase().includes(q)
      )
    return matchesType && matchesQuery
  })

  const current = editing === 'new' ? null : editing

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!institutionId || busy) return
    setBusy(true)
    setMessage('')
    try {
      const result = await saveStaff(institutionId, current?.id ?? null, new FormData(event.currentTarget))
      if (result.error) setMessage(result.error)
      else {
        setEditing(null)
        setMessage(current ? 'Staff record updated.' : 'Staff member registered.')
        router.refresh()
      }
    } catch {
      setMessage('The staff record could not be saved. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="page-eyebrow">
            <span>Academics</span>
            <span>/</span>
            <span>Teachers &amp; Staff</span>
          </div>
          <div className="title-line">
            <h1>Teachers &amp; Staff</h1>
            <span className="live-badge">
              <span /> DIRECTORY
            </span>
          </div>
          <p>Maintain an accurate institutional directory of teaching faculty and administrative staff.</p>
        </div>
        {authorized && !loadError ? (
          <div className="library-actions">
            <a className="outline-button" href={`/api/exports/teachers?institutionId=${encodeURIComponent(institutionId!)}`}>
              <Download size={14} /> Export CSV
            </a>
            <button
              type="button"
              className="primary-button"
              onClick={() => {
                setMessage('')
                setEditing('new')
              }}
            >
              <Plus size={15} /> Add staff member
            </button>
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
            <Users size={22} />
          </span>
          <h2>{email ? 'Staff access is unavailable' : 'Sign in to access staff records'}</h2>
          <p>
            {email
              ? 'An active administrator membership is required to view personnel information.'
              : 'Personnel records are private to authorized institution administrators.'}
          </p>
          {!email && (
            <button type="button" className="primary-button" onClick={onSignIn}>
              Sign in <ArrowRight size={15} />
            </button>
          )}
        </section>
      ) : (
        <>
          <div className="metrics library-metrics">
            <article className="metric">
              <div className="metric-top">
                <span>Total personnel</span>
                <Users size={16} />
              </div>
              <strong className="tabular">{records.length}</strong>
              <small>Directory records</small>
            </article>
            <article className="metric">
              <div className="metric-top">
                <span>Active teachers</span>
              </div>
              <strong className="tabular">{teachersCount}</strong>
              <small>Teaching faculty</small>
            </article>
            <article className="metric">
              <div className="metric-top">
                <span>Active staff</span>
              </div>
              <strong className="tabular">{staffCount}</strong>
              <small>Administrative personnel</small>
            </article>
            <article className="metric">
              <div className="metric-top">
                <span>On leave</span>
              </div>
              <strong className="tabular">{leaveCount}</strong>
              <small>Currently away</small>
            </article>
          </div>

          <div className="setup-banner">
            <div className="setup-icon">
              <Users size={18} />
            </div>
            <div className="setup-text">
              <strong>Institution staff directory</strong>
              <p>
                Register teachers and staff, update contact details and maintain employment status. Login access and teaching assignments are managed separately in Institution setup.
              </p>
            </div>
          </div>

          {message && !editing && (
            <p className="admission-message" role="status">
              {message}
            </p>
          )}

          <section className="panel">
            <div className="library-toolbar">
              <div className="library-tabs" role="group" aria-label="Filter directory by role type">
                <button
                  type="button"
                  aria-pressed={typeFilter === 'all'}
                  onClick={() => setTypeFilter('all')}
                >
                  All ({records.length})
                </button>
                <button
                  type="button"
                  aria-pressed={typeFilter === 'teacher'}
                  onClick={() => setTypeFilter('teacher')}
                >
                  Teachers
                </button>
                <button
                  type="button"
                  aria-pressed={typeFilter === 'staff'}
                  onClick={() => setTypeFilter('staff')}
                >
                  Staff
                </button>
              </div>
              <label className="staff-search">
                <Search size={15} />
                <span className="sr-only">Search staff</span>
                <input
                  placeholder="Search name, ID or department"
                  value={query}
                  onChange={event => setQuery(event.target.value)}
                />
              </label>
            </div>

            {loadError ? (
              <div className="empty-row" role="alert">
                Staff records could not be loaded. Refresh the page to try again.
              </div>
            ) : filtered.length === 0 ? (
              <div className="empty-row">
                {query || typeFilter !== 'all'
                  ? 'No staff match your search.'
                  : 'No staff members have been registered yet.'}
              </div>
            ) : (
              <div className="admission-table-wrap">
                <table className="admission-table">
                  <thead>
                    <tr>
                      <th>EMPLOYEE</th>
                      <th>TYPE</th>
                      <th>DEPARTMENT</th>
                      <th>CONTACT</th>
                      <th>STATUS</th>
                      <th>
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map(person => (
                      <tr key={person.id}>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <span className="attendance-initials" style={{ width: 32, height: 32, fontSize: 11 }}>
                              {person.full_name
                                .split(/\s+/)
                                .map(part => part[0])
                                .slice(0, 2)
                                .join('')
                                .toUpperCase()}
                            </span>
                            <div>
                              <strong>{person.full_name}</strong>
                              <small>
                                <span className="mono">{person.employee_number}</span>
                                {person.job_title ? ` · ${person.job_title}` : ''}
                              </small>
                            </div>
                          </div>
                        </td>
                        <td>{person.employee_type === 'teacher' ? 'Teacher' : 'Staff'}</td>
                        <td>{person.department || '—'}</td>
                        <td>
                          {person.email || '—'}
                          {person.phone && <small>{person.phone}</small>}
                        </td>
                        <td>
                          <span
                            className={`status-pill ${person.employment_status === 'active' ? 'status-approved' : person.employment_status === 'on_leave' ? 'status-pending' : 'status-rejected'}`}
                          >
                            {person.employment_status === 'on_leave'
                              ? 'On leave'
                              : person.employment_status === 'active'
                                ? 'Active'
                                : 'Inactive'}
                          </span>
                        </td>
                        <td>
                          <div className="review-actions">
                            <button
                              type="button"
                              onClick={() => {
                                setMessage('')
                                setEditing(person)
                              }}
                            >
                              Edit <span className="sr-only">{person.full_name}</span>
                            </button>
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

      {editing && authorized && (
        <div className="modal-backdrop" onClick={() => !busy && setEditing(null)}>
          <section
            className="admission-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="staff-title"
            onClick={event => event.stopPropagation()}
          >
            <button
              type="button"
              className="icon-button close"
              onClick={() => setEditing(null)}
              aria-label="Close staff form"
              disabled={busy}
            >
              <X size={18} />
            </button>
            <p className="eyebrow">STAFF DIRECTORY</p>
            <h2 id="staff-title">{current ? 'Edit staff member' : 'Add staff member'}</h2>
            <p className="login-copy">Personnel records do not automatically create login accounts.</p>
            <form onSubmit={submit} className="admission-form">
              <div className="admission-fields">
                <label>
                  Full name
                  <input name="fullName" required maxLength={150} defaultValue={current?.full_name} autoFocus />
                </label>
                <label>
                  Employee number
                  <input
                    name="employeeNumber"
                    required
                    maxLength={40}
                    defaultValue={current?.employee_number}
                  />
                </label>
                <label>
                  Employee type
                  <select name="employeeType" defaultValue={current?.employee_type ?? 'staff'}>
                    <option value="teacher">Teacher</option>
                    <option value="staff">Administrative staff</option>
                    <option value="accountant">Accountant</option>
                    <option value="librarian">Librarian</option>
                    <option value="receptionist">Receptionist</option>
                    <option value="lab_assistant">Lab assistant</option>
                    <option value="management">Management</option>
                    <option value="support">Support staff</option>
                    <option value="custom">Custom</option>
                  </select>
                </label>
                <label>
                  Employment status
                  <select name="employmentStatus" defaultValue={current?.employment_status ?? 'active'}>
                    <option value="active">Active</option>
                    <option value="probation">Probation</option>
                    <option value="on_leave">On leave</option>
                    <option value="resigned">Resigned</option>
                    <option value="terminated">Terminated</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </label>
                <label>
                  Department <span>(optional)</span>
                  <input name="department" maxLength={150} defaultValue={current?.department ?? ''} />
                </label>
                <label>
                  Job title <span>(optional)</span>
                  <input name="jobTitle" maxLength={150} defaultValue={current?.job_title ?? ''} />
                </label>
                <label>
                  Email <span>(optional)</span>
                  <input name="email" type="email" maxLength={254} defaultValue={current?.email ?? ''} />
                </label>
                <label>
                  Phone <span>(optional)</span>
                  <input name="phone" type="tel" maxLength={30} defaultValue={current?.phone ?? ''} />
                </label>
              </div>
              {message && (
                <p className="form-error" role="alert">
                  {message}
                </p>
              )}
              <div className="dialog-actions">
                <button
                  type="button"
                  className="outline-button"
                  onClick={() => setEditing(null)}
                  disabled={busy}
                >
                  Cancel
                </button>
                <button type="submit" className="primary-button" disabled={busy}>
                  {busy ? 'Saving…' : 'Save record'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  )
}
