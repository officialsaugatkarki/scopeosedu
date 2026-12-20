'use client'

import { useEffect, useState, type ReactNode } from 'react'
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Award,
  Banknote,
  BedDouble,
  Bell,
  BookOpen,
  Boxes,
  Building2,
  Bus,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Clock,
  FileBarChart,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  Landmark,
  Layers,
  Mail,
  MessageSquare,
  ReceiptText,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
  UsersRound,
  WalletCards,
  type LucideIcon,
} from 'lucide-react'

export type ModuleKey =
  | 'Overview'
  | 'Students'
  | 'Admissions'
  | 'Attendance'
  | 'Exams'
  | 'Assignments'
  | 'Schedule'
  | 'Teachers & Staff'
  | 'Payroll'
  | 'Fees & Payments'
  | 'Accounting'
  | 'Library'
  | 'Notices'
  | 'Messages'
  | 'Transport'
  | 'Hostel'
  | 'Inventory'
  | 'Reports'
  | 'Institution setup'

export type ModuleVisualTheme = {
  key: ModuleKey
  icon: LucideIcon
  bg: string
  fg: string
  border: string
  accent: string
  tagline: string
}

export const MODULE_VISUALS: Record<ModuleKey, ModuleVisualTheme> = {
  Overview: {
    key: 'Overview',
    icon: Activity,
    bg: '#EDF4FF',
    fg: '#101F38',
    border: '#D6E4FA',
    accent: '#1E40AF',
    tagline: 'Command Center',
  },
  Students: {
    key: 'Students',
    icon: UsersRound,
    bg: '#EDF4FF',
    fg: '#1E40AF',
    border: '#D4E4FF',
    accent: '#2563EB',
    tagline: 'SIS & Dossiers',
  },
  Admissions: {
    key: 'Admissions',
    icon: ClipboardList,
    bg: '#FEF7E6',
    fg: '#92400E',
    border: '#F6E1AE',
    accent: '#D97706',
    tagline: 'Intake Pipeline',
  },
  Attendance: {
    key: 'Attendance',
    icon: CalendarCheck2IconFallback(),
    bg: '#ECFDF5',
    fg: '#065F46',
    border: '#C7F0DC',
    accent: '#059669',
    tagline: 'Daily Registers',
  },
  Exams: {
    key: 'Exams',
    icon: Award,
    bg: '#FFF1EE',
    fg: '#9A3412',
    border: '#FAD4CA',
    accent: '#DC2626',
    tagline: 'Marksheets & GPA',
  },
  Assignments: {
    key: 'Assignments',
    icon: FileCheck2,
    bg: '#F3F0FF',
    fg: '#5B21B6',
    border: '#E4DAFF',
    accent: '#7C3AED',
    tagline: 'Practicals & Rubrics',
  },
  Schedule: {
    key: 'Schedule',
    icon: CalendarClock,
    bg: '#EDF4FF',
    fg: '#1D4ED8',
    border: '#D4E4FF',
    accent: '#3B82F6',
    tagline: 'Timetable Guard',
  },
  'Teachers & Staff': {
    key: 'Teachers & Staff',
    icon: Users,
    bg: '#F1F4F9',
    fg: '#1E3A5F',
    border: '#DCE3EE',
    accent: '#334E7B',
    tagline: 'Faculty Directory',
  },
  Payroll: {
    key: 'Payroll',
    icon: Banknote,
    bg: '#F3F0FF',
    fg: '#5B21B6',
    border: '#E4DAFF',
    accent: '#6D28D9',
    tagline: 'Disbursements',
  },
  'Fees & Payments': {
    key: 'Fees & Payments',
    icon: ReceiptText,
    bg: '#ECFDF5',
    fg: '#065F46',
    border: '#C7F0DC',
    accent: '#059669',
    tagline: 'Billing & Receipts',
  },
  Accounting: {
    key: 'Accounting',
    icon: Landmark,
    bg: '#EDF4FF',
    fg: '#101F38',
    border: '#D6E4FA',
    accent: '#1E3A5F',
    tagline: 'General Ledger',
  },
  Library: {
    key: 'Library',
    icon: BookOpen,
    bg: '#FEF7E6',
    fg: '#92400E',
    border: '#F6E1AE',
    accent: '#B45309',
    tagline: 'Books & Circulation',
  },
  Notices: {
    key: 'Notices',
    icon: Bell,
    bg: '#FFF1EE',
    fg: '#9A3412',
    border: '#FAD4CA',
    accent: '#C2410C',
    tagline: 'Circulars',
  },
  Messages: {
    key: 'Messages',
    icon: MessageSquare,
    bg: '#F3F0FF',
    fg: '#5B21B6',
    border: '#E4DAFF',
    accent: '#7C3AED',
    tagline: 'Verified Channels',
  },
  Transport: {
    key: 'Transport',
    icon: Bus,
    bg: '#EDF4FF',
    fg: '#1E40AF',
    border: '#D4E4FF',
    accent: '#2563EB',
    tagline: 'Fleet & Routes',
  },
  Hostel: {
    key: 'Hostel',
    icon: BedDouble,
    bg: '#ECFDF5',
    fg: '#065F46',
    border: '#C7F0DC',
    accent: '#059669',
    tagline: 'Residence Halls',
  },
  Inventory: {
    key: 'Inventory',
    icon: Boxes,
    bg: '#FEF7E6',
    fg: '#92400E',
    border: '#F6E1AE',
    accent: '#B45309',
    tagline: 'Asset Register',
  },
  Reports: {
    key: 'Reports',
    icon: FileBarChart,
    bg: '#EDF4FF',
    fg: '#101F38',
    border: '#D6E4FA',
    accent: '#1E40AF',
    tagline: 'Analytics & Exports',
  },
  'Institution setup': {
    key: 'Institution setup',
    icon: Settings2,
    bg: '#F1F4F9',
    fg: '#101F38',
    border: '#DCE3EE',
    accent: '#355D91',
    tagline: 'Governance & RBAC',
  },
}

