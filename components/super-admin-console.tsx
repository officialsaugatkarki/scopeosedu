'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Activity,
  Banknote,
  Building2,
  CheckCircle2,
  CreditCard,
  Database,
  DollarSign,
  HardDrive,
  Lock,
  Mail,
  Plus,
  Save,
  Search,
  Send,
  ServerCog,
  ShieldAlert,
  ShieldCheck,
  Tag,
  UserPlus,
  Users,
  Video,
  X,
} from 'lucide-react'
import {
  assignInstitutionSubscription,
  generatePlatformInvoice,
  grantPlatformDiscount,
  onboardInstitutionComplete,
  provisionInitialCollegeAdmin,
  recordPlatformPayment,
  runAutomatedPaymentReminders,
  saveSubscriptionPlan,
  sendPlatformBroadcast,
  setInstitutionAdminStatus,
  setPlatformInstitutionStatus,
  updatePlatformInstitutionProfile,
  updatePlatformSettings,
  type PlatformCommercialBundle,
  type PlatformInstitutionSummary,
  type PlatformSettingsRecord,
  type SuperAdminOverviewData,
} from '@/app/platform-actions'
import {
  updateDataRequestStatus,
  updateDemoRequestStatus,
} from '@/app/public-actions'
import {
  computeCommercialMetrics,
  formatCurrencyMinor,
} from '@/lib/platform-commercial'
import {
  PastelBadge,
  ProgressRingCard,
  StatMetricTile,
  TableScroll,
} from '@/components/ui/workspace-primitives'
import { useAutoDismiss } from '@/components/ui/toast-system'

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let val = bytes
  let i = 0
  while (val >= 1024 && i < units.length - 1) {
    val /= 1024
    i++
  }
  return `${val.toFixed(i === 0 ? 0 : 1)} ${units[i]}`
}

export type SuperAdminSection =
  | 'overview'
  | 'institutions'
  | 'provisioning'
  | 'administrators'
  | 'plans'
  | 'billing'
  | 'broadcasts'
  | 'inquiries'
  | 'monitoring'
  | 'security'
  | 'settings'

const emptyCommercial: PlatformCommercialBundle = {
  plans: [],
  subscriptions: [],
  discounts: [],
  invoices: [],
  payments: [],
  broadcasts: [],
  admins: [],
  liveSessionsCount: 0,
  deliveryLogs: [],
}

