'use client'

import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'

export type PastelTone = 'blue' | 'lavender' | 'mint' | 'cream' | 'peach' | 'slate'

const TONE_MAP: Record<PastelTone, { bg: string; fg: string; border: string }> = {
  blue: { bg: '#EDF4FF', fg: '#1E40AF', border: '#D4E4FF' },
  lavender: { bg: '#F3F0FF', fg: '#5B21B6', border: '#E4DAFF' },
  mint: { bg: '#ECFDF5', fg: '#065F46', border: '#C7F0DC' },
  cream: { bg: '#FEF7E6', fg: '#92400E', border: '#F6E1AE' },
  peach: { bg: '#FFF1EE', fg: '#9A3412', border: '#FAD4CA' },
  slate: { bg: '#F1F4F9', fg: '#3E495E', border: '#DCE3EE' },
}

export function PastelBadge({
  tone = 'slate',
  children,
  className = '',
}: {
  tone?: PastelTone
  children: ReactNode
  className?: string
}) {
  return <span className={`pastel-badge pastel-badge-${tone} ${className}`}>{children}</span>
}

export function PageHeader({
  breadcrumbs,
  title,
  subtitle,
  badge,
  actions,
}: {
  breadcrumbs: string[]
  title: string
  subtitle?: string
  badge?: ReactNode
  actions?: ReactNode
}) {
  return (
    <header className="saas-page-header">
      <div className="min-w-0">
        {breadcrumbs.length > 0 && (
          <nav className="saas-breadcrumb" aria-label="Breadcrumb">
            {breadcrumbs.map((crumb, idx) => (
              <span key={`${crumb}-${idx}`} className="inline-flex items-center gap-1.5">
                {idx > 0 && <ChevronRight className="w-3 h-3 opacity-60" />}
                <span>{crumb}</span>
              </span>
            ))}
          </nav>
        )}
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="saas-page-title">{title}</h1>
          {badge}
        </div>
        {subtitle && <p className="saas-page-subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </header>
  )
}

/**
 * Full-bleed dark-navy executive telemetry band (replaces 4 generic white stat boxes on key modules).
 */
export function NavyHeroBand({
  eyebrow,
  title,
  subtitle,
  metrics,
  actions,
}: {
  eyebrow: string
  title: string
  subtitle?: string
  metrics: { label: string; value: string | number; hint?: string }[]
  actions?: ReactNode
}) {
  return (
    <section className="navy-hero-band">
      <div className="navy-hero-top">
        <div className="min-w-0">
          <span className="navy-hero-eyebrow">{eyebrow}</span>
          <h2 className="navy-hero-title">{title}</h2>
          {subtitle && <p className="navy-hero-sub">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
      </div>
      <div className="navy-hero-metrics">
        {metrics.map(m => (
          <div key={m.label} className="navy-hero-metric">
            <span className="navy-hero-metric-label">{m.label}</span>
            <strong className="navy-hero-metric-value tabular-nums">{m.value}</strong>
            {m.hint && <small className="navy-hero-metric-hint">{m.hint}</small>}
          </div>
        ))}
      </div>
    </section>
  )
}

/**
 * Single hairline-divided inline KPI strip (open editorial look, zero boxed card clutter).
 */
export function HairlineStatStrip({
  items,
}: {
  items: { label: string; value: string | number; hint?: string; onClick?: () => void }[]
}) {
  return (
    <div className="hairline-stat-strip">
      {items.map(item => {
        const Tag = item.onClick ? 'button' : 'div'
        return (
          <Tag
            key={item.label}
            type={item.onClick ? 'button' : undefined}
            onClick={item.onClick}
            className={`hairline-stat-cell ${item.onClick ? 'cursor-pointer hover:bg-slate-50/80' : ''}`}
          >
            <span className="hairline-stat-label">{item.label}</span>
            <strong className="hairline-stat-val tabular-nums">{item.value}</strong>
            {item.hint && <small className="hairline-stat-hint">{item.hint}</small>}
          </Tag>
        )
      })}
    </div>
  )
}

export function StatMetricTile({
  label,
  value,
  hint,
  icon,
  tone = 'blue',
  onClick,
}: {
  label: string
  value: string | number
  hint?: string
  icon?: ReactNode
  tone?: PastelTone
  onClick?: () => void
}) {
  const palette = TONE_MAP[tone]
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`saas-card p-3.5 flex items-center justify-between gap-3 text-left ${onClick ? 'cursor-pointer hover:border-slate-300' : ''}`}
    >
      <div className="min-w-0">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 block">
          {label}
        </span>
        <strong className="mt-1 block text-xl font-bold tracking-tight text-slate-900 tabular-nums">
          {value}
        </strong>
        {hint && <span className="mt-0.5 block text-[11.5px] text-slate-500 truncate">{hint}</span>}
      </div>
      {icon && (
        <span
          className="w-9 h-9 rounded-lg grid place-items-center shrink-0 border"
          style={{
            backgroundColor: palette.bg,
            color: palette.fg,
            borderColor: palette.border,
          }}
        >
          {icon}
        </span>
      )}
    </Tag>
  )
}

