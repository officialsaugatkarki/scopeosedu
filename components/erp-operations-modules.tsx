'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowRight,
  BedDouble,
  Bell,
  Boxes,
  Bus,
  Download,
  FileBarChart,
  Plus,
  Printer,
  X,
} from 'lucide-react'
import type { Student, Book, Copy, Loan } from '@/components/library-workspace'
import type { Admission } from '@/components/admissions-register'
import type { Attendance, FeeCharge, FeePayment } from '@/components/attendance-fees'
import type { StaffMember } from '@/components/staff-workspace'
import type { Examination, ExaminationMark } from '@/components/examinations-workspace'
import type { ErpBundle } from '@/lib/erp-types'
import {
  allocateHostelStudent,
  assignTransportStudent,
  createInstitutionalAsset,
  createNotice,
  createTransportRoute,
} from '@/app/erp-actions'
import { markNoticeRead } from '@/app/account-actions'
import { hasPermission } from '@/lib/rbac-shared'

const money = (paisa: number) =>
  `NPR ${(paisa / 100).toLocaleString('en-NP', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

function exportCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`
  const csv = [headers.map(esc).join(','), ...rows.map(r => r.map(esc).join(','))].join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export function NoticesWorkspace({
  email,
  institutionId,
  role,
  notices,
  onSignIn,
  onBack,
}: {
  email: string | null
  institutionId: string | null
  role: string | null
  notices: ErpBundle['notices']
  onSignIn: () => void
  onBack: () => void
}) {
  const router = useRouter()
  const [filter, setFilter] = useState('all')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const canManage = Boolean(email && institutionId && hasPermission(role, 'notices.manage'))

  const visible = notices.filter(n => filter === 'all' || n.category === filter)

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!institutionId || busy) return
    setBusy(true)
    setMsg('')
    try {
      const res = await createNotice(institutionId, new FormData(event.currentTarget))
      if (res.error) setMsg(res.error)
      else {
        setDialogOpen(false)
        setMsg('Notice published.')
        router.refresh()
      }
    } catch {
      setMsg('Notice could not be saved.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="page-eyebrow">
            <span>Operations</span>
            <span>/</span>
            <span>Notices</span>
          </div>
          <div className="title-line">
            <h1>Notices &amp; Announcements</h1>
            <span className="live-badge">
              <span /> COMMUNICATIONS
            </span>
          </div>
          <p>Publish targeted institutional notices for students, faculty, staff, and parents.</p>
        </div>
        {canManage ? (
          <button type="button" className="primary-button" onClick={() => setDialogOpen(true)}>
            <Plus size={15} /> Publish notice
          </button>
        ) : (
          <button type="button" className="outline-button" onClick={onBack}>
            Back to overview
          </button>
        )}
      </div>

      {!email ? (
        <section className="module-empty panel">
          <span className="module-icon">
            <Bell size={22} />
          </span>
          <h2>Sign in to view institutional notices</h2>
          <p>Official notices and circulars are accessible to institutional members.</p>
          <button type="button" className="primary-button" onClick={onSignIn}>
            Sign in <ArrowRight size={15} />
          </button>
        </section>
      ) : (
        <>
          {msg && !dialogOpen && (
            <p className="admission-message" role="status">
              {msg}
            </p>
          )}
          <section className="panel">
            <div className="library-toolbar">
              <div className="library-tabs">
                {(['all', 'academic', 'exam', 'finance', 'staff', 'general'] as const).map(cat => (
                  <button
                    type="button"
                    key={cat}
                    aria-pressed={filter === cat}
                    onClick={() => setFilter(cat)}
                  >
                    {cat === 'all' ? 'All notices' : cat.charAt(0).toUpperCase() + cat.slice(1)}
                  </button>
                ))}
              </div>
            </div>

            {visible.length === 0 ? (
              <div className="empty-row">No notices published in this category yet.</div>
            ) : (
              <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
                {visible.map(notice => (
                  <article
                    key={notice.id}
                    className="editorial-item-card"
                    style={{ background: 'var(--surface-soft)', cursor: 'default' }}
                  >
                    <div className="editorial-item-top">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span
                          className={`status-pill ${
                            notice.priority === 'urgent'
                              ? 'status-rejected'
                              : notice.priority === 'important'
                                ? 'status-pending'
                                : 'status-approved'
                          }`}
                        >
                          {notice.priority}
                        </span>
                        <span className="status-pill">{notice.category}</span>
                        <span className="status-pill">Audience: {notice.target_audience}</span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>
                          {notice.publish_at.slice(0, 10)}
                        </span>
                        {institutionId && (
                          <button
                            type="button"
                            className="text-button"
                            style={{ fontSize: 11 }}
                            onClick={() => markNoticeRead(institutionId, notice.id).then(() => setMsg('Marked as read.'))}
                          >
                            Acknowledge
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="editorial-item-title">{notice.title}</div>
                    <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                      {notice.body}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {dialogOpen && canManage && (
        <div className="modal-backdrop" onClick={() => !busy && setDialogOpen(false)}>
          <section className="admission-dialog" role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}>
            <button type="button" className="icon-button close" onClick={() => setDialogOpen(false)} disabled={busy}>
              <X size={18} />
            </button>
            <p className="eyebrow">ANNOUNCEMENT</p>
            <h2>Publish institutional notice</h2>
            <form className="admission-form" onSubmit={submit}>
              <div className="admission-fields">
                <label className="field-wide">
                  Title
                  <input name="title" required maxLength={160} autoFocus />
                </label>
                <label>
                  Category
                  <select name="category" defaultValue="general">
                    <option value="general">General</option>
                    <option value="academic">Academic</option>
                    <option value="exam">Examination</option>
                    <option value="finance">Finance</option>
                    <option value="staff">Staff</option>
                    <option value="event">Event</option>
                  </select>
                </label>
                <label>
                  Priority
                  <select name="priority" defaultValue="normal">
                    <option value="normal">Normal</option>
                    <option value="important">Important</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </label>
                <label>
                  Audience
                  <select name="audience" defaultValue="all">
                    <option value="all">All members</option>
                    <option value="students">Students</option>
                    <option value="staff">Staff</option>
                    <option value="teachers">Teachers</option>
                    <option value="parents">Parents</option>
                  </select>
                </label>
                <label>
                  Status
                  <select name="status" defaultValue="published">
                    <option value="published">Publish immediately</option>
                    <option value="draft">Save as draft</option>
                  </select>
                </label>
                <label>
                  Schedule publish date <span>(optional)</span>
                  <input name="publishAt" type="datetime-local" />
                </label>
                <label>
                  Expiration date <span>(optional)</span>
                  <input name="expiresAt" type="datetime-local" />
                </label>
                <label className="field-wide">
                  Message
                  <textarea name="body" required rows={4} maxLength={2000} />
                </label>
              </div>
              {msg && <p className="form-error">{msg}</p>}
              <div className="dialog-actions">
                <button type="button" className="outline-button" onClick={() => setDialogOpen(false)} disabled={busy}>
                  Cancel
                </button>
                <button type="submit" className="primary-button" disabled={busy}>
                  {busy ? 'Publishing…' : 'Save notice'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  )
}

export function CampusOperationsWorkspace({
  initialTab,
  email,
  institutionId,
  role,
  students,
  erp,
  onSignIn,
  onBack,
}: {
  initialTab: 'transport' | 'hostel' | 'inventory'
  email: string | null
  institutionId: string | null
  role: string | null
  students: Student[]
  erp: ErpBundle
  onSignIn: () => void
  onBack: () => void
}) {
  const router = useRouter()
  const [tab, setTab] = useState<'transport' | 'hostel' | 'inventory'>(initialTab)
  const [dialog, setDialog] = useState<'route' | 'assign_route' | 'hostel_alloc' | 'asset' | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const allowed = Boolean(email && institutionId && ['admin', 'super_admin', 'principal', 'staff'].includes(role ?? ''))

  async function runAction(work: () => Promise<{ error?: string }>, ok: string) {
    if (busy) return
    setBusy(true)
    setMsg('')
    try {
      const res = await work()
      if (res.error) setMsg(res.error)
      else {
        setDialog(null)
        setMsg(ok)
        router.refresh()
      }
    } catch {
      setMsg('Request failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="page-eyebrow">
            <span>Operations</span>
            <span>/</span>
            <span>{tab === 'transport' ? 'Transport' : tab === 'hostel' ? 'Hostel' : 'Inventory & Assets'}</span>
          </div>
          <div className="title-line">
            <h1>{tab === 'transport' ? 'Transport Fleet' : tab === 'hostel' ? 'Hostel & Residence' : 'Inventory & Assets'}</h1>
            <span className="live-badge">
              <span /> CAMPUS OPS
            </span>
          </div>
          <p>Manage institutional bus routes, residential beds, and fixed asset allocations.</p>
        </div>
        {allowed ? (
          <div className="library-actions">
            {tab === 'transport' && (
              <>
                <button type="button" className="outline-button" onClick={() => setDialog('route')}>
                  <Plus size={14} /> Add route
                </button>
                <button type="button" className="primary-button" onClick={() => setDialog('assign_route')}>
                  <Plus size={14} /> Assign student
                </button>
              </>
            )}
            {tab === 'hostel' && (
              <button type="button" className="primary-button" onClick={() => setDialog('hostel_alloc')}>
                <Plus size={14} /> Allocate bed
              </button>
            )}
            {tab === 'inventory' && (
              <button type="button" className="primary-button" onClick={() => setDialog('asset')}>
                <Plus size={14} /> Register asset
              </button>
            )}
          </div>
        ) : (
          <button type="button" className="outline-button" onClick={onBack}>
            Back to overview
          </button>
        )}
      </div>

      {!allowed ? (
        <section className="module-empty panel">
          <span className="module-icon">
            <Boxes size={22} />
          </span>
          <h2>Sign in to access campus operations</h2>
          <p>Transport, hostel, and asset management require authorized institutional staff access.</p>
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
                <span>Vehicles &amp; routes</span>
                <Bus size={16} />
              </div>
              <strong className="tabular">{erp.routes.length}</strong>
              <small>{erp.vehicles.length} active vehicles · {erp.transportAssignments.length} riders</small>
            </article>
            <article className="metric">
              <div className="metric-top">
                <span>Hostel occupancy</span>
                <BedDouble size={16} />
              </div>
              <strong className="tabular">{erp.hostelAllocations.filter(a => a.status === 'active').length}</strong>
              <small>{erp.hostelRooms.length} rooms across {erp.hostels.length} residence</small>
            </article>
            <article className="metric">
              <div className="metric-top">
                <span>Asset items</span>
                <Boxes size={16} />
              </div>
              <strong className="tabular">{erp.assets.reduce((s, a) => s + a.quantity, 0)}</strong>
              <small>{erp.assets.length} registered asset groups</small>
            </article>
            <article className="metric">
              <div className="metric-top">
                <span>Asset valuation</span>
              </div>
              <strong className="tabular">
                {money(erp.assets.reduce((s, a) => s + a.purchase_cost_paisa, 0))}
              </strong>
              <small>Recorded purchase cost</small>
            </article>
          </div>

          {msg && !dialog && <p className="admission-message">{msg}</p>}

          <section className="panel">
            <div className="library-toolbar">
              <div className="library-tabs">
                <button type="button" aria-pressed={tab === 'transport'} onClick={() => setTab('transport')}>
                  Transport ({erp.routes.length})
                </button>
                <button type="button" aria-pressed={tab === 'hostel'} onClick={() => setTab('hostel')}>
                  Hostel ({erp.hostelAllocations.length})
                </button>
                <button type="button" aria-pressed={tab === 'inventory'} onClick={() => setTab('inventory')}>
                  Inventory &amp; Assets ({erp.assets.length})
                </button>
              </div>
            </div>

            {tab === 'transport' ? (
              <div className="admission-table-wrap">
                <table className="admission-table">
                  <thead>
                    <tr>
                      <th>ROUTE</th>
                      <th>VEHICLE / DRIVER</th>
                      <th>STOPS</th>
                      <th>MONTHLY FEE</th>
                      <th>RIDERS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {erp.routes.map(rt => {
                      const veh = erp.vehicles.find(v => v.id === rt.vehicle_id)
                      const riders = erp.transportAssignments.filter(a => a.route_id === rt.id && a.active)
                      return (
                        <tr key={rt.id}>
                          <td><strong>{rt.route_name}</strong></td>
                          <td>
                            {veh ? `${veh.registration_number} · ${veh.driver_name}` : 'Unassigned'}
                            {veh?.driver_phone && <small>{veh.driver_phone}</small>}
                          </td>
                          <td>{rt.stops}</td>
                          <td className="tabular">{money(rt.monthly_fee_paisa)}</td>
                          <td className="tabular">
                            {riders.map(r => students.find(s => s.id === r.student_id)?.full_name).filter(Boolean).join(', ') || '0 assigned'}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            ) : tab === 'hostel' ? (
              <div className="admission-table-wrap">
                <table className="admission-table">
                  <thead>
                    <tr>
                      <th>STUDENT</th>
                      <th>HOSTEL / ROOM</th>
                      <th>BED</th>
                      <th>CHECK-IN</th>
                      <th>DEPOSIT</th>
                      <th>STATUS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {erp.hostelAllocations.map(alloc => {
                      const st = students.find(s => s.id === alloc.student_id)
                      const rm = erp.hostelRooms.find(r => r.id === alloc.room_id)
                      const hst = erp.hostels.find(h => h.id === rm?.hostel_id)
                      return (
                        <tr key={alloc.id}>
                          <td>
                            <strong>{st?.full_name ?? 'Student'}</strong>
                            <small className="mono">{st?.admission_number}</small>
                          </td>
                          <td>
                            {hst?.name ?? 'Hostel'} · Room {rm?.room_number}
                            <small>Floor {rm?.floor_number} · {money(rm?.monthly_fee_paisa ?? 0)}/mo</small>
                          </td>
                          <td>{alloc.bed_label ?? '—'}</td>
                          <td className="mono">{alloc.checked_in_on}</td>
                          <td className="tabular">{money(alloc.deposit_paisa)}</td>
                          <td><span className="status-pill status-approved">{alloc.status}</span></td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="admission-table-wrap">
                <table className="admission-table">
                  <thead>
                    <tr>
                      <th>CODE</th>
                      <th>ASSET</th>
                      <th>CATEGORY</th>
                      <th>QUANTITY</th>
                      <th>ASSIGNED LOCATION</th>
                      <th>COST</th>
                      <th>STATUS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {erp.assets.map(ast => (
                      <tr key={ast.id}>
                        <td className="mono">{ast.asset_code}</td>
                        <td>
                          <strong>{ast.name}</strong>
                          {ast.vendor_name && <small>{ast.vendor_name}</small>}
                        </td>
                        <td style={{ textTransform: 'capitalize' }}>{ast.category.replace('_', ' ')}</td>
                        <td className="tabular">{ast.quantity}</td>
                        <td>{ast.assigned_to ?? 'Central store'}</td>
                        <td className="tabular">{money(ast.purchase_cost_paisa)}</td>
                        <td><span className="status-pill status-approved">{ast.status}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {dialog && allowed && (
        <div className="modal-backdrop" onClick={() => !busy && setDialog(null)}>
          <section className="admission-dialog" role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}>
            <button type="button" className="icon-button close" onClick={() => setDialog(null)} disabled={busy}>
              <X size={18} />
            </button>
            <p className="eyebrow">CAMPUS OPERATIONS</p>
            <h2>
              {dialog === 'route'
                ? 'Add transport route'
                : dialog === 'assign_route'
                  ? 'Assign student to route'
                  : dialog === 'hostel_alloc'
                    ? 'Allocate hostel bed'
                    : 'Register institutional asset'}
            </h2>
            <form
              className="admission-form"
              onSubmit={e => {
                e.preventDefault()
                const fd = new FormData(e.currentTarget)
                if (dialog === 'route') runAction(() => createTransportRoute(institutionId!, fd), 'Route added.')
                else if (dialog === 'assign_route') runAction(() => assignTransportStudent(institutionId!, fd), 'Student assigned to route.')
                else if (dialog === 'hostel_alloc') runAction(() => allocateHostelStudent(institutionId!, fd), 'Hostel bed allocated.')
                else runAction(() => createInstitutionalAsset(institutionId!, fd), 'Asset registered.')
              }}
            >
              <div className="admission-fields">
                {dialog === 'route' && (
                  <>
                    <label className="field-wide">Route name<input name="routeName" required /></label>
                    <label className="field-wide">Stops (comma or arrow separated)<input name="stops" required /></label>
                    <label>Monthly fee (NPR)<input name="monthlyFee" type="number" step="0.01" defaultValue="3500" /></label>
                    <label>
                      Vehicle
                      <select name="vehicleId" defaultValue={erp.vehicles[0]?.id ?? ''}>
                        {erp.vehicles.map(v => <option key={v.id} value={v.id}>{v.registration_number} · {v.driver_name}</option>)}
                      </select>
                    </label>
                  </>
                )}
                {dialog === 'assign_route' && (
                  <>
                    <label className="field-wide">
                      Route
                      <select name="routeId" required defaultValue={erp.routes[0]?.id ?? ''}>
                        {erp.routes.map(r => <option key={r.id} value={r.id}>{r.route_name}</option>)}
                      </select>
                    </label>
                    <label>
                      Student
                      <select name="studentId" required defaultValue="">
                        <option value="" disabled>Select student</option>
                        {students.filter(s => s.active).map(s => <option key={s.id} value={s.id}>{s.full_name} ({s.admission_number})</option>)}
                      </select>
                    </label>
                    <label>Boarding stop<input name="stopName" required /></label>
                  </>
                )}
                {dialog === 'hostel_alloc' && (
                  <>
                    <label>
                      Room
                      <select name="roomId" required defaultValue={erp.hostelRooms[0]?.id ?? ''}>
                        {erp.hostelRooms.map(r => <option key={r.id} value={r.id}>Room {r.room_number} (Floor {r.floor_number})</option>)}
                      </select>
                    </label>
                    <label>
                      Student
                      <select name="studentId" required defaultValue="">
                        <option value="" disabled>Select student</option>
                        {students.filter(s => s.active).map(s => <option key={s.id} value={s.id}>{s.full_name}</option>)}
                      </select>
                    </label>
                    <label>Bed label<input name="bedLabel" placeholder="Bed B" /></label>
                    <label>Security deposit (NPR)<input name="deposit" type="number" step="0.01" defaultValue="15000" /></label>
                  </>
                )}
                {dialog === 'asset' && (
                  <>
                    <label>Asset code<input name="assetCode" required placeholder="AST-IT-002" /></label>
                    <label>
                      Category
                      <select name="category" defaultValue="computer">
                        <option value="computer">Computer / IT</option>
                        <option value="furniture">Furniture</option>
                        <option value="lab_equipment">Lab equipment</option>
                        <option value="office_supply">Office supply</option>
                        <option value="other">Other</option>
                      </select>
                    </label>
                    <label className="field-wide">Asset name<input name="name" required /></label>
                    <label>Quantity<input name="quantity" type="number" min={1} defaultValue={1} required /></label>
                    <label>Purchase cost (NPR)<input name="cost" type="number" step="0.01" defaultValue="0" /></label>
                    <label className="field-wide">Assigned to room / department<input name="assignedTo" /></label>
                  </>
                )}
              </div>
              {msg && <p className="form-error">{msg}</p>}
              <div className="dialog-actions">
                <button type="button" className="outline-button" onClick={() => setDialog(null)} disabled={busy}>Cancel</button>
                <button type="submit" className="primary-button" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  )
}

export function ReportsWorkspace({
  role,
  students,
  admissions,
  attendance,
  staff,
  charges,
  payments,
  books,
  copies,
  loans,
  exams,
  marks,
  erp,
  onBack,
}: {
  role: string | null
  students: Student[]
  admissions: Admission[]
  attendance: Attendance[]
  staff: StaffMember[]
  charges: FeeCharge[]
  payments: FeePayment[]
  books: Book[]
  copies: Copy[]
  loans: Loan[]
  exams: Examination[]
  marks: ExaminationMark[]
  erp: ErpBundle
  onBack: () => void
}) {
  const [cat, setCat] = useState<'academic' | 'admissions' | 'hr' | 'financial' | 'operational'>('academic')
  const [programFilter, setProgramFilter] = useState('')

  const programs = [...new Set(students.map(s => s.program))].sort()
  const filteredStudents = students.filter(s => !programFilter || s.program === programFilter)

  const totalCollected = payments.reduce((s, p) => s + p.amount_paisa, 0)
  const totalInvoiced = erp.invoices.reduce((s, i) => s + i.total_paisa, 0)
  const totalInvoicePaid = erp.invoices.reduce((s, i) => s + i.paid_paisa, 0)
  const totalNetPayroll = erp.payrollItems.reduce((s, p) => s + p.net_paisa, 0)

  const handleExport = () => {
    if (cat === 'academic') {
      exportCsv(
        'academic-students-report.csv',
        ['Admission No', 'Full Name', 'Program', 'Stream', 'Roll No', 'Status'],
        filteredStudents.map(s => [s.admission_number, s.full_name, s.program, s.stream_name ?? '', s.roll_number ?? '', s.active ? 'Active' : 'Inactive'])
      )
    } else if (cat === 'admissions') {
      exportCsv(
        'admissions-report.csv',
        ['Application No', 'Applicant', 'Program', 'Status', 'Entrance Score', 'Date'],
        admissions.map(a => [a.application_number, a.full_name, a.desired_program, a.status, a.entrance_score ?? '', a.created_at.slice(0, 10)])
      )
    } else if (cat === 'hr') {
      exportCsv(
        'hr-payroll-report.csv',
        ['Employee No', 'Name', 'Department', 'Role', 'Net Salary (NPR)', 'Paid (NPR)', 'Status'],
        staff.map(st => {
          const pi = erp.payrollItems.find(p => p.staff_id === st.id)
          return [st.employee_number, st.full_name, st.department ?? '', st.employee_type, pi ? (pi.net_paisa / 100).toFixed(2) : '0.00', pi ? (pi.paid_paisa / 100).toFixed(2) : '0.00', pi?.status ?? st.employment_status]
        })
      )
    } else if (cat === 'financial') {
      exportCsv(
        'financial-invoices-report.csv',
        ['Invoice No', 'Student', 'Due Date', 'Total (NPR)', 'Paid (NPR)', 'Balance (NPR)', 'Status'],
        erp.invoices.map(inv => {
          const st = students.find(s => s.id === inv.student_id)
          return [inv.invoice_number, st?.full_name ?? '', inv.due_date, (inv.total_paisa / 100).toFixed(2), (inv.paid_paisa / 100).toFixed(2), ((inv.total_paisa - inv.paid_paisa) / 100).toFixed(2), inv.status]
        })
      )
    } else {
      exportCsv(
        'operational-assets-library-report.csv',
        ['Code', 'Asset / Book', 'Category', 'Qty / Copies', 'Assigned / Status'],
        [
          ...erp.assets.map(a => [a.asset_code, a.name, a.category, a.quantity, a.assigned_to ?? a.status]),
          ...books.map(b => [b.isbn ?? 'BOOK', b.title, 'Library', copies.filter(c => c.book_id === b.id).length, b.author]),
        ]
      )
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="page-eyebrow">
            <span>Operations</span>
            <span>/</span>
            <span>Reports &amp; Analytics</span>
          </div>
          <div className="title-line">
            <h1>Institutional Reports</h1>
            <span className="live-badge">
              <span /> LIVE ANALYTICS
            </span>
          </div>
          <p>Live analytical reports compiled directly from authorized institutional registers with Excel CSV &amp; PDF print export.</p>
        </div>
        <div className="library-actions">
          <button type="button" className="outline-button" onClick={handleExport}>
            <Download size={14} /> Export Excel/CSV
          </button>
          <button type="button" className="outline-button" onClick={() => window.print()}>
            <Printer size={14} /> Print / PDF
          </button>
          <button type="button" className="outline-button" onClick={onBack}>
            Overview
          </button>
        </div>
      </div>

      <section className="panel">
        <div className="library-toolbar">
          <div className="library-tabs" role="tablist">
            <button type="button" aria-pressed={cat === 'academic'} onClick={() => setCat('academic')}>Academic</button>
            <button type="button" aria-pressed={cat === 'admissions'} onClick={() => setCat('admissions')}>Admissions</button>
            <button type="button" aria-pressed={cat === 'hr'} onClick={() => setCat('hr')}>HR &amp; Payroll</button>
            <button type="button" aria-pressed={cat === 'financial'} onClick={() => setCat('financial')}>Financial</button>
            <button type="button" aria-pressed={cat === 'operational'} onClick={() => setCat('operational')}>Operational</button>
          </div>
          {cat === 'academic' && (
            <select className="register-select" value={programFilter} onChange={e => setProgramFilter(e.target.value)}>
              <option value="">All programs</option>
              {programs.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
          )}
        </div>

        {cat === 'academic' && (
          <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="metrics">
              <article className="metric"><div className="metric-top"><span>Enrolled students</span></div><strong>{filteredStudents.length}</strong><small>{programs.length} active programs</small></article>
              <article className="metric"><div className="metric-top"><span>Attendance logs</span></div><strong>{attendance.length}</strong><small>Recorded student entries</small></article>
              <article className="metric"><div className="metric-top"><span>Examinations</span></div><strong>{exams.length}</strong><small>{marks.length} marks recorded</small></article>
              <article className="metric"><div className="metric-top"><span>Enrollments</span></div><strong>{erp.enrollments.length}</strong><small>Historical cohort records</small></article>
            </div>
            <div className="admission-table-wrap">
              <table className="admission-table">
                <thead><tr><th>PROGRAM</th><th>STUDENTS</th><th>ATTENDANCE RECORDS</th><th>EXAMS</th></tr></thead>
                <tbody>
                  {programs.map(prog => (
                    <tr key={prog}>
                      <td><strong>{prog}</strong></td>
                      <td className="tabular">{students.filter(s => s.program === prog).length}</td>
                      <td className="tabular">{attendance.filter(a => students.some(s => s.id === a.student_id && s.program === prog)).length}</td>
                      <td className="tabular">{exams.filter(e => e.program === prog).length}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {cat === 'admissions' && (
          <div style={{ padding: 20 }}>
            <div className="metrics" style={{ marginBottom: 16 }}>
              <article className="metric"><div className="metric-top"><span>Applications</span></div><strong>{admissions.length}</strong><small>{erp.campaigns.length} campaigns</small></article>
              <article className="metric"><div className="metric-top"><span>Approved / Confirmed</span></div><strong>{admissions.filter(a => ['approved', 'confirmed'].includes(a.status)).length}</strong><small>Conversion ready</small></article>
              <article className="metric"><div className="metric-top"><span>In pipeline</span></div><strong>{admissions.filter(a => !['approved', 'confirmed', 'rejected'].includes(a.status)).length}</strong><small>Pending / review / test</small></article>
              <article className="metric"><div className="metric-top"><span>Rejected</span></div><strong>{admissions.filter(a => a.status === 'rejected').length}</strong><small>Declined</small></article>
            </div>
          </div>
        )}

        {cat === 'hr' && (
          <div style={{ padding: 20 }}>
            {['admin', 'super_admin', 'principal', 'hr_manager', 'accountant'].includes(role ?? '') ? (
              <div className="metrics">
                <article className="metric"><div className="metric-top"><span>Total staff</span></div><strong>{staff.length}</strong><small>{staff.filter(s => s.employee_type === 'teacher').length} teachers</small></article>
                <article className="metric"><div className="metric-top"><span>Net payroll</span></div><strong>{money(totalNetPayroll)}</strong><small>{erp.payrollItems.length} items</small></article>
                <article className="metric"><div className="metric-top"><span>Staff attendance</span></div><strong>{erp.staffAttendance.length}</strong><small>Check-in records</small></article>
                <article className="metric"><div className="metric-top"><span>Leave requests</span></div><strong>{erp.staffLeaves.length}</strong><small>Recorded requests</small></article>
              </div>
            ) : (
              <div className="empty-row">HR and payroll reports require administrator, HR, or accountant access.</div>
            )}
          </div>
        )}

        {cat === 'financial' && (
          <div style={{ padding: 20 }}>
            {hasPermission(role, 'finance.reports') ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div className="metrics">
                  <article className="metric"><div className="metric-top"><span>Invoiced total</span></div><strong>{money(totalInvoiced)}</strong><small>{erp.invoices.length} invoices</small></article>
                  <article className="metric"><div className="metric-top"><span>Invoice collected</span></div><strong>{money(totalInvoicePaid)}</strong><small>{(erp.invoicePayments ?? []).length} receipts posted</small></article>
                  <article className="metric"><div className="metric-top"><span>Defaulter / due</span></div><strong>{money(Math.max(0, totalInvoiced - totalInvoicePaid))}</strong><small>{erp.invoices.filter(i => i.status === 'overdue').length} overdue invoices</small></article>
                  <article className="metric"><div className="metric-top"><span>Posted expenses</span></div><strong>{money((erp.expenses ?? []).filter(e => e.status === 'posted').reduce((s, e) => s + e.amount_paisa, 0))}</strong><small>{(erp.expenses ?? []).length} expense vouchers · Legacy receipts: {money(totalCollected)}</small></article>
                </div>
              </div>
            ) : (
              <div className="empty-row">Financial reports require administrator or accountant access.</div>
            )}
          </div>
        )}

        {cat === 'operational' && (
          <div style={{ padding: 20 }}>
            <div className="metrics">
              <article className="metric"><div className="metric-top"><span>Library titles</span></div><strong>{books.length}</strong><small>{copies.length} copies · {loans.filter(l => !l.returned_at).length} on loan</small></article>
              <article className="metric"><div className="metric-top"><span>Transport routes</span></div><strong>{erp.routes.length}</strong><small>{erp.transportAssignments.length} assigned students</small></article>
              <article className="metric"><div className="metric-top"><span>Hostel beds</span></div><strong>{erp.hostelAllocations.length}</strong><small>{erp.hostelRooms.length} rooms</small></article>
              <article className="metric"><div className="metric-top"><span>Institutional assets</span></div><strong>{erp.assets.reduce((s, a) => s + a.quantity, 0)}</strong><small>{erp.notices.length} notices</small></article>
            </div>
          </div>
        )}
      </section>
    </>
  )
}
