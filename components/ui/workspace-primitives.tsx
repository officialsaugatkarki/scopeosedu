'use client'

import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'

export type PastelTone = 'blue' | 'lavender' | 'mint' | 'cream' | 'peach' | 'slate'

const TONE_MAP: Record<PastelTone, { bg: string; fg: string; border: string }> = {
  blue: { bg: 'rgba(255,255,255,0.78)', fg: '#29292D', border: 'rgba(217,215,220,0.9)' },
  lavender: { bg: 'rgba(238,237,239,0.85)', fg: '#29292D', border: 'rgba(217,215,220,0.8)' },
  mint: { bg: 'rgba(239,245,241,0.9)', fg: '#23533C', border: 'rgba(205,224,212,0.9)' },
  cream: { bg: 'rgba(248,244,235,0.9)', fg: '#7A5416', border: 'rgba(232,218,192,0.9)' },
  peach: { bg: 'rgba(249,239,239,0.9)', fg: '#7D2C2C', border: 'rgba(232,205,205,0.9)' },
  slate: { bg: 'rgba(243,242,243,0.88)', fg: '#29292D', border: 'rgba(255,255,255,0.9)' },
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
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="saas-page-title">{title}</h1>
          {badge}
        </div>
        {subtitle && <p className="saas-page-subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>}
    </header>
  )
}

/**
 * Obsidian high-contrast executive band (used sparingly per 05_Design_System.svg).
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
 * Single frosted glass inline KPI strip with hairline dividers.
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
            className={`hairline-stat-cell ${item.onClick ? 'cursor-pointer hover:bg-white/50 transition-colors' : ''}`}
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
  tone = 'slate',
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
      className={`glass-panel rounded-[20px] p-5 flex items-start justify-between gap-3 text-left transition-all ${
        onClick ? 'cursor-pointer hover:-translate-y-0.5 hover:bg-white/85' : ''
      }`}
    >
      <div className="min-w-0">
        <span className="text-[11.5px] font-semibold uppercase tracking-[0.09em] text-[#77757D] block">
          {label}
        </span>
        <strong className="mt-2 block text-[26px] font-semibold tracking-[-0.03em] text-[#17171A] tabular-nums leading-tight">
          {value}
        </strong>
        {hint && <span className="mt-1.5 block text-[13px] text-[#77757D] truncate">{hint}</span>}
      </div>
      {icon && (
        <span
          className="w-10 h-10 rounded-xl grid place-items-center shrink-0 border"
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
  tone = 'slate',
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
        {badge && <PastelBadge tone="slate">{badge}</PastelBadge>}
      </div>
      <div>
        <strong className="block text-[15px] font-semibold text-[#17171A]">{title}</strong>
        <span className="mt-0.5 block text-[13px] text-[#77757D]">{meta}</span>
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
                className={`px-2 py-0.5 rounded-full text-[11.5px] font-medium tabular-nums ${
                  isActive ? 'bg-[#17171A] text-white' : 'bg-[#EEEDEF] text-[#5D5B62]'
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
    <section className="glass-panel rounded-[22px] p-6 flex flex-col gap-5">
      <div>
        <h3 className="text-[17px] font-semibold tracking-[-0.015em] text-[#17171A]">{title}</h3>
        {subtitle && <p className="text-[13px] text-[#77757D] mt-0.5">{subtitle}</p>}
      </div>

      <div className="flex items-center justify-center py-1">
        <div className="relative w-36 h-36">
          <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
            <circle
              cx="60"
              cy="60"
              r={radius}
              fill="none"
              stroke="#E4E2E6"
              strokeWidth="12"
            />
            <circle
              cx="60"
              cy="60"
              r={radius}
              fill="none"
              stroke="#29292D"
              strokeWidth="12"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeOffset}
              style={{ transition: 'stroke-dashoffset 0.55s cubic-bezier(0.22, 1, 0.36, 1)' }}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-[24px] font-semibold tracking-[-0.02em] text-[#17171A] tabular-nums leading-none">
              {clamped}%
            </span>
            <span className="text-[11px] font-medium text-[#77757D] mt-1">
              {primaryLabel}
            </span>
          </div>
        </div>
      </div>

      <div className="space-y-3 pt-3 border-t border-[#DEDDE0]/70">
        {breakdown.map(item => {
          const barColor =
            item.tone === 'mint'
              ? '#38383D'
              : item.tone === 'cream'
                ? '#8F8D96'
                : item.tone === 'peach'
                  ? '#B5B3BA'
                  : '#5D5B62'
          const w = Math.max(0, Math.min(100, item.value))
          return (
            <div key={item.label} className="space-y-1.5">
              <div className="flex items-center justify-between text-[13px]">
                <span className="text-[#5D5B62] flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: barColor }} />
                  {item.label}
                </span>
                <span className="font-semibold text-[#17171A] tabular-nums">{w}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-[#E4E2E6] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{ width: `${w}%`, backgroundColor: barColor }}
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