export function FolderTile({
  title,
  meta,
  icon,
  tone = 'blue',
  active = false,
  badge,
  onClick,
}: {
  title: string
  meta: string
  icon: ReactNode
  tone?: PastelTone
  active?: boolean
  badge?: string
  onClick?: () => void
}) {
  const palette = TONE_MAP[tone]
  return (
    <button
      type="button"
      onClick={onClick}
      className={`folder-tile ${active ? 'active' : ''}`}
    >
      <div className="flex items-center justify-between w-full gap-2">
        <span
          className="folder-tile-icon border"
          style={{
            backgroundColor: palette.bg,
            color: palette.fg,
            borderColor: palette.border,
          }}
        >
          {icon}
        </span>
        {badge && <PastelBadge tone={tone}>{badge}</PastelBadge>}
      </div>
      <div>
        <strong className="block text-[13.5px] font-semibold text-slate-900">{title}</strong>
        <span className="mt-0.5 block text-[12px] text-slate-500">{meta}</span>
      </div>
    </button>
  )
}

export function SegmentedTabs<T extends string>({
  tabs,
  active,
  onChange,
}: {
  tabs: { id: T; label: string; icon?: ReactNode; count?: number | string }[]
  active: T
  onChange: (id: T) => void
}) {
  return (
    <div className="saas-segmented-tabs" role="tablist">
      {tabs.map(tab => {
        const isActive = tab.id === active
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            aria-pressed={isActive}
            onClick={() => onChange(tab.id)}
            className={`saas-segmented-tab ${isActive ? 'active' : ''}`}
          >
            {tab.icon}
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[11px] tabular-nums ${
                  isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {tab.count}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

export function ProgressRingCard({
  title,
  subtitle,
  percentage,
  primaryLabel,
  breakdown,
}: {
  title: string
  subtitle?: string
  percentage: number
  primaryLabel: string
  breakdown: { label: string; value: number; tone: PastelTone }[]
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(percentage)))
  const radius = 50
  const circumference = 2 * Math.PI * radius
  const strokeOffset = circumference - (clamped / 100) * circumference

  return (
    <section className="saas-card p-5 flex flex-col gap-4">
      <div>
        <h3 className="text-[15px] font-semibold text-slate-900">{title}</h3>
        {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
      </div>

      <div className="flex items-center justify-center py-1">
        <div className="relative w-32 h-32">
          <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
            <circle
              cx="60"
              cy="60"
              r={radius}
              fill="none"
              stroke="#EDF1F7"
              strokeWidth="9"
            />
            <circle
              cx="60"
              cy="60"
              r={radius}
              fill="none"
              stroke="#101F38"
              strokeWidth="9"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeOffset}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-2xl font-bold text-slate-900 tabular-nums">{clamped}%</span>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              {primaryLabel}
            </span>
          </div>
        </div>
      </div>

      <div className="space-y-3">
        {breakdown.map(item => {
          const pal = TONE_MAP[item.tone]
          const w = Math.max(0, Math.min(100, item.value))
          return (
            <div key={item.label} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700">{item.label}</span>
                <span className="font-semibold text-slate-900 tabular-nums">{w}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{ width: `${w}%`, backgroundColor: pal.fg }}
                />
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}

export function TableScroll({ children }: { children: ReactNode }) {
  return <div className="table-scroll-wrap">{children}</div>
}