function CalendarCheck2IconFallback(): LucideIcon {
  return ClipboardCheck
}

export function getModuleVisual(moduleName: string): ModuleVisualTheme {
  return MODULE_VISUALS[moduleName as ModuleKey] ?? MODULE_VISUALS.Overview
}

export function ModuleIcon({
  module,
  size = 18,
  variant = 'soft',
  className = '',
}: {
  module: ModuleKey | string
  size?: number
  variant?: 'soft' | 'solid' | 'inline'
  className?: string
}) {
  const theme = getModuleVisual(module)
  const Icon = theme.icon
  if (variant === 'inline') {
    return <Icon size={size} className={className} style={{ color: theme.fg, flexShrink: 0 }} />
  }
  const boxSize = Math.round(size * 2.1)
  return (
    <span
      className={`inline-grid place-items-center shrink-0 border ${className}`}
      style={{
        width: boxSize,
        height: boxSize,
        borderRadius: Math.max(8, Math.round(boxSize * 0.28)),
        backgroundColor: variant === 'solid' ? '#101F38' : theme.bg,
        color: variant === 'solid' ? '#FFFFFF' : theme.fg,
        borderColor: variant === 'solid' ? '#101F38' : theme.border,
      }}
    >
      <Icon size={size} strokeWidth={2} />
    </span>
  )
}

export function ModuleIllustration({
  module,
  className = '',
}: {
  module: ModuleKey | string
  className?: string
}) {
  const theme = getModuleVisual(module)
  const Icon = theme.icon
  return (
    <div
      className={`relative overflow-hidden rounded-xl border p-3 flex items-center justify-center ${className}`}
      style={{ backgroundColor: theme.bg, borderColor: theme.border }}
    >
      <svg className="w-16 h-12 opacity-20" viewBox="0 0 80 60" fill="none" aria-hidden="true">
        <circle cx="20" cy="22" r="14" fill={theme.accent} />
        <rect x="38" y="10" width="32" height="10" rx="5" fill={theme.fg} />
        <rect x="38" y="26" width="24" height="8" rx="4" fill={theme.accent} />
        <rect x="12" y="42" width="56" height="6" rx="3" fill={theme.fg} />
      </svg>
      <span
        className="relative z-10 w-10 h-10 rounded-xl bg-white shadow-xs grid place-items-center border"
        style={{ color: theme.fg, borderColor: theme.border }}
      >
        <Icon size={20} />
      </span>
    </div>
  )
}

