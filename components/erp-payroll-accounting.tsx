'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowRight,
  Banknote,
  BookOpenCheck,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Landmark,
  Plus,
  Printer,
  RotateCcw,
  ShieldCheck,
  WalletCards,
  X,
} from 'lucide-react'
import type { StaffMember } from '@/components/staff-workspace'
import type {
  AccountingVoucher,
  BankCashAccount,
  BankTransaction,
  ChartAccount,
  EmployeeLoanAdvance,
  JournalLine,
  PayrollItem,
  PayrollPeriod,
  SalaryPayment,
  SalaryStructure,
  StaffAttendanceRecord,
} from '@/lib/erp-types'
import {
  createAndPostVoucher,
  createChartAccount,
  generatePayrollRun,
  paySalaryItem,
  reverseVoucher,
  saveSalaryStructure,
  saveStaffAttendance,
  updatePayrollItemStatus,
} from '@/app/erp-actions'
import { nepalDateKey } from '@/lib/nepal-date'

const money = (paisa: number) =>
  `NPR ${(paisa / 100).toLocaleString('en-NP', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const escape = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`
  const csv = [headers.map(escape).join(','), ...rows.map(r => r.map(escape).join(','))].join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export function PayrollWorkspace({
  email,
  institutionId,
  role,
  staff,
  salaryStructures,
  loansAdvances,
  periods,
  items,
  payments,
  staffAttendance,
  bankAccounts,
  onSignIn,
  onBack,
}: {
  email: string | null
  institutionId: string | null
  role: string | null
  staff: StaffMember[]
  salaryStructures: SalaryStructure[]
  loansAdvances: EmployeeLoanAdvance[]
  periods: PayrollPeriod[]
  items: PayrollItem[]
  payments: SalaryPayment[]
  staffAttendance: StaffAttendanceRecord[]
  bankAccounts: BankCashAccount[]
  onSignIn: () => void
  onBack: () => void
}) {
  const router = useRouter()
  const allowed = Boolean(email && institutionId && ['admin', 'super_admin', 'principal', 'hr_manager', 'accountant'].includes(role ?? ''))
  const [tab, setTab] = useState<'payroll' | 'structures' | 'attendance' | 'loans' | 'payments'>('payroll')
  const [selectedPeriodId, setSelectedPeriodId] = useState(periods[0]?.id ?? '')
  const [dialog, setDialog] = useState<'run' | 'structure' | 'pay' | 'attendance' | null>(null)
  const [activeItem, setActiveItem] = useState<PayrollItem | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  const currentPeriod = periods.find(p => p.id === selectedPeriodId) ?? periods[0]
  const periodItems = currentPeriod ? items.filter(i => i.period_id === currentPeriod.id) : items

  const totalNet = periodItems.reduce((s, i) => s + i.net_paisa, 0)
  const totalPaid = periodItems.reduce((s, i) => s + i.paid_paisa, 0)
  const pendingApproval = periodItems.filter(i => ['draft', 'pending_approval'].includes(i.status)).length

  async function handleAction(work: () => Promise<{ error?: string }>, successMsg: string) {
    if (busy) return
    setBusy(true)
    setMsg('')
    try {
      const res = await work()
      if (res.error) setMsg(res.error)
      else {
        setDialog(null)
        setMsg(successMsg)
        router.refresh()
      }
    } catch {
      setMsg('Operation failed. Please try again.')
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
            <span>HR &amp; Payroll</span>
          </div>
          <div className="title-line">
            <h1>Salary &amp; Payroll</h1>
            <span className="live-badge">
              <span /> PAYROLL ENGINE
            </span>
          </div>
          <p>Manage configurable salary structures, monthly payroll runs, approvals, and accounting-linked disbursements.</p>
        </div>
        {allowed ? (
          <div className="library-actions">
            <button
              type="button"
              className="outline-button"
              onClick={() => {
                setMsg('')
                setDialog('structure')
              }}
            >
              <Plus size={14} /> Salary structure
            </button>
            <button
              type="button"
              className="outline-button"
              onClick={() =>
                downloadCsv(
                  `payroll-${currentPeriod?.label ?? 'all'}.csv`,
                  ['Employee', 'Basic', 'Allowances', 'Deductions', 'Net Salary', 'Paid', 'Status'],
                  periodItems.map(it => {
                    const emp = staff.find(s => s.id === it.staff_id)
                    return [
                      emp?.full_name ?? it.staff_id,
                      (it.basic_paisa / 100).toFixed(2),
                      (it.total_allowances_paisa / 100).toFixed(2),
                      (it.total_deductions_paisa / 100).toFixed(2),
                      (it.net_paisa / 100).toFixed(2),
                      (it.paid_paisa / 100).toFixed(2),
                      it.status,
                    ]
                  })
                )
              }
            >
              <Download size={14} /> Export CSV
            </button>
            <button
              type="button"
              className="primary-button"
              onClick={() => {
                setMsg('')
                setDialog('run')
              }}
            >
              <Plus size={15} /> Generate payroll
            </button>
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
            <Banknote size={22} />
          </span>
          <h2>{email ? 'Payroll access is unavailable' : 'Sign in to access payroll'}</h2>
          <p>Salary structures and payroll runs are restricted to administrators, HR managers, and accountants.</p>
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
                <span>Net payroll</span>
                <Banknote size={16} />
              </div>
              <strong className="tabular">{money(totalNet)}</strong>
              <small>{currentPeriod?.label ?? 'All periods'}</small>
            </article>
            <article className="metric">
              <div className="metric-top">
                <span>Disbursed</span>
              </div>
              <strong className="tabular">{money(totalPaid)}</strong>
              <small>Posted salary payments</small>
            </article>
            <article className="metric">
              <div className="metric-top">
                <span>Payable balance</span>
              </div>
              <strong className="tabular">{money(Math.max(0, totalNet - totalPaid))}</strong>
              <small>Remaining due</small>
            </article>
            <article className="metric">
              <div className="metric-top">
                <span>Pending approval</span>
              </div>
              <strong className="tabular">{pendingApproval}</strong>
              <small>Awaiting sign-off</small>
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
                <button type="button" aria-pressed={tab === 'payroll'} onClick={() => setTab('payroll')}>
                  Monthly payroll ({periodItems.length})
                </button>
                <button type="button" aria-pressed={tab === 'structures'} onClick={() => setTab('structures')}>
                  Salary structures ({salaryStructures.length})
                </button>
                <button type="button" aria-pressed={tab === 'attendance'} onClick={() => setTab('attendance')}>
                  Staff attendance ({staffAttendance.length})
                </button>
                <button type="button" aria-pressed={tab === 'loans'} onClick={() => setTab('loans')}>
                  Advances &amp; loans ({loansAdvances.length})
                </button>
                <button type="button" aria-pressed={tab === 'payments'} onClick={() => setTab('payments')}>
                  Disbursements ({payments.length})
                </button>
              </div>
              {tab === 'payroll' && periods.length > 0 && (
                <select
                  className="register-select"
                  value={currentPeriod?.id ?? ''}
                  onChange={e => setSelectedPeriodId(e.target.value)}
                  aria-label="Select payroll period"
                >
                  {periods.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.label} ({p.status})
                    </option>
                  ))}
                </select>
              )}
              {tab === 'attendance' && (
                <button type="button" className="outline-button" onClick={() => setDialog('attendance')}>
                  <Plus size={14} /> Mark attendance
                </button>
              )}
            </div>

            {tab === 'payroll' ? (
              periodItems.length === 0 ? (
                <div className="empty-row">No payroll items generated for this period yet.</div>
              ) : (
                <div className="admission-table-wrap">
                  <table className="admission-table">
                    <thead>
                      <tr>
                        <th>EMPLOYEE</th>
                        <th>GROSS</th>
                        <th>DEDUCTIONS</th>
                        <th>NET SALARY</th>
                        <th>PAID</th>
                        <th>STATUS</th>
                        <th>ACTIONS</th>
                      </tr>
                    </thead>
                    <tbody>
                      {periodItems.map(item => {
                        const emp = staff.find(s => s.id === item.staff_id)
                        const remaining = Math.max(0, item.net_paisa - item.paid_paisa)
                        return (
                          <tr key={item.id}>
                            <td>
                              <strong>{emp?.full_name ?? 'Employee'}</strong>
                              <small className="mono">{emp?.employee_number}</small>
                            </td>
                            <td className="tabular">{money(item.gross_paisa)}</td>
                            <td className="tabular">
                              {money(item.total_deductions_paisa)}
                              <small>
                                PF {money(item.pf_deduction_paisa)} · Tax {money(item.tax_deduction_paisa)}
                              </small>
                            </td>
                            <td className="tabular">
                              <strong>{money(item.net_paisa)}</strong>
                            </td>
                            <td className="tabular">{money(item.paid_paisa)}</td>
                            <td>
                              <span
                                className={`status-pill ${
                                  item.status === 'paid' || item.status === 'approved'
                                    ? 'status-approved'
                                    : item.status === 'on_hold'
                                      ? 'status-rejected'
                                      : 'status-pending'
                                }`}
                              >
                                {item.status.replace('_', ' ')}
                              </span>
                            </td>
                            <td>
                              <div className="review-actions">
                                {['draft', 'pending_approval', 'on_hold'].includes(item.status) && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      handleAction(
                                        () => updatePayrollItemStatus(institutionId!, item.id, 'approved'),
                                        'Payroll approved for payment.'
                                      )
                                    }
                                  >
                                    Approve
                                  </button>
                                )}
                                {['approved', 'partially_paid'].includes(item.status) && remaining > 0 && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => {
                                      setActiveItem(item)
                                      setMsg('')
                                      setDialog('pay')
                                    }}
                                  >
                                    Pay salary
                                  </button>
                                )}
                                <button type="button" onClick={() => window.print()} title="Print salary slip">
                                  <Printer size={12} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )
            ) : tab === 'structures' ? (
              <div className="admission-table-wrap">
                <table className="admission-table">
                  <thead>
                    <tr>
                      <th>EMPLOYEE</th>
                      <th>BASIC SALARY</th>
                      <th>ALLOWANCES</th>
                      <th>PF / SSF / TAX</th>
                      <th>STATUS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {salaryStructures.map(s => {
                      const emp = staff.find(st => st.id === s.staff_id)
                      const allow =
                        s.house_allowance_paisa +
                        s.transport_allowance_paisa +
                        s.teaching_allowance_paisa +
                        s.medical_allowance_paisa +
                        s.other_allowance_paisa
                      return (
                        <tr key={s.id}>
                          <td>
                            <strong>{emp?.full_name ?? 'Employee'}</strong>
                            <small className="mono">{emp?.employee_number}</small>
                          </td>
                          <td className="tabular">{money(s.basic_salary_paisa)}</td>
                          <td className="tabular">{money(allow)}</td>
                          <td className="mono" style={{ fontSize: 11.5 }}>
                            {(s.pf_rate_bps / 100).toFixed(1)}% / {(s.ssf_rate_bps / 100).toFixed(1)}% /{' '}
                            {(s.tax_rate_bps / 100).toFixed(1)}%
                          </td>
                          <td>
                            <span className="status-pill status-approved">Active</span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            ) : tab === 'attendance' ? (
              <div className="admission-table-wrap">
                <table className="admission-table">
                  <thead>
                    <tr>
                      <th>EMPLOYEE</th>
                      <th>DATE</th>
                      <th>CHECK IN / OUT</th>
                      <th>STATUS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {staffAttendance.map(rec => {
                      const emp = staff.find(s => s.id === rec.staff_id)
                      return (
                        <tr key={rec.id}>
                          <td>
                            <strong>{emp?.full_name ?? 'Employee'}</strong>
                            <small>{emp?.department ?? emp?.employee_type}</small>
                          </td>
                          <td className="mono">{rec.attendance_date}</td>
                          <td className="mono">
                            {rec.check_in ?? '—'} → {rec.check_out ?? '—'}
                          </td>
                          <td>
                            <span
                              className={`status-pill ${rec.status === 'present' ? 'status-approved' : rec.status === 'absent' ? 'status-rejected' : 'status-pending'}`}
                            >
                              {rec.status.replace('_', ' ')}
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            ) : tab === 'loans' ? (
              <div className="admission-table-wrap">
                <table className="admission-table">
                  <thead>
                    <tr>
                      <th>EMPLOYEE</th>
                      <th>TYPE</th>
                      <th>PRINCIPAL</th>
                      <th>INSTALLMENT</th>
                      <th>REMAINING</th>
                      <th>STATUS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loansAdvances.map(l => {
                      const emp = staff.find(s => s.id === l.staff_id)
                      return (
                        <tr key={l.id}>
                          <td>
                            <strong>{emp?.full_name ?? 'Employee'}</strong>
                            <small>{l.notes}</small>
                          </td>
                          <td style={{ textTransform: 'capitalize' }}>{l.kind}</td>
                          <td className="tabular">{money(l.principal_paisa)}</td>
                          <td className="tabular">{money(l.monthly_installment_paisa)}/mo</td>
                          <td className="tabular">
                            <strong>{money(l.remaining_paisa)}</strong>
                          </td>
                          <td>
                            <span className="status-pill status-approved">{l.status}</span>
                          </td>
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
                      <th>DATE</th>
                      <th>EMPLOYEE</th>
                      <th>METHOD</th>
                      <th>REFERENCE</th>
                      <th>AMOUNT</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payments.map(p => {
                      const pi = items.find(i => i.id === p.payroll_item_id)
                      const emp = staff.find(s => s.id === pi?.staff_id)
                      return (
                        <tr key={p.id}>
                          <td className="mono">{p.payment_date}</td>
                          <td>
                            <strong>{emp?.full_name ?? 'Employee'}</strong>
                          </td>
                          <td style={{ textTransform: 'capitalize' }}>{p.method.replace('_', ' ')}</td>
                          <td className="mono">{p.reference_no ?? '—'}</td>
                          <td className="tabular">
                            <strong>{money(p.amount_paisa)}</strong>
                          </td>
                        </tr>
                      )
                    })}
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
            <p className="eyebrow">PAYROLL ENGINE</p>
            <h2>
              {dialog === 'run'
                ? 'Generate monthly payroll'
                : dialog === 'structure'
                  ? 'Configure salary structure'
                  : dialog === 'attendance'
                    ? 'Record staff attendance'
                    : 'Post salary payment'}
            </h2>
            <form
              className="admission-form"
              onSubmit={e => {
                e.preventDefault()
                const fd = new FormData(e.currentTarget)
                if (dialog === 'run') handleAction(() => generatePayrollRun(institutionId!, fd), 'Payroll draft generated for active structures.')
                else if (dialog === 'structure') handleAction(() => saveSalaryStructure(institutionId!, fd), 'Salary structure saved.')
                else if (dialog === 'attendance') handleAction(() => saveStaffAttendance(institutionId!, fd), 'Staff attendance recorded.')
                else if (dialog === 'pay') handleAction(() => paySalaryItem(institutionId!, fd), 'Salary payment posted & accounting voucher recorded.')
              }}
            >
              <div className="admission-fields">
                {dialog === 'run' && (
                  <>
                    <label>
                      Year
                      <input name="year" type="number" defaultValue={new Date().getFullYear()} required />
                    </label>
                    <label>
                      Month (1–12)
                      <input name="month" type="number" min={1} max={12} defaultValue={new Date().getMonth() + 1} required />
                    </label>
                  </>
                )}
                {dialog === 'structure' && (
                  <>
                    <label className="field-wide">
                      Employee
                      <select name="staffId" required defaultValue="">
                        <option value="" disabled>Select employee</option>
                        {staff.map(s => (
                          <option key={s.id} value={s.id}>{s.full_name} ({s.employee_number})</option>
                        ))}
                      </select>
                    </label>
                    <label>Basic Salary (NPR)<input name="basicSalary" type="number" step="0.01" required /></label>
                    <label>House Allowance (NPR)<input name="houseAllowance" type="number" step="0.01" defaultValue="0" /></label>
                    <label>Transport Allowance (NPR)<input name="transportAllowance" type="number" step="0.01" defaultValue="0" /></label>
                    <label>Teaching Allowance (NPR)<input name="teachingAllowance" type="number" step="0.01" defaultValue="0" /></label>
                    <label>Medical Allowance (NPR)<input name="medicalAllowance" type="number" step="0.01" defaultValue="0" /></label>
                    <label>PF Rate (%)<input name="pfPercent" type="number" step="0.1" defaultValue="10" /></label>
                    <label>SSF Rate (%)<input name="ssfPercent" type="number" step="0.1" defaultValue="1" /></label>
                    <label>Tax Rate (%)<input name="taxPercent" type="number" step="0.1" defaultValue="1" /></label>
                  </>
                )}
                {dialog === 'attendance' && (
                  <>
                    <label className="field-wide">
                      Employee
                      <select name="staffId" required defaultValue="">
                        <option value="" disabled>Select employee</option>
                        {staff.map(s => (
                          <option key={s.id} value={s.id}>{s.full_name} ({s.employee_number})</option>
                        ))}
                      </select>
                    </label>
                    <label>Date<input name="date" type="date" defaultValue={nepalDateKey()} required /></label>
                    <label>
                      Status
                      <select name="status" defaultValue="present">
                        <option value="present">Present</option>
                        <option value="late">Late</option>
                        <option value="half_day">Half day</option>
                        <option value="on_leave">On leave</option>
                        <option value="absent">Absent</option>
                      </select>
                    </label>
                    <label>Check in<input name="checkIn" type="time" defaultValue="09:00" /></label>
                    <label>Check out<input name="checkOut" type="time" defaultValue="17:00" /></label>
                  </>
                )}
                {dialog === 'pay' && activeItem && (
                  <>
                    <input type="hidden" name="payrollItemId" value={activeItem.id} />
                    <label>
                      Amount (NPR)
                      <input
                        name="amount"
                        type="number"
                        step="0.01"
                        defaultValue={((activeItem.net_paisa - activeItem.paid_paisa) / 100).toFixed(2)}
                        required
                      />
                    </label>
                    <label>
                      Payment method
                      <select name="method" defaultValue="bank_transfer">
                        <option value="bank_transfer">Bank transfer</option>
                        <option value="cash">Cash</option>
                        <option value="cheque">Cheque</option>
                      </select>
                    </label>
                    <label>
                      Source Bank / Cash Account
                      <select name="bankAccountId" defaultValue={bankAccounts[0]?.id ?? ''}>
                        {bankAccounts.map(b => (
                          <option key={b.id} value={b.id}>{b.account_name}</option>
                        ))}
                      </select>
                    </label>
                    <label>Reference No.<input name="reference" maxLength={80} placeholder="TXN / Cheque ref" /></label>
                  </>
                )}
              </div>
              {msg && <p className="form-error">{msg}</p>}
              <div className="dialog-actions">
                <button type="button" className="outline-button" onClick={() => setDialog(null)} disabled={busy}>Cancel</button>
                <button type="submit" className="primary-button" disabled={busy}>{busy ? 'Processing…' : 'Confirm'}</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  )
}

export function AccountingWorkspace({
  email,
  institutionId,
  role,
  coa,
  bankAccounts,
  vouchers,
  journalLines,
  bankTransactions,
  onSignIn,
  onBack,
}: {
  email: string | null
  institutionId: string | null
  role: string | null
  coa: ChartAccount[]
  bankAccounts: BankCashAccount[]
  vouchers: AccountingVoucher[]
  journalLines: JournalLine[]
  bankTransactions: BankTransaction[]
  onSignIn: () => void
  onBack: () => void
}) {
  const router = useRouter()
  const allowed = Boolean(email && institutionId && ['admin', 'super_admin', 'principal', 'accountant'].includes(role ?? ''))
  const [tab, setTab] = useState<'vouchers' | 'coa' | 'trial' | 'income' | 'balance' | 'bank'>('vouchers')
  const [dialog, setDialog] = useState<'voucher' | 'coa' | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  // Derive all financial statements strictly from POSTED vouchers' journal lines
  const postedVoucherIds = new Set(vouchers.filter(v => v.status === 'posted').map(v => v.id))
  const postedLines = journalLines.filter(l => postedVoucherIds.has(l.voucher_id))

  const accountBalances = coa.map(acc => {
    const lines = postedLines.filter(l => l.account_id === acc.id)
    const debits = lines.reduce((s, l) => s + l.debit_paisa, 0)
    const credits = lines.reduce((s, l) => s + l.credit_paisa, 0)
    const net =
      acc.account_type === 'asset' || acc.account_type === 'expense'
        ? debits - credits
        : credits - debits
    return { ...acc, debits, credits, net }
  })

  const totalCashBank = bankAccounts.reduce((s, b) => s + b.current_balance_paisa, 0)
  const totalIncome = accountBalances.filter(a => a.account_type === 'income').reduce((s, a) => s + a.net, 0)
  const totalExpenses = accountBalances.filter(a => a.account_type === 'expense').reduce((s, a) => s + a.net, 0)
  const netSurplus = totalIncome - totalExpenses

  const trialDebits = accountBalances.reduce((s, a) => s + a.debits, 0)
  const trialCredits = accountBalances.reduce((s, a) => s + a.credits, 0)

  async function handleAction(work: () => Promise<{ error?: string }>, ok: string) {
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
      setMsg('Accounting action failed.')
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
            <span>Accounting</span>
          </div>
          <div className="title-line">
            <h1>Double-Entry Accounting</h1>
            <span className="live-badge">
              <span /> GENERAL LEDGER
            </span>
          </div>
          <p>Configurable chart of accounts, balanced vouchers, bank reconciliation, and financial statements.</p>
        </div>
        {allowed ? (
          <div className="library-actions">
            <button type="button" className="outline-button" onClick={() => setDialog('coa')}>
              <Plus size={14} /> Add account
            </button>
            <button type="button" className="outline-button" onClick={() => window.print()}>
              <Printer size={14} /> Print statement
            </button>
            <button type="button" className="primary-button" onClick={() => setDialog('voucher')}>
              <Plus size={15} /> Post voucher
            </button>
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
            <Landmark size={22} />
          </span>
          <h2>{email ? 'Accounting access is unavailable' : 'Sign in to access accounting'}</h2>
          <p>Financial ledgers and accounting statements are restricted to administrators and accountants.</p>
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
                <span>Cash &amp; bank</span>
                <Landmark size={16} />
              </div>
              <strong className="tabular">{money(totalCashBank)}</strong>
              <small>{bankAccounts.length} active accounts</small>
            </article>
            <article className="metric">
              <div className="metric-top">
                <span>Posted income</span>
              </div>
              <strong className="tabular">{money(totalIncome)}</strong>
              <small>Tuition, admissions &amp; fees</small>
            </article>
            <article className="metric">
              <div className="metric-top">
                <span>Posted expenses</span>
              </div>
              <strong className="tabular">{money(totalExpenses)}</strong>
              <small>Payroll, utilities &amp; supplies</small>
            </article>
            <article className="metric">
              <div className="metric-top">
                <span>Net surplus</span>
              </div>
              <strong className="tabular">{money(netSurplus)}</strong>
              <small>Income minus expenditure</small>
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
                <button type="button" aria-pressed={tab === 'vouchers'} onClick={() => setTab('vouchers')}>
                  Vouchers ({vouchers.length})
                </button>
                <button type="button" aria-pressed={tab === 'trial'} onClick={() => setTab('trial')}>
                  Trial balance
                </button>
                <button type="button" aria-pressed={tab === 'income'} onClick={() => setTab('income')}>
                  Income &amp; Expenditure
                </button>
                <button type="button" aria-pressed={tab === 'balance'} onClick={() => setTab('balance')}>
                  Balance sheet
                </button>
                <button type="button" aria-pressed={tab === 'coa'} onClick={() => setTab('coa')}>
                  Chart of accounts ({coa.length})
                </button>
                <button type="button" aria-pressed={tab === 'bank'} onClick={() => setTab('bank')}>
                  Bank &amp; cash ({bankAccounts.length})
                </button>
              </div>
            </div>

            {tab === 'vouchers' ? (
              <div className="admission-table-wrap">
                <table className="admission-table">
                  <thead>
                    <tr>
                      <th>VOUCHER</th>
                      <th>DATE</th>
                      <th>TYPE</th>
                      <th>NARRATION</th>
                      <th>DEBIT / CREDIT</th>
                      <th>STATUS</th>
                      <th>ACTION</th>
                    </tr>
                  </thead>
                  <tbody>
                    {vouchers.map(v => (
                      <tr key={v.id}>
                        <td className="mono">
                          <strong>{v.voucher_number}</strong>
                          {v.reference && <small>{v.reference}</small>}
                        </td>
                        <td className="mono">{v.voucher_date}</td>
                        <td style={{ textTransform: 'capitalize' }}>{v.voucher_type}</td>
                        <td>{v.narration}</td>
                        <td className="tabular">
                          <strong>{money(v.total_debit_paisa)}</strong>
                        </td>
                        <td>
                          <span
                            className={`status-pill ${
                              v.status === 'posted' ? 'status-approved' : v.status === 'reversed' ? 'status-rejected' : 'status-pending'
                            }`}
                          >
                            {v.status}
                          </span>
                        </td>
                        <td>
                          {v.status === 'posted' && (
                            <div className="review-actions">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  handleAction(() => reverseVoucher(institutionId!, v.id), 'Reversal voucher posted.')
                                }
                              >
                                <RotateCcw size={11} /> Reverse
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : tab === 'trial' ? (
              <div className="admission-table-wrap">
                <table className="admission-table">
                  <thead>
                    <tr>
                      <th>CODE</th>
                      <th>ACCOUNT</th>
                      <th>TYPE</th>
                      <th>DEBIT</th>
                      <th>CREDIT</th>
                    </tr>
                  </thead>
                  <tbody>
                    {accountBalances.map(acc => (
                      <tr key={acc.id}>
                        <td className="mono">{acc.code}</td>
                        <td><strong>{acc.name}</strong></td>
                        <td style={{ textTransform: 'capitalize' }}>{acc.account_type}</td>
                        <td className="tabular">{money(acc.debits)}</td>
                        <td className="tabular">{money(acc.credits)}</td>
                      </tr>
                    ))}
                    <tr style={{ background: 'var(--surface-soft)', fontWeight: 700 }}>
                      <td colSpan={3}><strong>TOTAL TRIAL BALANCE</strong></td>
                      <td className="tabular"><strong>{money(trialDebits)}</strong></td>
                      <td className="tabular"><strong>{money(trialCredits)}</strong></td>
                    </tr>
                  </tbody>
                </table>
              </div>
            ) : tab === 'income' ? (
              <div className="analytical-grid" style={{ padding: 20 }}>
                <div className="panel" style={{ boxShadow: 'none' }}>
                  <div className="panel-heading">
                    <div>
                      <h2>Income Accounts</h2>
                      <p>Total: {money(totalIncome)}</p>
                    </div>
                  </div>
                  <div className="analytical-list">
                    {accountBalances
                      .filter(a => a.account_type === 'income')
                      .map(a => (
                        <div className="analytical-row" key={a.id}>
                          <span>{a.code} · {a.name}</span>
                          <strong className="tabular">{money(a.net)}</strong>
                        </div>
                      ))}
                  </div>
                </div>
                <div className="panel" style={{ boxShadow: 'none' }}>
                  <div className="panel-heading">
                    <div>
                      <h2>Expenditure Accounts</h2>
                      <p>Total: {money(totalExpenses)}</p>
                    </div>
                  </div>
                  <div className="analytical-list">
                    {accountBalances
                      .filter(a => a.account_type === 'expense')
                      .map(a => (
                        <div className="analytical-row" key={a.id}>
                          <span>{a.code} · {a.name}</span>
                          <strong className="tabular">{money(a.net)}</strong>
                        </div>
                      ))}
                  </div>
                </div>
              </div>
            ) : tab === 'balance' ? (
              <div className="analytical-grid" style={{ padding: 20 }}>
                <div className="panel" style={{ boxShadow: 'none' }}>
                  <div className="panel-heading">
                    <div>
                      <h2>Assets</h2>
                      <p>Total Assets: {money(accountBalances.filter(a => a.account_type === 'asset').reduce((s, a) => s + a.net, 0))}</p>
                    </div>
                  </div>
                  <div className="analytical-list">
                    {accountBalances
                      .filter(a => a.account_type === 'asset')
                      .map(a => (
                        <div className="analytical-row" key={a.id}>
                          <span>{a.code} · {a.name}</span>
                          <strong className="tabular">{money(a.net)}</strong>
                        </div>
                      ))}
                  </div>
                </div>
                <div className="panel" style={{ boxShadow: 'none' }}>
                  <div className="panel-heading">
                    <div>
                      <h2>Liabilities, Equity &amp; Surplus</h2>
                      <p>
                        Total: {money(accountBalances.filter(a => ['liability', 'equity'].includes(a.account_type)).reduce((s, a) => s + a.net, 0) + netSurplus)}
                      </p>
                    </div>
                  </div>
                  <div className="analytical-list">
                    {accountBalances
                      .filter(a => ['liability', 'equity'].includes(a.account_type))
                      .map(a => (
                        <div className="analytical-row" key={a.id}>
                          <span>{a.code} · {a.name}</span>
                          <strong className="tabular">{money(a.net)}</strong>
                        </div>
                      ))}
                    <div className="analytical-row">
                      <span>Current Year Net Surplus</span>
                      <strong className="tabular">{money(netSurplus)}</strong>
                    </div>
                  </div>
                </div>
              </div>
            ) : tab === 'coa' ? (
              <div className="admission-table-wrap">
                <table className="admission-table">
                  <thead>
                    <tr>
                      <th>CODE</th>
                      <th>ACCOUNT NAME</th>
                      <th>TYPE</th>
                      <th>BALANCE</th>
                    </tr>
                  </thead>
                  <tbody>
                    {accountBalances.map(acc => (
                      <tr key={acc.id}>
                        <td className="mono">{acc.code}</td>
                        <td><strong>{acc.name}</strong></td>
                        <td style={{ textTransform: 'capitalize' }}>{acc.account_type}</td>
                        <td className="tabular"><strong>{money(acc.net)}</strong></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div className="analytical-grid">
                  {bankAccounts.map(b => (
                    <div key={b.id} className="metric" style={{ boxShadow: 'none', border: '1px solid var(--border-soft)' }}>
                      <div className="metric-top">
                        <span>{b.account_name}</span>
                        <span className="status-pill">{b.account_type}</span>
                      </div>
                      <strong className="tabular">{money(b.current_balance_paisa)}</strong>
                      <small>{b.bank_name ? `${b.bank_name} · ${b.account_number}` : 'Institutional cash drawer'}</small>
                    </div>
                  ))}
                </div>
                <div className="admission-table-wrap">
                  <table className="admission-table">
                    <thead>
                      <tr>
                        <th>DATE</th>
                        <th>TYPE</th>
                        <th>REFERENCE</th>
                        <th>DESCRIPTION</th>
                        <th>AMOUNT</th>
                        <th>RECONCILED</th>
                      </tr>
                    </thead>
                    <tbody>
                      {bankTransactions.map(tx => (
                        <tr key={tx.id}>
                          <td className="mono">{tx.txn_date}</td>
                          <td style={{ textTransform: 'capitalize' }}>{tx.txn_type}</td>
                          <td className="mono">{tx.reference ?? '—'}</td>
                          <td>{tx.description ?? '—'}</td>
                          <td className="tabular">{money(tx.amount_paisa)}</td>
                          <td>
                            <span className={`status-pill ${tx.reconciled ? 'status-approved' : 'status-pending'}`}>
                              {tx.reconciled ? 'Reconciled' : 'Unreconciled'}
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

      {dialog && allowed && (
        <div className="modal-backdrop" onClick={() => !busy && setDialog(null)}>
          <section className="admission-dialog" role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}>
            <button type="button" className="icon-button close" onClick={() => setDialog(null)} disabled={busy}>
              <X size={18} />
            </button>
            <p className="eyebrow">DOUBLE-ENTRY ACCOUNTING</p>
            <h2>{dialog === 'coa' ? 'Add ledger account' : 'Post accounting voucher'}</h2>
            <form
              className="admission-form"
              onSubmit={e => {
                e.preventDefault()
                const fd = new FormData(e.currentTarget)
                if (dialog === 'coa') handleAction(() => createChartAccount(institutionId!, fd), 'Account added to Chart of Accounts.')
                else handleAction(() => createAndPostVoucher(institutionId!, fd), 'Balanced voucher posted to General Ledger.')
              }}
            >
              <div className="admission-fields">
                {dialog === 'coa' ? (
                  <>
                    <label>Account code<input name="code" required maxLength={20} placeholder="5040" /></label>
                    <label>
                      Account type
                      <select name="accountType" defaultValue="expense">
                        <option value="asset">Asset</option>
                        <option value="liability">Liability</option>
                        <option value="equity">Equity</option>
                        <option value="income">Income</option>
                        <option value="expense">Expense</option>
                      </select>
                    </label>
                    <label className="field-wide">Account name<input name="name" required maxLength={140} /></label>
                  </>
                ) : (
                  <>
                    <label>
                      Voucher type
                      <select name="voucherType" defaultValue="payment">
                        <option value="payment">Payment voucher</option>
                        <option value="receipt">Receipt voucher</option>
                        <option value="journal">Journal voucher</option>
                        <option value="contra">Contra voucher</option>
                      </select>
                    </label>
                    <label>Date<input name="voucherDate" type="date" defaultValue={nepalDateKey()} required /></label>
                    <label>
                      Debit account
                      <select name="debitAccountId" required defaultValue="">
                        <option value="" disabled>Select debit account</option>
                        {coa.map(a => (
                          <option key={a.id} value={a.id}>{a.code} · {a.name}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Credit account
                      <select name="creditAccountId" required defaultValue="">
                        <option value="" disabled>Select credit account</option>
                        {coa.map(a => (
                          <option key={a.id} value={a.id}>{a.code} · {a.name}</option>
                        ))}
                      </select>
                    </label>
                    <label>Amount (NPR)<input name="amount" type="number" step="0.01" min="0.01" required /></label>
                    <label>Reference<input name="reference" maxLength={80} placeholder="Optional ref" /></label>
                    <label className="field-wide">Narration<input name="narration" required maxLength={300} /></label>
                  </>
                )}
              </div>
              {msg && <p className="form-error">{msg}</p>}
              <div className="dialog-actions">
                <button type="button" className="outline-button" onClick={() => setDialog(null)} disabled={busy}>Cancel</button>
                <button type="submit" className="primary-button" disabled={busy}>{busy ? 'Posting…' : 'Post entry'}</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  )
}
