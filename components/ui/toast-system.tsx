'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react'

export type ToastTone = 'success' | 'error' | 'warning' | 'info'

export type ToastItem = {
  id: string
  message: string
  tone: ToastTone
  durationMs: number
  exiting?: boolean
}

type ToastContextValue = {
  showToast: (message: string, tone?: ToastTone, durationMs?: number) => void
  dismissToast: (id: string) => void
}

const ToastContext = createContext<ToastContextValue>({
  showToast: () => {},
  dismissToast: () => {},
})

export const DEFAULT_TOAST_DURATION_MS: Record<ToastTone, number> = {
  success: 2500,
  info: 2500,
  warning: 2800,
  error: 3000,
}

/** Clamp every transient toast strictly within 1000ms–3000ms per ScopeOS UX policy. */
export function clampToastDuration(durationMs?: number, tone: ToastTone = 'info'): number {
  const base = durationMs ?? DEFAULT_TOAST_DURATION_MS[tone]
  return Math.max(1000, Math.min(3000, Math.round(base)))
}

export function useToast() {
  return useContext(ToastContext)
}

/** Automatically clears a transient React state message after 1–3 seconds. */
export function useAutoDismiss(
  value: string | null | undefined,
  clear: () => void,
  tone: ToastTone = 'success',
  durationMs?: number
) {
  const clearRef = useRef(clear)
  clearRef.current = clear

  useEffect(() => {
    if (!value) return
    const ms = clampToastDuration(durationMs, tone)
    const timer = window.setTimeout(() => {
      clearRef.current()
    }, ms)
    return () => window.clearTimeout(timer)
  }, [value, tone, durationMs])
}

/** Global helper usable outside components (dispatches a custom window event consumed by ToastProvider). */
export function emitGlobalToast(message: string, tone: ToastTone = 'info', durationMs?: number) {
  if (typeof window === 'undefined' || !message.trim()) return
  window.dispatchEvent(
    new CustomEvent('scopeos:toast', {
      detail: { message: message.trim(), tone, durationMs },
    })
  )
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const timersRef = useRef<Map<string, number>>(new Map())

  const dismissToast = useCallback((id: string) => {
    const existingTimer = timersRef.current.get(id)
    if (existingTimer) {
      window.clearTimeout(existingTimer)
      timersRef.current.delete(id)
    }
    setToasts(prev => prev.map(t => (t.id === id ? { ...t, exiting: true } : t)))
    window.setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id))
    }, 220)
  }, [])

  const showToast = useCallback(
    (message: string, tone: ToastTone = 'info', durationMs?: number) => {
      const clean = message.trim()
      if (!clean) return
      const clamped = clampToastDuration(durationMs, tone)
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`

      setToasts(prev => {
        // Deduplicate identical active message to prevent stacking spam
        const filtered = prev.filter(t => !(t.message === clean && t.tone === tone && !t.exiting))
        return [...filtered.slice(-3), { id, message: clean, tone, durationMs: clamped }]
      })

      const timer = window.setTimeout(() => {
        dismissToast(id)
      }, clamped)
      timersRef.current.set(id, timer)
    },
    [dismissToast]
  )

  // Listen for imperative global toast events
  useEffect(() => {
    const onToast = (ev: Event) => {
      const custom = ev as CustomEvent<{ message?: string; tone?: ToastTone; durationMs?: number }>
      if (custom.detail?.message) {
        showToast(custom.detail.message, custom.detail.tone ?? 'info', custom.detail.durationMs)
      }
    }
    window.addEventListener('scopeos:toast', onToast)
    return () => window.removeEventListener('scopeos:toast', onToast)
  }, [showToast])

  // Root-cause safety net: ensure NO transient `.admission-message` or `.form-error` banner
  // (unless explicitly marked `data-persistent="true"`) ever stays stuck permanently on screen.
  useEffect(() => {
    const seen = new WeakMap<HTMLElement, { text: string; timer: number; hideTimer?: number }>()

    const scheduleAutoHide = (el: HTMLElement) => {
      if (el.dataset.persistent === 'true') return
      const text = (el.textContent || '').trim()
      if (!text) return
      const prev = seen.get(el)
      if (prev && prev.text === text) return

      if (prev) {
        window.clearTimeout(prev.timer)
        if (prev.hideTimer) window.clearTimeout(prev.hideTimer)
      }

      const isError = el.classList.contains('form-error')
      const duration = clampToastDuration(undefined, isError ? 'error' : 'success')
      el.classList.remove('scopeos-banner-exiting', 'scopeos-banner-hidden')

      const timer = window.setTimeout(() => {
        el.classList.add('scopeos-banner-exiting')
        const hideTimer = window.setTimeout(() => {
          el.classList.add('scopeos-banner-hidden')
        }, 220)
        const cur = seen.get(el)
        if (cur) seen.set(el, { ...cur, hideTimer })
      }, duration)

      seen.set(el, { text, timer })
    }

    const scan = (root: ParentNode) => {
      root.querySelectorAll<HTMLElement>('.admission-message, .form-error').forEach(scheduleAutoHide)
    }

    scan(document)

    const observer = new MutationObserver(mutations => {
      for (const m of mutations) {
        if (m.type === 'characterData' && m.target.parentElement) {
          const parent = m.target.parentElement.closest<HTMLElement>('.admission-message, .form-error')
          if (parent) scheduleAutoHide(parent)
        }
        for (const node of m.addedNodes) {
          if (!(node instanceof HTMLElement)) continue
          if (node.matches('.admission-message, .form-error')) scheduleAutoHide(node)
          else scan(node)
        }
      }
    })

    observer.observe(document.body, { childList: true, subtree: true, characterData: true })

    return () => {
      observer.disconnect()
      for (const timer of timersRef.current.values()) window.clearTimeout(timer)
      timersRef.current.clear()
    }
  }, [])

  return (
    <ToastContext.Provider value={{ showToast, dismissToast }}>
      {children}
      {toasts.length > 0 && (
        <div className="scopeos-toast-stack" aria-live="polite" aria-atomic="false">
          {toasts.map(toast => {
            const Icon =
              toast.tone === 'success'
                ? CheckCircle2
                : toast.tone === 'error'
                  ? XCircle
                  : toast.tone === 'warning'
                    ? AlertTriangle
                    : Info
            return (
              <div
                key={toast.id}
                role={toast.tone === 'error' ? 'alert' : 'status'}
                className={`scopeos-toast scopeos-toast-${toast.tone} ${toast.exiting ? 'exiting' : ''}`}
              >
                <Icon size={16} className="shrink-0 mt-0.5" />
                <span className="flex-1 text-[13px] font-medium leading-snug">{toast.message}</span>
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  className="opacity-70 hover:opacity-100 p-0.5 rounded"
                  aria-label="Dismiss notification"
                >
                  <X size={14} />
                </button>
              </div>
            )
          })}
        </div>
      )}
    </ToastContext.Provider>
  )
}