// ============================================================================
// REAL PRIVATE PHOTO & ENTITY AVATAR RESOLUTION
// ============================================================================

const signedUrlCache = new Map<string, Promise<string | null>>()

function resolveSignedPhotoUrl(fileId: string): Promise<string | null> {
  if (signedUrlCache.has(fileId)) return signedUrlCache.get(fileId)!
  const req = fetch(`/api/files/${encodeURIComponent(fileId)}/download`)
    .then(async res => {
      if (!res.ok) return null
      const json = (await res.json()) as { url?: string }
      return json.url ?? null
    })
    .catch(() => null)
  signedUrlCache.set(fileId, req)
  return req
}

const AVATAR_TONES = [
  { bg: '#EDF4FF', fg: '#1E40AF' },
  { bg: '#F3F0FF', fg: '#5B21B6' },
  { bg: '#ECFDF5', fg: '#065F46' },
  { bg: '#FEF7E6', fg: '#92400E' },
  { bg: '#FFF1EE', fg: '#9A3412' },
]

function hashTone(seed: string) {
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0
  return AVATAR_TONES[h % AVATAR_TONES.length]
}

function getInitials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .map(p => p[0])
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'Y'
  )
}

export function ProfileAvatar({
  name,
  fileId,
  size = 38,
  rounded = 'full',
  statusDot,
  darkSurface = false,
  className = '',
}: {
  name: string
  fileId?: string | null
  size?: number
  rounded?: 'full' | 'xl'
  statusDot?: 'online' | 'active' | 'warning' | 'danger' | null
  darkSurface?: boolean
  className?: string
}) {
  const [src, setSrc] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    setFailed(false)
    if (!fileId) {
      setSrc(null)
      return
    }
    resolveSignedPhotoUrl(fileId).then(url => {
      if (!cancelled) setSrc(url)
    })
    return () => {
      cancelled = true
    }
  }, [fileId])

  const tone = hashTone(name || 'ScopeOS')
  const radius = rounded === 'full' ? '9999px' : `${Math.max(8, Math.round(size * 0.28))}px`
  const dotColor =
    statusDot === 'active' || statusDot === 'online'
      ? '#10B981'
      : statusDot === 'warning'
        ? '#F59E0B'
        : statusDot === 'danger'
          ? '#EF4444'
          : null

  return (
    <span
      className={`relative inline-grid place-items-center shrink-0 select-none overflow-visible ${className}`}
      style={{ width: size, height: size }}
    >
      <span
        className="w-full h-full grid place-items-center overflow-hidden font-bold tracking-tight border"
        style={{
          borderRadius: radius,
          backgroundColor: darkSurface ? 'rgba(255,255,255,0.14)' : tone.bg,
          color: darkSurface ? '#FFFFFF' : tone.fg,
          borderColor: darkSurface ? 'rgba(255,255,255,0.2)' : 'rgba(16,31,56,0.08)',
          fontSize: Math.max(10, Math.round(size * 0.34)),
        }}
      >
        {src && !failed ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src}
            alt={name}
            onError={() => setFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          getInitials(name)
        )}
      </span>
      {dotColor && (
        <span
          aria-hidden="true"
          className="absolute -bottom-0.5 -right-0.5 rounded-full ring-2 ring-white"
          style={{ width: Math.max(8, Math.round(size * 0.25)), height: Math.max(8, Math.round(size * 0.25)), backgroundColor: dotColor }}
        />
      )}
    </span>
  )
}

export const EntityAvatar = ProfileAvatar
export const StudentAvatar = ProfileAvatar
export const StaffAvatar = ProfileAvatar
export const ApplicantAvatar = ProfileAvatar

export function SubjectIcon({ subject, size = 15 }: { subject: string; size?: number }) {
  const s = subject.toLowerCase()
  const Icon =
    s.includes('math') || s.includes('stat') || s.includes('account')
      ? FileSpreadsheet
      : s.includes('computer') || s.includes('db') || s.includes('code') || s.includes('it')
        ? Layers
        : s.includes('science') || s.includes('chem') || s.includes('bio') || s.includes('phys')
          ? Sparkles
          : BookOpen
  return <Icon size={size} className="shrink-0 text-[#1E40AF]" />
}