export function SuperAdminConsole({
  institutionId,
  section = 'overview',
  overview,
  settings,
  commercial = emptyCommercial,
  onNavigate,
}: {
  institutionId: string
  section?: SuperAdminSection
  overview: SuperAdminOverviewData | null
  settings: PlatformSettingsRecord | null
  commercial?: PlatformCommercialBundle
  onNavigate: (tab: string) => void
}) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)
  useAutoDismiss(notice?.text, () => setNotice(null), notice?.tone ?? 'success')
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | 'week' | 'month' | 'quarter' | 'year'>('all')
  const [instSearch, setInstSearch] = useState('')
  const [adminSearch, setAdminSearch] = useState('')
  const [adminInstFilter, setAdminInstFilter] = useState('')
  const [editingInst, setEditingInst] = useState<PlatformInstitutionSummary | null>(null)
  const [wizardStep, setWizardStep] = useState(1)
  const [wizardData, setWizardData] = useState({
    name: '',
    slug: '',
    institutionType: 'college',
    country: '',
    officialEmail: '',
    contactPhone: '',
    address: '',
    website: '',
    primaryContactName: '',
    timezone: settings?.default_timezone || 'UTC',
    currency: settings?.default_currency || 'USD',
    lifecycleStatus: 'trial',
    adminFullName: '',
    adminEmail: '',
    adminPhone: '',
    adminDesignation: 'Institution Administrator',
    planId: '',
    tier: 'standard',
    billingCycle: 'monthly',
    basePrice: '0',
    discountType: 'none',
    discountValue: '0',
    trialDays: '14',
    startsAt: new Date().toISOString().slice(0, 10),
    expiresAt: '',
    specialConditions: '',
  })
  const [wizardResult, setWizardResult] = useState<{ institutionId: string; status: string; invoiceNumber?: string | null } | null>(null)
  const [payInvoiceId, setPayInvoiceId] = useState('')

  const [health, setHealth] = useState<{
    latencyMs?: number
    databaseConnected?: boolean
    storageProvider?: string
    serviceRoleConfigured?: boolean
    cloudflareR2Configured?: boolean
    cloudflareStreamConfigured?: boolean
  } | null>(null)

  const defaultCurrency = settings?.default_currency || 'USD'

  const dateRange = useMemo(() => {
    if (dateFilter === 'all') return undefined
    const now = new Date()
    const start = new Date(now)
    if (dateFilter === 'today') start.setHours(0, 0, 0, 0)
    else if (dateFilter === 'week') start.setDate(now.getDate() - 7)
    else if (dateFilter === 'month') start.setDate(1)
    else if (dateFilter === 'quarter') start.setMonth(Math.floor(now.getMonth() / 3) * 3, 1)
    else if (dateFilter === 'year') start.setMonth(0, 1)
    return { fromIso: start.toISOString(), toIso: now.toISOString() }
  }, [dateFilter])

  const metrics = useMemo(
    () =>
      computeCommercialMetrics({
        subscriptions: commercial.subscriptions,
        invoices: commercial.invoices,
        payments: commercial.payments,
        dateRange,
      }),
    [commercial.subscriptions, commercial.invoices, commercial.payments, dateRange]
  )

  const trialCount = (overview?.institutions ?? []).filter(i => i.lifecycle_status === 'trial').length
  const churnedCount = (overview?.institutions ?? []).filter(i => i.lifecycle_status === 'churned' || i.lifecycle_status === 'archived').length
  const revenueByInstitution = useMemo(() => {
    const map = new Map<string, number>()
    for (const p of commercial.payments) {
      if (p.verification_status !== 'verified' || p.amount_minor <= 0) continue
      map.set(p.institution_id, (map.get(p.institution_id) ?? 0) + p.amount_minor)
    }
    return Array.from(map.entries())
      .map(([id, total]) => ({
        id,
        name: overview?.institutions.find(i => i.id === id)?.name ?? id.slice(0, 8),
        total,
      }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 6)
  }, [commercial.payments, overview?.institutions])

  const planDistribution = useMemo(() => {
    const map = new Map<string, number>()
    for (const s of commercial.subscriptions) {
      if (s.status !== 'active' && s.status !== 'trial') continue
      map.set(s.plan_name_snapshot, (map.get(s.plan_name_snapshot) ?? 0) + 1)
    }
    return Array.from(map.entries()).map(([plan, count]) => ({ plan, count }))
  }, [commercial.subscriptions])

  async function runHealthCheck() {
    setBusy(true)
    setNotice(null)
    try {
      const res = await fetch(`/api/health?institutionId=${encodeURIComponent(institutionId)}`)
      const json = await res.json()
      setHealth(json)
      setNotice({
        tone: json.databaseConnected ? 'success' : 'error',
        text: json.databaseConnected
          ? `Platform healthy · Database latency ${json.latencyMs}ms`
          : 'Database health check reported degraded status.',
      })
    } catch {
      setNotice({ tone: 'error', text: 'Health check endpoint could not be reached.' })
    } finally {
      setBusy(false)
    }
  }

  async function toggleStatus(targetId: string, name: string, nextActive: boolean) {
    const reason = nextActive
      ? undefined
      : window.prompt(`Enter reason for suspending "${name}":`, 'Administrative review') ?? undefined
    if (!nextActive && reason === undefined) return
    if (!window.confirm(`${nextActive ? 'Reactivate' : 'Suspend'} "${name}"?`)) return
    setBusy(true)
    setNotice(null)
    const res = await setPlatformInstitutionStatus(institutionId, targetId, nextActive, reason)
    setBusy(false)
    if (res.error) setNotice({ tone: 'error', text: res.error })
    else {
      setNotice({ tone: 'success', text: res.message || 'Status updated.' })
      router.refresh()
    }
  }

  async function submitOnboardingWizard() {
    setBusy(true)
    setNotice(null)
    const fd = new FormData()
    Object.entries(wizardData).forEach(([k, v]) => fd.set(k, v))
    const res = await onboardInstitutionComplete(institutionId, fd)
    setBusy(false)
    if (res.error) {
      setNotice({ tone: 'error', text: res.error })
    } else {
      setWizardResult({
        institutionId: res.newInstitutionId || '',
        status: res.adminInviteStatus || 'manual_required',
        invoiceNumber: res.invoiceNumber,
      })
      setWizardStep(5)
      setNotice({ tone: 'success', text: res.message || 'Institution onboarded.' })
      router.refresh()
    }
  }

  const activeInstPct =
    overview && overview.total_institutions > 0
      ? Math.round((overview.active_institutions / overview.total_institutions) * 100)
      : 0

  const filteredInsts = (overview?.institutions ?? []).filter(i => {
    const q = instSearch.trim().toLowerCase()
    return !q || i.name.toLowerCase().includes(q) || (i.slug ?? '').toLowerCase().includes(q)
  })

  const filteredAdmins = commercial.admins.filter(a => {
    const q = adminSearch.trim().toLowerCase()
    const matchInst = !adminInstFilter || a.institution_id === adminInstFilter
    const matchQ = !q || (a.full_name ?? '').toLowerCase().includes(q) || (a.email ?? '').toLowerCase().includes(q) || a.institution_name.toLowerCase().includes(q)
    return matchInst && matchQ
  })

  const maxRev = Math.max(1, ...revenueByInstitution.map(r => r.total))

  return (
    <div className="flex flex-col gap-5">
      {notice && (
        <p className={notice.tone === 'success' ? 'admission-message' : 'form-error'} role={notice.tone === 'error' ? 'alert' : 'status'}>
          {notice.text}
        </p>
      )}

      {!overview ? (
        <section className="saas-card p-6 empty-row" role="alert">
          Platform telemetry could not be loaded. Confirm your account has active platform <code>super_admin</code> privileges.
        </section>
      ) : (
        <>
          {/* ======================= OVERVIEW ======================= */}
          {section === 'overview' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {(['all', 'today', 'week', 'month', 'quarter', 'year'] as const).map(f => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setDateFilter(f)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border capitalize ${
                        dateFilter === f ? 'bg-[#17171A] text-white border-[#17171A]' : 'bg-white text-[#555555] border-[#D9D7DC] hover:bg-[#F7F6F4]'
                      }`}
                    >
                      {f === 'all' ? 'All Time' : f}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <button type="button" className="outline-button" onClick={runHealthCheck} disabled={busy}>
                    <Activity size={13} /> Health Check
                  </button>
                  <button type="button" className="primary-button" onClick={() => onNavigate('Institution Provisioning')}>
                    <Plus size={13} /> Onboard Institution
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <StatMetricTile
                  label="Total Institutions"
                  value={overview.total_institutions}
                  hint={`${overview.active_institutions} active · ${trialCount} trial · ${overview.suspended_institutions} suspended`}
                  tone="blue"
                  icon={<Building2 size={18} />}
                  onClick={() => onNavigate('Institutions')}
                />
                <StatMetricTile
                  label="MRR (Live Contracts)"
                  value={formatCurrencyMinor(metrics.mrrMinor, defaultCurrency)}
                  hint={`ARR: ${formatCurrencyMinor(metrics.arrMinor, defaultCurrency)}`}
                  tone="mint"
                  icon={<DollarSign size={18} />}
                  onClick={() => onNavigate('Billing & Revenue')}
                />
                <StatMetricTile
                  label="Collected Revenue"
                  value={formatCurrencyMinor(metrics.collectedInPeriodMinor, defaultCurrency)}
                  hint={`Outstanding: ${formatCurrencyMinor(metrics.outstandingReceivablesMinor, defaultCurrency)}`}
                  tone="lavender"
                  icon={<Banknote size={18} />}
                  onClick={() => onNavigate('Billing & Revenue')}
                />
                <StatMetricTile
                  label="Active Subscriptions"
                  value={metrics.activeSubscriptions}
                  hint={`${metrics.expiringSoonCount} expiring (30d) · ${metrics.overdueInvoiceCount} overdue`}
                  tone={metrics.overdueInvoiceCount > 0 ? 'peach' : 'cream'}
                  icon={<CreditCard size={18} />}
                  onClick={() => onNavigate('Subscriptions & Plans')}
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="saas-card p-3.5">
                  <span className="text-[11px] text-slate-500 uppercase font-semibold">Registered Users</span>
                  <strong className="block text-xl text-slate-900 mt-0.5 tabular-nums">{overview.total_users}</strong>
                  <small className="text-[11px] text-slate-500">{overview.total_students} students · {overview.total_teachers} teachers</small>
                </div>
                <div className="saas-card p-3.5">
                  <span className="text-[11px] text-slate-500 uppercase font-semibold">Discounts Granted</span>
                  <strong className="block text-xl text-slate-900 mt-0.5 tabular-nums">{formatCurrencyMinor(metrics.discountsGrantedMinor, defaultCurrency)}</strong>
                  <small className="text-[11px] text-slate-500">{commercial.discounts.length} discount entries</small>
                </div>
                <div className="saas-card p-3.5">
                  <span className="text-[11px] text-slate-500 uppercase font-semibold">Storage &amp; Live</span>
                  <strong className="block text-xl text-slate-900 mt-0.5 tabular-nums">{formatBytes(overview.total_storage_bytes)}</strong>
                  <small className="text-[11px] text-slate-500">{overview.total_files} files · {commercial.liveSessionsCount} live classes</small>
                </div>
                <div className="saas-card p-3.5">
                  <span className="text-[11px] text-slate-500 uppercase font-semibold">Churned / Archived</span>
                  <strong className="block text-xl text-slate-900 mt-0.5 tabular-nums">{churnedCount}</strong>
                  <small className="text-[11px] text-slate-500">{overview.recent_security_events} security events (30d)</small>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <section className="saas-card p-5 lg:col-span-2 space-y-4">
                  <div>
                    <h2 className="text-[16px] font-semibold text-slate-900">Collected Revenue by Institution</h2>
                    <p className="text-xs text-slate-500">Live figures aggregated from verified platform payment receipts only (zero fabricated metrics)</p>
                  </div>
                  {revenueByInstitution.length === 0 ? (
                    <div className="empty-row">No verified subscription payments recorded yet. Create plans and issue invoices under Billing &amp; Revenue.</div>
                  ) : (
                    <div className="space-y-3">
                      {revenueByInstitution.map(row => (
                        <div key={row.id} className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <strong className="text-slate-800">{row.name}</strong>
                            <span className="font-mono font-semibold text-slate-900">{formatCurrencyMinor(row.total, defaultCurrency)}</span>
                          </div>
                          <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                            <div className="h-full bg-[#17171A] rounded-full" style={{ width: `${Math.max(4, Math.round((row.total / maxRev) * 100))}%` }} />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {planDistribution.length > 0 && (
                    <div className="pt-4 border-t border-slate-100">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Active Plans Breakdown</h3>
                      <div className="flex flex-wrap gap-2">
                        {planDistribution.map(p => (
                          <span key={p.plan} className="pastel-badge pastel-badge-blue">
                            {p.plan}: {p.count}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </section>

                <ProgressRingCard
                  title="Tenant Availability"
                  subtitle="Protected Super Admin governance"
                  percentage={activeInstPct}
                  primaryLabel="Active"
                  breakdown={[
                    { label: `Active (${overview.active_institutions})`, value: activeInstPct, tone: 'mint' },
                    { label: `Trial (${trialCount})`, value: overview.total_institutions ? Math.round((trialCount / overview.total_institutions) * 100) : 0, tone: 'blue' },
                    { label: `Suspended (${overview.suspended_institutions})`, value: overview.total_institutions ? Math.round((overview.suspended_institutions / overview.total_institutions) * 100) : 0, tone: 'peach' },
                  ]}
                />
              </div>
            </>
          )}

          {/* ======================= INSTITUTIONS ======================= */}
          {section === 'institutions' && (
            <section className="saas-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-[16px] font-semibold text-slate-900">Managed Customer Institutions</h2>
                  <p className="text-xs text-slate-500">Multi-country schools, colleges, universities, and academies on ScopeOS</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <label className="library-search" style={{ width: 220 }}>
                    <Search size={14} />
                    <input value={instSearch} onChange={e => setInstSearch(e.target.value)} placeholder="Search institutions…" />
                  </label>
                  <button type="button" className="primary-button" onClick={() => onNavigate('Institution Provisioning')}>
                    <Plus size={14} /> Onboard Institution
                  </button>
                </div>
              </div>
              <TableScroll>
                <table className="w-full text-left border-collapse text-[13px]">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                      <th className="py-2.5 pr-3">Institution</th>
                      <th className="py-2.5 pr-3">Region / Currency</th>
                      <th className="py-2.5 pr-3">Plan</th>
                      <th className="py-2.5 pr-3">Users (S/T/A)</th>
                      <th className="py-2.5 pr-3">Status</th>
                      <th className="py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredInsts.map(inst => (
                      <tr key={inst.id} className="border-b border-slate-100 last:border-0">
                        <td className="py-2.5 pr-3">
                          <strong className="text-slate-900">{inst.name}</strong>
                          <span className="block font-mono text-[11px] text-slate-500">
                            {inst.institution_type || 'college'} · {inst.slug || inst.id.slice(0, 8)}
                          </span>
                          {inst.suspended_reason && <span className="block text-[11px] text-rose-600">Reason: {inst.suspended_reason}</span>}
                        </td>
                        <td className="py-2.5 pr-3 text-xs text-slate-600">
                          {inst.country || inst.timezone} · <strong>{inst.currency_code}</strong>
                        </td>
                        <td className="py-2.5 pr-3 capitalize">{inst.subscription_tier}</td>
                        <td className="py-2.5 pr-3 tabular-nums text-xs">{inst.student_count} / {inst.teacher_count} / {inst.admin_count}</td>
                        <td className="py-2.5 pr-3">
                          <PastelBadge tone={inst.active ? (inst.lifecycle_status === 'trial' ? 'blue' : 'mint') : 'peach'}>
                            {inst.lifecycle_status || (inst.active ? 'active' : 'suspended')}
                          </PastelBadge>
                        </td>
                        <td className="py-2.5 text-right">
                          <div className="inline-flex gap-1.5">
                            <button
                              type="button"
                              className="outline-button"
                              style={{ padding: '4px 10px', fontSize: 11.5 }}
                              onClick={() => setEditingInst(inst)}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="outline-button"
                              style={{ padding: '4px 10px', fontSize: 11.5 }}
                              disabled={busy}
                              onClick={() => toggleStatus(inst.id, inst.name, !inst.active)}
                            >
                              {inst.active ? 'Suspend' : 'Reactivate'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableScroll>
            </section>
          )}

          {/* ======================= 5-STEP GUIDED PROVISIONING WIZARD ======================= */}
          {section === 'provisioning' && (
            <section className="saas-card p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Guided Institution Onboarding Wizard</h2>
                  <p className="text-xs text-slate-500">Only the ScopeOS platform owner may provision new institutions and their initial administrator.</p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {['1. Institution', '2. Admin', '3. Subscription', '4. Provision', '5. Access'].map((label, idx) => (
                    <span
                      key={label}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                        wizardStep === idx + 1 ? 'bg-[#17171A] text-white' : wizardStep > idx + 1 ? 'bg-[#EFF5F1] text-[#23533C] border border-[#CDE0D4]' : 'bg-[#EEEDEF] text-[#777777]'
                      }`}
                    >
                      {label}
                    </span>
                  ))}
                </div>
              </div>

              {wizardStep === 1 && (
                <div className="admission-fields">
                  <label className="field-wide">Institution name *
                    <input value={wizardData.name} onChange={e => setWizardData(p => ({ ...p, name: e.target.value }))} placeholder="e.g., Summit International Academy" required />
                  </label>
                  <label>Institution type
                    <select value={wizardData.institutionType} onChange={e => setWizardData(p => ({ ...p, institutionType: e.target.value }))}>
                      <option value="school">School</option>
                      <option value="college">College</option>
                      <option value="university">University</option>
                      <option value="training_institute">Training Institute</option>
                      <option value="academy">Educational Academy</option>
                      <option value="other">Other</option>
                    </select>
                  </label>
                  <label>URL slug (optional)
                    <input value={wizardData.slug} onChange={e => setWizardData(p => ({ ...p, slug: e.target.value }))} placeholder="auto-generated" />
                  </label>
                  <label>Country
                    <input value={wizardData.country} onChange={e => setWizardData(p => ({ ...p, country: e.target.value }))} placeholder="e.g., Nepal, India, UK, USA" />
                  </label>
                  <label>Official email
                    <input type="email" value={wizardData.officialEmail} onChange={e => setWizardData(p => ({ ...p, officialEmail: e.target.value }))} placeholder="office@institution.edu" />
                  </label>
                  <label>Timezone
                    <input value={wizardData.timezone} onChange={e => setWizardData(p => ({ ...p, timezone: e.target.value }))} placeholder="UTC" />
                  </label>
                  <label>Currency code
                    <input maxLength={3} value={wizardData.currency} onChange={e => setWizardData(p => ({ ...p, currency: e.target.value.toUpperCase() }))} placeholder="USD" />
                  </label>
                  <label>Status
                    <select value={wizardData.lifecycleStatus} onChange={e => setWizardData(p => ({ ...p, lifecycleStatus: e.target.value }))}>
                      <option value="trial">Trial Period</option>
                      <option value="active">Paid / Active</option>
                    </select>
                  </label>
                  <label>Contact phone
                    <input value={wizardData.contactPhone} onChange={e => setWizardData(p => ({ ...p, contactPhone: e.target.value }))} />
                  </label>
                  <div className="field-wide flex justify-end">
                    <button type="button" className="primary-button" disabled={!wizardData.name.trim()} onClick={() => setWizardStep(2)}>
                      Next: Initial Administrator
                    </button>
                  </div>
                </div>
              )}

              {wizardStep === 2 && (
                <div className="admission-fields">
                  <label className="field-wide">Initial Administrator Full Name *
                    <input value={wizardData.adminFullName} onChange={e => setWizardData(p => ({ ...p, adminFullName: e.target.value }))} placeholder="Full name" required />
                  </label>
                  <label className="field-wide">Official Administrator Email *
                    <input type="email" value={wizardData.adminEmail} onChange={e => setWizardData(p => ({ ...p, adminEmail: e.target.value }))} placeholder="admin@institution.edu" required />
                  </label>
                  <label>Contact Number
                    <input value={wizardData.adminPhone} onChange={e => setWizardData(p => ({ ...p, adminPhone: e.target.value }))} />
                  </label>
                  <label>Designation
                    <input value={wizardData.adminDesignation} onChange={e => setWizardData(p => ({ ...p, adminDesignation: e.target.value }))} />
                  </label>
                  <div className="field-wide flex justify-between">
                    <button type="button" className="outline-button" onClick={() => setWizardStep(1)}>Back</button>
                    <button type="button" className="primary-button" disabled={!wizardData.adminEmail.trim() || !wizardData.adminFullName.trim()} onClick={() => setWizardStep(3)}>
                      Next: Assign Subscription
                    </button>
                  </div>
                </div>
              )}

              {wizardStep === 3 && (
                <div className="admission-fields">
                  <label>Plan
                    <select value={wizardData.planId} onChange={e => {
                      const plan = commercial.plans.find(p => p.id === e.target.value)
                      setWizardData(p => ({
                        ...p,
                        planId: e.target.value,
                        tier: plan?.name ?? 'Standard',
                        basePrice: plan ? (plan.monthly_price_minor / 100).toFixed(2) : p.basePrice,
                      }))
                    }}>
                      <option value="">Custom / Manual</option>
                      {commercial.plans.map(pl => (
                        <option key={pl.id} value={pl.id}>{pl.name} ({formatCurrencyMinor(pl.monthly_price_minor, pl.currency_code)}/mo)</option>
                      ))}
                    </select>
                  </label>
                  <label>Billing Cycle
                    <select value={wizardData.billingCycle} onChange={e => setWizardData(p => ({ ...p, billingCycle: e.target.value }))}>
                      <option value="monthly">Monthly</option>
                      <option value="quarterly">Quarterly</option>
                      <option value="annual">Annual</option>
                      <option value="custom">Custom</option>
                    </select>
                  </label>
                  <label>Base Price ({wizardData.currency})
                    <input type="number" step="0.01" min="0" value={wizardData.basePrice} onChange={e => setWizardData(p => ({ ...p, basePrice: e.target.value }))} />
                  </label>
                  <label>Discount Type
                    <select value={wizardData.discountType} onChange={e => setWizardData(p => ({ ...p, discountType: e.target.value }))}>
                      <option value="none">No discount</option>
                      <option value="percent">Percentage (%)</option>
                      <option value="fixed">Fixed ({wizardData.currency})</option>
                    </select>
                  </label>
                  <label>Discount Value
                    <input type="number" step="0.01" min="0" value={wizardData.discountValue} onChange={e => setWizardData(p => ({ ...p, discountValue: e.target.value }))} />
                  </label>
                  <label>Trial Days
                    <input type="number" min="0" value={wizardData.trialDays} onChange={e => setWizardData(p => ({ ...p, trialDays: e.target.value }))} />
                  </label>
                  <label>Start Date
                    <input type="date" value={wizardData.startsAt} onChange={e => setWizardData(p => ({ ...p, startsAt: e.target.value }))} />
                  </label>
                  <label>Expiry Date (optional)
                    <input type="date" value={wizardData.expiresAt} onChange={e => setWizardData(p => ({ ...p, expiresAt: e.target.value }))} />
                  </label>
                  <label className="field-wide">Special Contract Conditions
                    <textarea rows={2} value={wizardData.specialConditions} onChange={e => setWizardData(p => ({ ...p, specialConditions: e.target.value }))} />
                  </label>
                  <div className="field-wide flex justify-between">
                    <button type="button" className="outline-button" onClick={() => setWizardStep(2)}>Back</button>
                    <button type="button" className="primary-button" onClick={() => setWizardStep(4)}>Review &amp; Provision</button>
                  </div>
                </div>
              )}

              {wizardStep === 4 && (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                    <div>
                      <span className="text-slate-400 uppercase font-semibold block">Institution</span>
                      <strong className="text-slate-900 text-sm">{wizardData.name}</strong>
                      <p className="text-slate-600 capitalize">{wizardData.institutionType} · {wizardData.country || wizardData.timezone} · {wizardData.currency}</p>
                    </div>
                    <div>
                      <span className="text-slate-400 uppercase font-semibold block">Initial Administrator</span>
                      <strong className="text-slate-900 text-sm">{wizardData.adminFullName}</strong>
                      <p className="text-slate-600">{wizardData.adminEmail}</p>
                    </div>
                    <div>
                      <span className="text-slate-400 uppercase font-semibold block">Subscription Contract</span>
                      <strong className="text-slate-900 text-sm">{wizardData.tier} ({wizardData.billingCycle})</strong>
                      <p className="text-slate-600">{wizardData.currency} {wizardData.basePrice} · Discount: {wizardData.discountType === 'none' ? 'None' : `${wizardData.discountValue} (${wizardData.discountType})`}</p>
                    </div>
                  </div>
                  <div className="flex justify-between">
                    <button type="button" className="outline-button" onClick={() => setWizardStep(3)} disabled={busy}>Back</button>
                    <button type="button" className="primary-button" disabled={busy} onClick={submitOnboardingWizard}>
                      <CheckCircle2 size={15} /> {busy ? 'Provisioning…' : 'Provision Institution & Send Invite'}
                    </button>
                  </div>
                </div>
              )}

              {wizardStep === 5 && wizardResult && (
                <div className="p-5 rounded-xl bg-[#EFF5F1] border border-[#CDE0D4] space-y-2">
                  <strong className="text-emerald-900 flex items-center gap-2 text-base">
                    <CheckCircle2 size={18} /> Institution Provisioned Successfully
                  </strong>
                  <p className="text-xs text-emerald-800">
                    Tenant ID: <code className="font-mono">{wizardResult.institutionId}</code> · Admin Invitation: <strong>{wizardResult.status === 'sent' ? 'Email dispatched' : 'Queued (email delivery not configured on server)'}</strong>
                    {wizardResult.invoiceNumber ? ` · Initial Invoice: ${wizardResult.invoiceNumber}` : ''}
                  </p>
                  <button
                    type="button"
                    className="outline-button mt-2"
                    onClick={() => {
                      setWizardStep(1)
                      setWizardResult(null)
                      setWizardData(p => ({ ...p, name: '', slug: '', adminFullName: '', adminEmail: '' }))
                    }}
                  >
                    Onboard another institution
                  </button>
                </div>
              )}
            </section>
          )}

          {/* ======================= ADMINISTRATORS ======================= */}
          {section === 'administrators' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <section className="saas-card p-5 lg:col-span-2 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[16px] font-semibold text-slate-900">Institutional Administrators</h2>
                    <p className="text-xs text-slate-500">Manage primary and additional admins across all customer institutions</p>
                  </div>
                  <div className="flex gap-2">
                    <select className="register-select" value={adminInstFilter} onChange={e => setAdminInstFilter(e.target.value)}>
                      <option value="">All institutions</option>
                      {overview.institutions.map(i => <option key={i.id} value={i.id}>{i.name}</option>)}
                    </select>
                    <label className="library-search" style={{ width: 180 }}>
                      <Search size={13} />
                      <input value={adminSearch} onChange={e => setAdminSearch(e.target.value)} placeholder="Search…" />
                    </label>
                  </div>
                </div>
                {filteredAdmins.length === 0 ? (
                  <div className="empty-row">No institutional administrator records loaded (requires service role key for cross-tenant listing).</div>
                ) : (
                  <TableScroll>
                    <table className="w-full text-left border-collapse text-[13px]">
                      <thead>
                        <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                          <th className="py-2 pr-3">Administrator</th>
                          <th className="py-2 pr-3">Institution</th>
                          <th className="py-2 pr-3">Status</th>
                          <th className="py-2 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredAdmins.map(a => (
                          <tr key={`${a.institution_id}-${a.user_id}`} className="border-b border-slate-100 last:border-0">
                            <td className="py-2 pr-3">
                              <strong className="text-slate-900">{a.full_name || 'Administrator'}</strong>
                              <span className="block text-[11px] text-slate-500">{a.email || a.user_id.slice(0, 8)}</span>
                            </td>
                            <td className="py-2 pr-3 text-xs">{a.institution_name}</td>
                            <td className="py-2 pr-3">
                              <PastelBadge tone={a.active ? 'mint' : 'peach'}>{a.active ? 'Active' : 'Suspended'}</PastelBadge>
                            </td>
                            <td className="py-2 text-right">
                              <button
                                type="button"
                                className="outline-button"
                                style={{ padding: '4px 10px', fontSize: 11 }}
                                onClick={async () => {
                                  const res = await setInstitutionAdminStatus(institutionId, a.institution_id, a.user_id, !a.active)
                                  if (res.error) setNotice({ tone: 'error', text: res.error })
                                  else {
                                    setNotice({ tone: 'success', text: `Administrator ${a.active ? 'suspended' : 'reactivated'}.` })
                                    router.refresh()
                                  }
                                }}
                              >
                                {a.active ? 'Suspend' : 'Reactivate'}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </TableScroll>
                )}
              </section>

              <section className="saas-card p-5 space-y-3">
                <h3 className="text-[15px] font-bold text-slate-900">Add Institution Administrator</h3>
                <p className="text-xs text-slate-500">Invite an additional authorized admin for a tenant institution.</p>
                <form
                  className="admission-form"
                  onSubmit={async e => {
                    e.preventDefault()
                    setBusy(true)
                    const formEl = e.currentTarget
                    const res = await provisionInitialCollegeAdmin(institutionId, new FormData(formEl))
                    setBusy(false)
                    if (res.error) setNotice({ tone: 'error', text: res.error })
                    else {
                      formEl.reset()
                      setNotice({ tone: 'success', text: res.message || 'Invited.' })
                      router.refresh()
                    }
                  }}
                >
                  <div className="admission-fields">
                    <label className="field-wide">Institution
                      <select name="targetInstitutionId" required defaultValue={overview.institutions[0]?.id ?? ''}>
                        {overview.institutions.map(i => <option key={i.id} value={i.id}>{i.name}</option>)}
                      </select>
                    </label>
                    <label className="field-wide">Full name<input name="fullName" required maxLength={150} /></label>
                    <label className="field-wide">Official email<input name="email" type="email" required maxLength={254} /></label>
                  </div>
                  <button type="submit" className="primary-button w-full justify-center" disabled={busy}>
                    <UserPlus size={14} /> Invite Administrator
                  </button>
                </form>
              </section>
            </div>
          )}

          {/* ======================= SUBSCRIPTION PLANS & DISCOUNTS ======================= */}
          {section === 'plans' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <section className="saas-card p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-[16px] font-semibold text-slate-900">Create Subscription Plan</h2>
                      <p className="text-xs text-slate-500">Editing plan defaults never silently alters existing institution contracts.</p>
                    </div>
                    <CreditCard size={18} className="text-slate-400" />
                  </div>
                  <form
                    className="admission-form"
                    onSubmit={async e => {
                      e.preventDefault()
                      setBusy(true)
                      const formEl = e.currentTarget
                      const res = await saveSubscriptionPlan(institutionId, null, new FormData(formEl))
                      setBusy(false)
                      if (res.error) setNotice({ tone: 'error', text: res.error })
                      else {
                        formEl.reset()
                        setNotice({ tone: 'success', text: 'Subscription plan saved.' })
                        router.refresh()
                      }
                    }}
                  >
                    <div className="admission-fields">
                      <label>Code<input name="code" required placeholder="professional" /></label>
                      <label>Name<input name="name" required placeholder="Professional" /></label>
                      <label>Currency<input name="currencyCode" maxLength={3} defaultValue={defaultCurrency} /></label>
                      <label>Monthly Price<input name="monthlyPrice" type="number" step="0.01" defaultValue="0" /></label>
                      <label>Quarterly Price<input name="quarterlyPrice" type="number" step="0.01" defaultValue="0" /></label>
                      <label>Annual Price<input name="annualPrice" type="number" step="0.01" defaultValue="0" /></label>
                      <label>Max Students<input name="maxStudents" type="number" defaultValue="1000" /></label>
                      <label>Max Staff<input name="maxStaff" type="number" defaultValue="150" /></label>
                      <label>Storage (GB)<input name="storageLimitGb" type="number" defaultValue="100" /></label>
                      <label>Live Mins/mo<input name="liveMinutesMonthly" type="number" defaultValue="1000" /></label>
                      <label className="field-wide">Features (comma-separated)<input name="features" placeholder="ScopeOS Live, Custom Roles, Payroll, Analytics" /></label>
                    </div>
                    <button type="submit" className="primary-button" disabled={busy}><Plus size={14} /> Save Plan</button>
                  </form>
                </section>

                <section className="saas-card p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-[16px] font-semibold text-slate-900">Assign Custom Pricing &amp; Discounts</h2>
                      <p className="text-xs text-slate-500">Individual contractual terms, credits, and negotiated discounts</p>
                    </div>
                    <Tag size={18} className="text-slate-400" />
                  </div>
                  <form
                    className="admission-form"
                    onSubmit={async e => {
                      e.preventDefault()
                      setBusy(true)
                      const formEl = e.currentTarget
                      const res = await assignInstitutionSubscription(institutionId, new FormData(formEl))
                      setBusy(false)
                      if (res.error) setNotice({ tone: 'error', text: res.error })
                      else {
                        setNotice({ tone: 'success', text: 'Custom subscription contract assigned.' })
                        router.refresh()
                      }
                    }}
                  >
                    <div className="admission-fields">
                      <label>Institution
                        <select name="institutionId" required defaultValue={overview.institutions[0]?.id ?? ''}>
                          {overview.institutions.map(i => <option key={i.id} value={i.id}>{i.name}</option>)}
                        </select>
                      </label>
                      <label>Plan Name<input name="planName" required defaultValue="Standard" /></label>
                      <label>Cycle
                        <select name="billingCycle" defaultValue="monthly">
                          <option value="monthly">Monthly</option>
                          <option value="quarterly">Quarterly</option>
                          <option value="annual">Annual</option>
                          <option value="custom">Custom</option>
                        </select>
                      </label>
                      <label>Base Price<input name="basePrice" type="number" step="0.01" required /></label>
                      <label>Discount Type
                        <select name="discountType" defaultValue="none">
                          <option value="none">None</option>
                          <option value="percent">Percent (%)</option>
                          <option value="fixed">Fixed</option>
                        </select>
                      </label>
                      <label>Discount Value<input name="discountValue" type="number" step="0.01" defaultValue="0" /></label>
                      <label>Currency<input name="currencyCode" maxLength={3} defaultValue={defaultCurrency} /></label>
                      <label>Expires On<input name="expiresAt" type="date" /></label>
                    </div>
                    <button type="submit" className="primary-button" disabled={busy}>Assign Contract</button>
                  </form>

                  <form
                    className="admission-form pt-4 border-t border-slate-100"
                    onSubmit={async e => {
                      e.preventDefault()
                      setBusy(true)
                      const formEl = e.currentTarget
                      const res = await grantPlatformDiscount(institutionId, new FormData(formEl))
                      setBusy(false)
                      if (res.error) setNotice({ tone: 'error', text: res.error })
                      else {
                        formEl.reset()
                        setNotice({ tone: 'success', text: 'Discount logged and audited.' })
                        router.refresh()
                      }
                    }}
                  >
                    <div className="admission-fields">
                      <label>Institution
                        <select name="institutionId" required defaultValue={overview.institutions[0]?.id ?? ''}>
                          {overview.institutions.map(i => <option key={i.id} value={i.id}>{i.name}</option>)}
                        </select>
                      </label>
                      <label>Kind
                        <select name="discountKind" defaultValue="percent">
                          <option value="percent">Percentage (%)</option>
                          <option value="fixed">Fixed Discount</option>
                          <option value="credit">Promotional Credit</option>
                          <option value="trial_extension">Trial Extension (days)</option>
                        </select>
                      </label>
                      <label>Value<input name="amountValue" type="number" step="0.01" required /></label>
                      <label>Reason<input name="reason" required placeholder="Annual partner discount" /></label>
                    </div>
                    <button type="submit" className="outline-button" disabled={busy}>Grant Discount / Credit</button>
                  </form>
                </section>
              </div>

              {commercial.plans.length > 0 && (
                <section className="saas-card p-5">
                  <h3 className="text-sm font-bold text-slate-900 mb-3">Active Plan Catalog ({commercial.plans.length})</h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {commercial.plans.map(pl => (
                      <div key={pl.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1.5">
                        <div className="flex justify-between items-center">
                          <strong className="text-sm text-slate-900">{pl.name}</strong>
                          <PastelBadge tone="blue">{pl.support_level}</PastelBadge>
                        </div>
                        <div className="text-lg font-bold text-slate-900">{formatCurrencyMinor(pl.monthly_price_minor, pl.currency_code)}<span className="text-xs font-normal text-slate-500">/mo</span></div>
                        <p className="text-[11px] text-slate-500">
                          Up to {pl.max_students} students · {pl.max_staff} staff · {pl.storage_limit_gb} GB · {pl.live_minutes_monthly} live mins/mo
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* ======================= BILLING, INVOICES & PAYMENTS ======================= */}
          {section === 'billing' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <section className="saas-card p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-[16px] font-semibold text-slate-900">Generate Subscription Invoice</h2>
                    <button
                      type="button"
                      className="outline-button"
                      style={{ fontSize: 11.5 }}
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true)
                        const res = await runAutomatedPaymentReminders(institutionId)
                        setBusy(false)
                        if (res.error) setNotice({ tone: 'error', text: res.error })
                        else {
                          setNotice({ tone: 'success', text: res.message || 'Reminders processed.' })
                          router.refresh()
                        }
                      }}
                    >
                      Run Due Reminders
                    </button>
                  </div>
                  <form
                    className="admission-form"
                    onSubmit={async e => {
                      e.preventDefault()
                      setBusy(true)
                      const formEl = e.currentTarget
                      const res = await generatePlatformInvoice(institutionId, new FormData(formEl))
                      setBusy(false)
                      if (res.error) setNotice({ tone: 'error', text: res.error })
                      else {
                        formEl.reset()
                        setNotice({ tone: 'success', text: `Invoice ${res.invoiceNumber} issued.` })
                        router.refresh()
                      }
                    }}
                  >
                    <div className="admission-fields">
                      <label>Institution
                        <select name="institutionId" required defaultValue={overview.institutions[0]?.id ?? ''}>
                          {overview.institutions.map(i => <option key={i.id} value={i.id}>{i.name}</option>)}
                        </select>
                      </label>
                      <label>Plan Name<input name="planName" required defaultValue="Standard" /></label>
                      <label>Period Start<input name="periodStart" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} /></label>
                      <label>Period End<input name="periodEnd" type="date" required defaultValue={new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10)} /></label>
                      <label>Base Amount<input name="baseAmount" type="number" step="0.01" required /></label>
                      <label>Discount<input name="discountAmount" type="number" step="0.01" defaultValue="0" /></label>
                      <label>Tax<input name="taxAmount" type="number" step="0.01" defaultValue="0" /></label>
                      <label>Due Date<input name="dueDate" type="date" required defaultValue={new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10)} /></label>
                      <label>Currency<input name="currencyCode" maxLength={3} defaultValue={defaultCurrency} /></label>
                    </div>
                    <button type="submit" className="primary-button" disabled={busy}>Issue Invoice</button>
                  </form>
                </section>

                <section className="saas-card p-5 space-y-3">
                  <h2 className="text-[16px] font-semibold text-slate-900">Record Verified Manual Payment</h2>
                  <p className="text-xs text-slate-500">Manual bank transfers/wires are verified and appended to the immutable platform payment ledger.</p>
                  <form
                    className="admission-form"
                    onSubmit={async e => {
                      e.preventDefault()
                      setBusy(true)
                      const formEl = e.currentTarget
                      const res = await recordPlatformPayment(institutionId, new FormData(formEl))
                      setBusy(false)
                      if (res.error) setNotice({ tone: 'error', text: res.error })
                      else {
                        formEl.reset()
                        setNotice({ tone: 'success', text: `Payment verified (${res.receiptNumber}).` })
                        router.refresh()
                      }
                    }}
                  >
                    <div className="admission-fields">
                      <label className="field-wide">Open Invoice
                        <select name="invoiceId" required value={payInvoiceId} onChange={e => setPayInvoiceId(e.target.value)}>
                          <option value="">Select invoice</option>
                          {commercial.invoices.filter(i => !['paid', 'cancelled'].includes(i.status)).map(i => (
                            <option key={i.id} value={i.id}>
                              {i.invoice_number} · Balance {formatCurrencyMinor(i.total_amount_minor - i.paid_amount_minor, i.currency_code)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>Amount<input name="amount" type="number" step="0.01" required /></label>
                      <label>Method
                        <select name="method" defaultValue="bank_transfer">
                          <option value="bank_transfer">Bank Transfer</option>
                          <option value="wire">Wire</option>
                          <option value="cheque">Cheque</option>
                          <option value="card">Card</option>
                          <option value="digital_wallet">Digital Wallet</option>
                        </select>
                      </label>
                      <label className="field-wide">Reference / Slip No<input name="reference" placeholder="TXN-..." /></label>
                    </div>
                    <button type="submit" className="primary-button" disabled={busy || !payInvoiceId}>Verify &amp; Record Payment</button>
                  </form>
                </section>
              </div>

              <section className="saas-card p-5 space-y-3">
                <h3 className="text-sm font-bold text-slate-900">Platform Subscription Invoices ({commercial.invoices.length})</h3>
                {commercial.invoices.length === 0 ? (
                  <div className="empty-row">No subscription invoices issued yet.</div>
                ) : (
                  <TableScroll>
                    <table className="w-full text-left border-collapse text-[13px]">
                      <thead>
                        <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                          <th className="py-2 pr-3">Invoice</th>
                          <th className="py-2 pr-3">Institution</th>
                          <th className="py-2 pr-3">Plan</th>
                          <th className="py-2 pr-3">Total / Paid</th>
                          <th className="py-2 pr-3">Due</th>
                          <th className="py-2 pr-3">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {commercial.invoices.map(inv => (
                          <tr key={inv.id} className="border-b border-slate-100 last:border-0">
                            <td className="py-2 pr-3 font-mono text-xs font-semibold">{inv.invoice_number}</td>
                            <td className="py-2 pr-3">{overview.institutions.find(i => i.id === inv.institution_id)?.name ?? inv.institution_id.slice(0, 8)}</td>
                            <td className="py-2 pr-3">{inv.plan_name}</td>
                            <td className="py-2 pr-3 tabular-nums text-xs">
                              {formatCurrencyMinor(inv.total_amount_minor, inv.currency_code)} / <span className="text-emerald-700">{formatCurrencyMinor(inv.paid_amount_minor, inv.currency_code)}</span>
                            </td>
                            <td className="py-2 pr-3 font-mono text-xs">{inv.due_date}</td>
                            <td className="py-2 pr-3">
                              <PastelBadge tone={inv.status === 'paid' ? 'mint' : inv.status === 'overdue' ? 'peach' : 'cream'}>
                                {inv.status}
                              </PastelBadge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </TableScroll>
                )}
              </section>
            </div>
          )}

          {/* ======================= PLATFORM COMMUNICATION ======================= */}
          {section === 'broadcasts' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <section className="saas-card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-[16px] font-semibold text-slate-900">Platform Communication Center</h2>
                    <p className="text-xs text-slate-500">Send targeted billing reminders, renewals, maintenance, and security alerts.</p>
                  </div>
                  <Mail size={18} className="text-slate-400" />
                </div>
                <form
                  className="admission-form"
                  onSubmit={async e => {
                    e.preventDefault()
                    setBusy(true)
                    const formEl = e.currentTarget
                    const res = await sendPlatformBroadcast(institutionId, new FormData(formEl))
                    setBusy(false)
                    if (res.error) setNotice({ tone: 'error', text: res.error })
                    else {
                      formEl.reset()
                      setNotice({ tone: 'success', text: res.message || 'Broadcast sent.' })
                      router.refresh()
                    }
                  }}
                >
                  <div className="admission-fields">
                    <label>Message Type
                      <select name="broadcastType" defaultValue="billing_reminder">
                        <option value="billing_reminder">Billing Reminder</option>
                        <option value="renewal_reminder">Renewal Reminder</option>
                        <option value="maintenance">Maintenance Announcement</option>
                        <option value="platform_update">Platform Update</option>
                        <option value="security_alert">Security Alert</option>
                        <option value="service_interruption">Service Interruption</option>
                      </select>
                    </label>
                    <label>Target Filter
                      <select name="targetScope" defaultValue="all">
                        <option value="all">All Active Institutions</option>
                        <option value="overdue">Institutions with Overdue Invoices</option>
                        <option value="trial">Trial Institutions Only</option>
                        <option value="single_institution">Single Institution</option>
                      </select>
                    </label>
                    <label className="field-wide">Specific Institution (if single)
                      <select name="targetInstitutionId" defaultValue="">
                        <option value="">Select institution…</option>
                        {overview.institutions.map(i => <option key={i.id} value={i.id}>{i.name}</option>)}
                      </select>
                    </label>
                    <label className="field-wide">Subject<input name="title" required maxLength={160} /></label>
                    <label className="field-wide">Message<textarea name="body" required rows={4} maxLength={2000} /></label>
                  </div>
                  <button type="submit" className="primary-button" disabled={busy}><Send size={14} /> Send Broadcast</button>
                </form>
              </section>

              <section className="saas-card p-5 space-y-3">
                <h3 className="text-sm font-bold text-slate-900">Sent Platform Broadcasts ({commercial.broadcasts.length})</h3>
                {commercial.broadcasts.length === 0 ? (
                  <div className="empty-row">No platform broadcasts sent yet.</div>
                ) : (
                  <div className="foundation-list">
                    {commercial.broadcasts.map(b => (
                      <div key={b.id} className="foundation-row">
                        <span>
                          <strong>{b.title}</strong>
                          <small>{b.broadcast_type.replace('_', ' ')} · Target: {b.target_scope} · {b.recipient_count} recipients</small>
                        </span>
                        <PastelBadge tone="blue">{b.status}</PastelBadge>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* ======================= INQUIRIES & PRIVACY REQUESTS ======================= */}
          {section === 'inquiries' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <StatMetricTile label="Demo & Contact Inquiries" value={String((commercial.demoRequests ?? []).length)} tone="blue" icon={<Mail size={16} />} />
                <StatMetricTile label="Privacy & Data Requests" value={String((commercial.dataRequests ?? []).length)} tone="cream" icon={<ShieldAlert size={16} />} />
                <StatMetricTile label="Marketing Unsubscribes" value={String(commercial.unsubscribedCount ?? 0)} tone="mint" icon={<CheckCircle2 size={16} />} />
              </div>

              <section className="saas-card p-5 space-y-3">
                <div>
                  <h2 className="text-[16px] font-semibold text-slate-900">Public Demo &amp; Contact Inquiries</h2>
                  <p className="text-xs text-slate-500">Submitted from the public ScopeOS marketing site (requires migration 202612200003).</p>
                </div>
                {(commercial.demoRequests ?? []).length === 0 ? (
                  <div className="empty-row">No demo or contact inquiries received yet.</div>
                ) : (
                  <div className="space-y-3">
                    {(commercial.demoRequests ?? []).map(req => (
                      <form
                        key={req.id}
                        action={async form => {
                          setBusy(true)
                          const res = await updateDemoRequestStatus(form)
                          setBusy(false)
                          setNotice({ tone: res.ok ? 'success' : 'error', text: res.message })
                          if (res.ok) router.refresh()
                        }}
                        className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5"
                      >
                        <input type="hidden" name="id" value={req.id} />
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <strong className="text-sm text-slate-900">{req.full_name}</strong>
                            <span className="ml-2 text-xs text-slate-500">{req.email}{req.phone ? ` · ${req.phone}` : ''}</span>
                            <p className="text-xs text-slate-600 mt-0.5">
                              {req.institution_name || 'Institution unspecified'}{req.institution_type ? ` (${req.institution_type})` : ''}{req.country ? ` · ${req.country}` : ''}{req.estimated_students ? ` · ~${req.estimated_students} students` : ''}
                            </p>
                          </div>
                          <PastelBadge tone={req.status === 'new' ? 'blue' : req.status === 'closed' ? 'mint' : 'cream'}>{req.request_type} · {req.status}</PastelBadge>
                        </div>
                        {req.message && <p className="text-xs text-slate-700 whitespace-pre-wrap">{req.message}</p>}
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <select name="status" defaultValue={req.status} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs">
                            <option value="new">New</option>
                            <option value="contacted">Contacted</option>
                            <option value="qualified">Qualified</option>
                            <option value="scheduled">Scheduled</option>
                            <option value="closed">Closed</option>
                            <option value="spam">Spam</option>
                          </select>
                          <input
                            name="internal_notes"
                            defaultValue={req.internal_notes || ''}
                            placeholder="Internal notes…"
                            className="flex-1 min-w-[180px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                          <button type="submit" className="outline-button" disabled={busy}>
                            <Save size={12} /> Update
                          </button>
                        </div>
                      </form>
                    ))}
                  </div>
                )}
              </section>

              <section className="saas-card p-5 space-y-3">
                <div>
                  <h2 className="text-[16px] font-semibold text-slate-900">Data Deletion &amp; Correction Requests</h2>
                  <p className="text-xs text-slate-500">Submitted from /data-request. Verify identity before fulfilling deletion or export requests.</p>
                </div>
                {(commercial.dataRequests ?? []).length === 0 ? (
                  <div className="empty-row">No privacy or data requests submitted yet.</div>
                ) : (
                  <div className="space-y-3">
                    {(commercial.dataRequests ?? []).map(dr => (
                      <form
                        key={dr.id}
                        action={async form => {
                          setBusy(true)
                          const res = await updateDataRequestStatus(form)
                          setBusy(false)
                          setNotice({ tone: res.ok ? 'success' : 'error', text: res.message })
                          if (res.ok) router.refresh()
                        }}
                        className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5"
                      >
                        <input type="hidden" name="id" value={dr.id} />
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <strong className="mono text-xs text-slate-900">{dr.reference_code}</strong>
                            <span className="ml-2 text-sm font-semibold text-slate-900">{dr.full_name}</span>
                            <span className="ml-2 text-xs text-slate-500">{dr.email}</span>
                            <p className="text-xs text-slate-600 mt-0.5">
                              Type: <strong>{dr.request_type}</strong>{dr.institution_name ? ` · ${dr.institution_name}` : ''}{dr.role_description ? ` · ${dr.role_description}` : ''}
                            </p>
                          </div>
                          <PastelBadge tone={dr.status === 'completed' ? 'mint' : dr.status === 'received' ? 'blue' : 'cream'}>{dr.status.replace('_', ' ')}</PastelBadge>
                        </div>
                        <p className="text-xs text-slate-700 whitespace-pre-wrap">{dr.details}</p>
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <select name="status" defaultValue={dr.status} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs">
                            <option value="received">Received</option>
                            <option value="verifying_identity">Verifying Identity</option>
                            <option value="in_review">In Review</option>
                            <option value="completed">Completed</option>
                            <option value="denied_retention">Denied (Legal Retention)</option>
                            <option value="withdrawn">Withdrawn</option>
                          </select>
                          <input
                            name="notes"
                            defaultValue={dr.notes || ''}
                            placeholder="Resolution / verification notes…"
                            className="flex-1 min-w-[180px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                          <button type="submit" className="outline-button" disabled={busy}>
                            <Save size={12} /> Save
                          </button>
                        </div>
                      </form>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* ======================= MONITORING ======================= */}
          {section === 'monitoring' && (
            <section className="saas-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-[16px] font-semibold text-slate-900">Live Platform Health &amp; Telemetry</h2>
                  <p className="text-xs text-slate-500">PostgreSQL connectivity, storage, ScopeOS Live usage, and notification deliveries</p>
                </div>
                <button type="button" className="primary-button" onClick={runHealthCheck} disabled={busy}>
                  <Database size={14} /> {busy ? 'Checking…' : 'Run Live Diagnostic'}
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Database Status</span>
                  <strong className="block text-lg text-slate-900 mt-1">{health ? (health.databaseConnected ? `Healthy (${health.latencyMs}ms)` : 'Degraded') : 'Ready'}</strong>
                  <small className="text-xs text-slate-500">PostgreSQL + Tenant RLS</small>
                </div>
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Storage Backend</span>
                  <strong className="block text-lg text-slate-900 mt-1 capitalize">{health?.storageProvider || 'supabase'}</strong>
                  <small className="text-xs text-slate-500">{formatBytes(overview.total_storage_bytes)} · {overview.total_files} files</small>
                </div>
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1"><Video size={12} /> Live Sessions</span>
                  <strong className="block text-lg text-slate-900 mt-1">{commercial.liveSessionsCount}</strong>
                  <small className="text-xs text-slate-500">Scheduled &amp; completed classes</small>
                </div>
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Server Invitations</span>
                  <strong className="block text-lg text-slate-900 mt-1">{health ? (health.serviceRoleConfigured ? 'Configured' : 'Key Missing') : 'Check'}</strong>
                  <small className="text-xs text-[#77757D]">Server-side email invitation service</small>
                </div>
              </div>
              {commercial.deliveryLogs.length > 0 && (
                <div className="pt-3 border-t border-slate-100">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Recent Notification Delivery Log</h3>
                  <div className="foundation-list">
                    {commercial.deliveryLogs.slice(0, 10).map(l => (
                      <div key={l.id} className="foundation-row">
                        <span>
                          <strong className="mono text-xs">{l.event_type}</strong>
                          <small>{l.channel} · {l.created_at.slice(0, 16).replace('T', ' ')}{l.last_error ? ` · ${l.last_error}` : ''}</small>
                        </span>
                        <PastelBadge tone={l.status === 'sent' ? 'mint' : l.status === 'failed' ? 'peach' : 'cream'}>{l.status}</PastelBadge>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* ======================= SECURITY / AUDIT ======================= */}
          {(section === 'security' || section === 'overview') && (
            <section className="saas-card p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div>
                  <h2 className="text-[16px] font-semibold text-slate-900">
                    {section === 'security' ? 'Immutable Platform Security & Audit Trail' : 'Recent Platform Audit Activity'}
                  </h2>
                  <p className="text-xs text-slate-500">Super Admin identities are protected by database triggers against deletion, demotion, or suspension.</p>
                </div>
                <PastelBadge tone="blue"><Lock size={11} /> Immutable Log</PastelBadge>
              </div>
              {overview.recent_audit.length === 0 ? (
                <div className="empty-row">No audit events recorded yet.</div>
              ) : (
                <div className="foundation-list">
                  {overview.recent_audit.map(entry => (
                    <div key={entry.id} className="foundation-row">
                      <span>
                        <strong>{entry.action_name} · {entry.module_name}</strong>
                        <small>{entry.summary} · <span className="mono">{entry.created_at.slice(0, 19).replace('T', ' ')}</span></small>
                      </span>
                      <PastelBadge tone={entry.module_name === 'Security' ? 'cream' : 'slate'}>{entry.module_name}</PastelBadge>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* ======================= SETTINGS ======================= */}
          {section === 'settings' && (
            <section className="saas-card p-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-[16px] font-semibold text-slate-900">ScopeOS Platform Configuration</h2>
                  <p className="text-xs text-slate-500">Global defaults, registration lock, and multi-tenant policy boundaries</p>
                </div>
                <ServerCog size={18} className="text-slate-400" />
              </div>
              <form
                key={settings?.updated_at ?? 'default'}
                className="admission-form"
                onSubmit={async e => {
                  e.preventDefault()
                  setBusy(true)
                  setNotice(null)
                  const res = await updatePlatformSettings(institutionId, new FormData(e.currentTarget))
                  setBusy(false)
                  if (res.error) setNotice({ tone: 'error', text: res.error })
                  else {
                    setNotice({ tone: 'success', text: res.message || 'Saved.' })
                    router.refresh()
                  }
                }}
              >
                <div className="admission-fields">
                  <label>Platform name<input name="platformName" required defaultValue={settings?.platform_name ?? 'ScopeOS'} /></label>
                  <label>Official domain<input name="platformDomain" required defaultValue={settings?.platform_domain ?? 'https://scopeos.com.np'} /></label>
                  <label>Default timezone<input name="defaultTimezone" required defaultValue={settings?.default_timezone ?? 'UTC'} /></label>
                  <label>Default currency<input name="defaultCurrency" required maxLength={3} defaultValue={settings?.default_currency ?? 'USD'} /></label>
                  <label className="field-wide" style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <input type="checkbox" name="allowPublicRegistration" defaultChecked={Boolean(settings?.allow_public_registration)} />
                    <span>Allow public registration (keep OFF so only the platform owner provisions institutions)</span>
                  </label>
                  <label className="field-wide" style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <input type="checkbox" name="studentFeePortalEnabled" defaultChecked={Boolean(settings?.student_fee_portal_enabled)} />
                    <span>Enable optional fee balance module for Student accounts (OFF by default)</span>
                  </label>
                </div>
                <div className="dialog-actions">
                  <button type="submit" className="primary-button" disabled={busy}>
                    <Save size={14} /> {busy ? 'Saving…' : 'Save Platform Settings'}
                  </button>
                </div>
              </form>
              <div className="mt-5 pt-4 border-t border-slate-200 flex items-center gap-2 text-xs text-slate-500">
                <ShieldCheck size={14} className="text-emerald-600" />
                Super Admin accounts cannot be deleted, suspended, or demoted via standard UI or ordinary role management APIs.
              </div>
            </section>
          )}
        </>
      )}

      {/* Edit Institution Modal */}
      {editingInst && (
        <div className="modal-backdrop" onClick={() => !busy && setEditingInst(null)}>
          <section className="admission-dialog" role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}>
            <button type="button" className="icon-button close" onClick={() => setEditingInst(null)}><X size={18} /></button>
            <p className="eyebrow">EDIT INSTITUTION PROFILE</p>
            <h2>{editingInst.name}</h2>
            <form
              className="admission-form"
              onSubmit={async e => {
                e.preventDefault()
                setBusy(true)
                const res = await updatePlatformInstitutionProfile(institutionId, editingInst.id, new FormData(e.currentTarget))
                setBusy(false)
                if (res.error) setNotice({ tone: 'error', text: res.error })
                else {
                  setEditingInst(null)
                  setNotice({ tone: 'success', text: 'Institution profile updated.' })
                  router.refresh()
                }
              }}
            >
              <div className="admission-fields">
                <label className="field-wide">Name<input name="name" required defaultValue={editingInst.name} /></label>
                <label>Type
                  <select name="institutionType" defaultValue={editingInst.institution_type || 'college'}>
                    <option value="school">School</option>
                    <option value="college">College</option>
                    <option value="university">University</option>
                    <option value="training_institute">Training Institute</option>
                    <option value="academy">Academy</option>
                    <option value="other">Other</option>
                  </select>
                </label>
                <label>Lifecycle Status
                  <select name="lifecycleStatus" defaultValue={editingInst.lifecycle_status || (editingInst.active ? 'active' : 'suspended')}>
                    <option value="trial">Trial</option>
                    <option value="active">Active</option>
                    <option value="suspended">Suspended</option>
                    <option value="churned">Churned</option>
                    <option value="archived">Archived</option>
                  </select>
                </label>
                <label>Country<input name="country" defaultValue={editingInst.country || ''} /></label>
                <label>Timezone<input name="timezone" required defaultValue={editingInst.timezone} /></label>
                <label>Currency<input name="currency" required maxLength={3} defaultValue={editingInst.currency_code} /></label>
                <label>Official Email<input name="officialEmail" type="email" defaultValue={editingInst.official_email || ''} /></label>
                <label>Contact Phone<input name="contactPhone" defaultValue={editingInst.contact_phone || ''} /></label>
                <label>Primary Contact<input name="primaryContactName" defaultValue={editingInst.primary_contact_name || ''} /></label>
              </div>
              <div className="dialog-actions">
                <button type="button" className="outline-button" onClick={() => setEditingInst(null)}>Cancel</button>
                <button type="submit" className="primary-button" disabled={busy}>Save Changes</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  )
}
