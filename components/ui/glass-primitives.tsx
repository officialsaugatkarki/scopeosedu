'use client'

import type { ReactNode } from 'react'
import { AlertTriangle, RotateCcw, X } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * Primary translucent glass card matching ScopeOS Premium Glass Figma spec (05_Design_System.svg).
 * Use `readable` for dense tables, forms, financial ledgers, and long text blocks.
 */
export function GlassCard({
  children,
  variant = 'primary',
  className = '',
  as: Tag = 'div',
}: {
  children: ReactNode
  variant?: 'primary' | 'secondary' | 'readable' | 'dark'
  className?: string
  as?: 'div' | 'section' | 'article' | 'aside'
}) {
  const variantClass =
    variant === 'dark'
      ? 'glass-dark'
      : variant === 'secondary'
        ? 'glass-panel-soft'
        : variant === 'readable'
          ? 'glass-readable'
          : 'glass-panel'
  return <Tag className={cn(variantClass, className)}>{children}</Tag>
}

export function GlassPanel({
  title,
  subtitle,
  actions,
  children,
  variant = 'primary',
  className = '',
}: {
  title?: string
  subtitle?: string
  actions?: ReactNode
  children: ReactNode
  variant?: 'primary' | 'secondary' | 'readable'
  className?: string
}) {
  return (
    <GlassCard variant={variant} className={cn('p-5 sm:p-6', className)}>
      {(title || actions) && (
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div className="min-w-0">
            {title && (
              <h2 className="text-[18px] font-semibold tracking-[-0.02em] text-[#17171A] leading-snug">
                {title}
              </h2>
            )}
            {subtitle && <p className="text-[13px] text-[#77757D] mt-0.5">{subtitle}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
        </div>
      )}
      {children}
    </GlassCard>
  )
}

export function GlassBadge({
  children,
  tone = 'neutral',
  className = '',
}: {
  children: ReactNode
  tone?: 'neutral' | 'ink' | 'success' | 'warning' | 'danger'
  className?: string
}) {
  const cls =
    tone === 'ink'
      ? 'bg-[#17171A] text-white border-[#17171A]'
      : tone === 'success'
        ? 'bg-[#EFF5F1]/90 text-[#23533C] border-[#CDE0D4]'
        : tone === 'warning'
          ? 'bg-[#F8F4EB]/90 text-[#7A5416] border-[#E8DAC0]'
          : tone === 'danger'
            ? 'bg-[#F9EFEF]/90 text-[#7D2C2C] border-[#E8CDCD]'
            : 'bg-white/75 text-[#29292D] border-[#D9D7DC]/80'
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12px] font-medium whitespace-nowrap leading-tight',
        cls,
        className
      )}
    >
      {children}
    </span>
  )
}

export function GlassEmptyState({
  icon,
  title,
  description,
  action,
  className = '',
}: {
  icon?: ReactNode
  title: string
  description: string
  action?: ReactNode
  className?: string
}) {
  return (
    <GlassCard
      variant="secondary"
      className={cn('px-6 py-10 flex flex-col items-center justify-center text-center gap-3', className)}
    >
      {icon && (
        <span className="w-11 h-11 rounded-2xl bg-white/85 border border-white grid place-items-center text-[#29292D] shadow-xs">
          {icon}
        </span>
      )}
      <div className="max-w-md space-y-1">
        <h3 className="text-[17px] font-semibold tracking-[-0.015em] text-[#17171A]">{title}</h3>
        <p className="text-[14px] text-[#77757D] leading-relaxed">{description}</p>
      </div>
      {action && <div className="mt-1">{action}</div>}
    </GlassCard>
  )
}

export function GlassErrorState({
  title = 'Unable to load records',
  description = 'Please check your connection and try again. Existing data has not been modified.',
  onRetry,
  className = '',
}: {
  title?: string
  description?: string
  onRetry?: () => void
  className?: string
}) {
  return (
    <GlassCard
      variant="readable"
      className={cn('px-6 py-8 flex flex-col items-center justify-center text-center gap-3', className)}
    >
      <span className="w-11 h-11 rounded-2xl bg-[#F9EFEF] border border-[#E8CDCD] grid place-items-center text-[#7D2C2C]">
        <AlertTriangle size={19} strokeWidth={1.75} />
      </span>
      <div className="max-w-md space-y-1">
        <h3 className="text-[17px] font-semibold text-[#17171A]">{title}</h3>
        <p className="text-[14px] text-[#77757D] leading-relaxed">{description}</p>
      </div>
      {onRetry && (
        <button type="button" onClick={onRetry} className="outline-button mt-1">
          <RotateCcw size={14} /> Try again
        </button>
      )}
    </GlassCard>
  )
}

export function GlassConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  busy = false,
  onConfirm,
  onCancel,
}: {
  open: boolean
  title: string
  description: string
  confirmLabel?: string
  cancelLabel?: string
  destructive?: boolean
  busy?: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  if (!open) return null
  return (
    <div className="modal-backdrop" onClick={() => !busy && onCancel()}>
      <section
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="glass-confirm-title"
        className="glass-readable relative w-full max-w-[440px] rounded-[24px] p-6 sm:p-7 shadow-[0_24px_64px_rgba(23,23,26,0.18)]"
        onClick={e => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          aria-label="Close dialog"
          className="absolute right-4 top-4 w-8 h-8 rounded-full grid place-items-center text-[#77757D] hover:bg-[#EEEDEF] hover:text-[#17171A]"
        >
          <X size={16} />
        </button>
        <h2 id="glass-confirm-title" className="text-[20px] font-semibold tracking-[-0.02em] text-[#17171A]">
          {title}
        </h2>
        <p className="mt-2 text-[14px] leading-relaxed text-[#77757D]">{description}</p>
        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button type="button" className="outline-button" onClick={onCancel} disabled={busy}>
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={cn(
              'rounded-full px-5 py-2 text-[13.5px] font-semibold transition-colors disabled:opacity-60',
              destructive
                ? 'bg-[#7D2C2C] text-white hover:bg-[#662222]'
                : 'bg-[#17171A] text-white hover:bg-[#29292D]'
            )}
          >
            {busy ? 'Please wait…' : confirmLabel}
          </button>
        </div>
      </section>
    </div>
  )
}