export function DepartmentIcon({ department, size = 15 }: { department?: string | null; size?: number }) {
  const d = (department || '').toLowerCase()
  const Icon =
    d.includes('account') || d.includes('fin')
      ? WalletCards
      : d.includes('admin') || d.includes('mgmt')
        ? Building2
        : d.includes('lib')
          ? BookOpen
          : d.includes('tech') || d.includes('comp') || d.includes('it')
            ? Layers
            : GraduationCap
  return <Icon size={size} className="shrink-0 text-[#1E3A5F]" />
}

export function StatusIndicator({
  status,
  label,
}: {
  status: 'present' | 'approved' | 'paid' | 'completed' | 'active' | 'published' | 'absent' | 'rejected' | 'overdue' | 'reversed' | 'pending' | 'late' | 'excused' | 'draft' | 'partial'
  label?: string
}) {
  const positive = ['present', 'approved', 'paid', 'completed', 'active', 'published'].includes(status)
  const negative = ['absent', 'rejected', 'overdue', 'reversed'].includes(status)
  const cls = positive ? 'pastel-badge-mint' : negative ? 'pastel-badge-peach' : 'pastel-badge-cream'
  const Icon = positive ? CheckCircle2 : negative ? AlertCircle : Clock
  return (
    <span className={`pastel-badge ${cls}`}>
      <Icon size={12} />
      <span>{label ?? status.replace('_', ' ')}</span>
    </span>
  )
}

export function PriorityIndicator({ priority }: { priority: 'urgent' | 'high' | 'normal' | 'low' }) {
  const cls =
    priority === 'urgent'
      ? 'pastel-badge-peach'
      : priority === 'high'
        ? 'pastel-badge-cream'
        : priority === 'low'
          ? 'pastel-badge-slate'
          : 'pastel-badge-blue'
  const Icon = priority === 'urgent' ? ShieldAlert : priority === 'high' ? Clock : CheckCircle2
  return (
    <span className={`pastel-badge ${cls} capitalize`}>
      <Icon size={11.5} />
      {priority}
    </span>
  )
}

export function ProgressBar({
  label,
  value,
  max = 100,
  color = '#101F38',
}: {
  label?: string
  value: number
  max?: number
  color?: string
}) {
  const pct = max > 0 ? Math.max(0, Math.min(100, Math.round((value / max) * 100))) : 0
  return (
    <div className="w-full space-y-1">
      {label && (
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-slate-700">{label}</span>
          <span className="font-bold text-slate-900 tabular-nums">{pct}%</span>
        </div>
      )}
      <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
        <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, backgroundColor: color }} />
      </div>
    </div>
  )
}

export function ProgressRing({
  percentage,
  size = 96,
  stroke = 8,
  color = '#101F38',
  label,
}: {
  percentage: number
  size?: number
  stroke?: number
  color?: string
  label?: string
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(percentage)))
  const r = (size - stroke) / 2
  const circ = 2 * Math.PI * r
  const offset = circ - (clamped / 100) * circ
  return (
    <div className="relative inline-grid place-items-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#EDF1F7" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-base font-bold text-slate-900 tabular-nums leading-none">{clamped}%</span>
        {label && <span className="text-[9px] font-semibold uppercase tracking-wider text-slate-500 mt-1">{label}</span>}
      </div>
    </div>
  )
}

export function MetricVisualization({
  label,
  value,
  percentage,
  subtitle,
  color = '#101F38',
}: {
  label: string
  value: string | number
  percentage: number
  subtitle?: string
  color?: string
}) {
  return (
    <div className="bg-white border border-[#E6EBF2] rounded-xl p-4 flex items-center justify-between gap-4">
      <div className="min-w-0">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 block">{label}</span>
        <strong className="block text-xl font-bold text-slate-900 tabular-nums mt-1">{value}</strong>
        {subtitle && <span className="block text-xs text-slate-500 mt-0.5 truncate">{subtitle}</span>}
      </div>
      <ProgressRing percentage={percentage} size={64} stroke={6} color={color} />
    </div>
  )
}

export function BookCover({
  title,
  category,
  available,
}: {
  title: string
  category?: string | null
  available?: boolean
}) {
  const tone = hashTone(category || title)
  return (
    <div
      className="relative w-10 h-13 rounded-md border flex flex-col justify-between p-1.5 shrink-0 shadow-xs overflow-hidden"
      style={{ backgroundColor: tone.bg, borderColor: 'rgba(16,31,56,0.12)' }}
      aria-hidden="true"
    >
      <span className="w-full h-1 rounded-full" style={{ backgroundColor: tone.fg, opacity: 0.7 }} />
      <BookOpen size={14} style={{ color: tone.fg }} />
      {available !== undefined && (
        <span
          className="w-2 h-2 rounded-full self-end"
          style={{ backgroundColor: available ? '#10B981' : '#EF4444' }}
        />
      )}
    </div>
  )
}

export function DocumentThumbnail({
  title,
  kind = 'pdf',
}: {
  title?: string
  kind?: 'pdf' | 'receipt' | 'video' | 'doc'
}) {
  const icon = kind === 'receipt' ? ReceiptText : FileText
  const Icon = icon
  return (
    <span
      className="w-9 h-10 rounded-lg border border-slate-200 bg-slate-50 grid place-items-center shrink-0 text-[#101F38]"
      title={title}
    >
      <Icon size={16} />
    </span>
  )
}

export function AssetThumbnail({ name, category }: { name: string; category?: string | null }) {
  const tone = hashTone(category || name)
  return (
    <span
      className="w-9 h-9 rounded-lg border grid place-items-center shrink-0"
      style={{ backgroundColor: tone.bg, color: tone.fg, borderColor: 'rgba(16,31,56,0.08)' }}
    >
      <Boxes size={16} />
    </span>
  )
}

export function NotificationVisual({ category }: { category?: string }) {
  const c = (category || '').toLowerCase()
  if (c.includes('fee') || c.includes('finance')) return <ModuleIcon module="Fees & Payments" size={14} />
  if (c.includes('exam')) return <ModuleIcon module="Exams" size={14} />
  if (c.includes('attend')) return <ModuleIcon module="Attendance" size={14} />
  if (c.includes('assign')) return <ModuleIcon module="Assignments" size={14} />
  if (c.includes('messag') || c.includes('group')) return <ModuleIcon module="Messages" size={14} />
  return <ModuleIcon module="Notices" size={14} />
}

export function EmptyStateIllustration({
  scene = 'general',
  title,
  description,
  action,
}: {
  scene?: 'students' | 'admissions' | 'finance' | 'academics' | 'library' | 'messaging' | 'general'
  title: string
  description: string
  action?: ReactNode
}) {
  const moduleMap: Record<NonNullable<typeof scene>, ModuleKey> = {
    students: 'Students',
    admissions: 'Admissions',
    finance: 'Fees & Payments',
    academics: 'Assignments',
    library: 'Library',
    messaging: 'Messages',
    general: 'Overview',
  }
  const theme = getModuleVisual(moduleMap[scene])
  const Icon = theme.icon

  return (
    <div className="bg-white border border-[#E6EBF2] rounded-2xl p-8 flex flex-col items-center justify-center text-center gap-3">
      <div className="relative w-28 h-20 grid place-items-center">
        <svg viewBox="0 0 140 90" className="w-full h-full" fill="none" aria-hidden="true">
          <rect x="16" y="14" width="108" height="62" rx="12" fill="#F4F6FA" stroke="#DCE3EE" strokeWidth="1.5" />
          <rect x="26" y="24" width="44" height="8" rx="4" fill="#DCE3EE" />
          <rect x="26" y="38" width="88" height="6" rx="3" fill="#E8EDF5" />
          <rect x="26" y="50" width="64" height="6" rx="3" fill="#E8EDF5" />
          <circle cx="108" cy="64" r="18" fill={theme.bg} stroke={theme.border} strokeWidth="1.5" />
        </svg>
        <span
          className="absolute bottom-1 right-2 w-9 h-9 rounded-xl bg-white shadow-sm border grid place-items-center"
          style={{ color: theme.fg, borderColor: theme.border }}
        >
          <Icon size={18} />
        </span>
      </div>
      <div className="max-w-md">
        <h3 className="text-[15.5px] font-bold text-slate-900">{title}</h3>
        <p className="text-xs text-slate-500 mt-1 leading-relaxed">{description}</p>
      </div>
      {action && <div className="mt-1">{action}</div>}
    </div>
  )
}

export function ActivityTimeline({
  items,
}: {
  items: { id: string; title: string; subtitle: string; timestamp: string; module: ModuleKey; onClick?: () => void }[]
}) {
  if (items.length === 0) {
    return (
      <div className="text-xs text-slate-500 py-4 text-center">No recent activity recorded.</div>
    )
  }
  return (
    <div className="space-y-3">
      {items.map((item, idx) => (
        <div key={item.id} className="relative flex items-start gap-3">
          {idx < items.length - 1 && (
            <span className="absolute left-[15px] top-8 bottom-[-12px] w-px bg-slate-200" aria-hidden="true" />
          )}
          <ModuleIcon module={item.module} size={13} />
          <div className="min-w-0 flex-1">
            {item.onClick ? (
              <button type="button" onClick={item.onClick} className="text-left group">
                <strong className="block text-[12.5px] font-semibold text-slate-900 group-hover:text-[#1E40AF] truncate">
                  {item.title}
                </strong>
              </button>
            ) : (
              <strong className="block text-[12.5px] font-semibold text-slate-900 truncate">{item.title}</strong>
            )}
            <span className="block text-[11px] text-slate-500 truncate">{item.subtitle}</span>
          </div>
          <span className="font-mono text-[10.5px] text-slate-400 shrink-0">{item.timestamp}</span>
        </div>
      ))}
    </div>
  )
}

export function QuickActionTile({
  module,
  title,
  metric,
  subtitle,
  progressPct,
  onClick,
}: {
  module: ModuleKey
  title: string
  metric: string | number
  subtitle: string
  progressPct?: number
  onClick: () => void
}) {
  const theme = getModuleVisual(module)
  return (
    <button
      type="button"
      onClick={onClick}
      className="bg-white border border-[#E6EBF2] rounded-xl p-3.5 text-left hover:border-[#101F38]/35 hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-2.5 shadow-xs group"
    >
      <div className="flex items-start justify-between gap-2 w-full">
        <ModuleIcon module={module} size={16} />
        <span className="text-[11px] font-semibold text-slate-400 group-hover:text-[#101F38] inline-flex items-center gap-0.5">
          Open <ArrowRight size={11} />
        </span>
      </div>
      <div>
        <strong className="block text-lg font-bold text-slate-900 tabular-nums leading-tight">{metric}</strong>
        <span className="block text-[12.5px] font-semibold text-slate-800 mt-0.5 truncate">{title}</span>
        <span className="block text-[11px] text-slate-500 truncate">{subtitle}</span>
      </div>
      {progressPct !== undefined && (
        <div className="h-1 w-full rounded-full bg-slate-100 overflow-hidden">
          <div
            className="h-full rounded-full"
            style={{ width: `${Math.max(4, Math.min(100, progressPct))}%`, backgroundColor: theme.accent }}
          />
        </div>
      )}
    </button>
  )
}

export function DashboardWidget({
  title,
  subtitle,
  module,
  action,
  children,
  className = '',
}: {
  title: string
  subtitle?: string
  module?: ModuleKey
  action?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={`bg-white border border-[#E6EBF2] rounded-2xl p-5 flex flex-col gap-4 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {module && <ModuleIcon module={module} size={15} />}
          <div className="min-w-0">
            <h2 className="text-[15px] font-bold text-slate-900 truncate">{title}</h2>
            {subtitle && <p className="text-xs text-slate-500 truncate">{subtitle}</p>}
          </div>
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {children}
    </section>
  )
}

export function RoleBadge({ role }: { role: string | null }) {
  if (!role) return null
  const label = role.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
  return (
    <span className="pastel-badge pastel-badge-blue">
      <UserCheck size={11.5} />
      {label}
    </span>
  )
}

export function VerifyBannerIcon() {
  return <ShieldCheck size={15} className="text-emerald-600 shrink-0" />
}

export function EmailBadgeIcon() {
  return <Mail size={13} className="text-slate-500 shrink-0" />
}

export function CalendarMiniIcon() {
  return <CalendarDays size={13} className="text-slate-500 shrink-0" />
}
