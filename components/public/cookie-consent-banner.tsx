'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Analytics } from '@vercel/analytics/react'
import { Cookie, Settings2, X } from 'lucide-react'

const STORAGE_KEY = 'scopeos_cookie_consent_v1'

export type CookieConsentState = {
  essential: true
  analytics: boolean
  decidedAt: string
}

export function CookieConsentManager() {
  const [mounted, setMounted] = useState(false)
  const [consent, setConsent] = useState<CookieConsentState | null>(null)
  const [bannerOpen, setBannerOpen] = useState(false)
  const [customizing, setCustomizing] = useState(false)
  const [analyticsDraft, setAnalyticsDraft] = useState(false)

  useEffect(() => {
    setMounted(true)
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as CookieConsentState
        if (typeof parsed.analytics === 'boolean') {
          setConsent({ essential: true, analytics: parsed.analytics, decidedAt: parsed.decidedAt })
          setAnalyticsDraft(parsed.analytics)
          return
        }
      }
    } catch {
      // Ignore storage access errors
    }
    setBannerOpen(true)
  }, [])

  useEffect(() => {
    const reopen = () => {
      setCustomizing(true)
      setBannerOpen(true)
    }
    window.addEventListener('scopeos:open-cookie-settings', reopen)
    return () => window.removeEventListener('scopeos:open-cookie-settings', reopen)
  }, [])

  function save(analytics: boolean) {
    const next: CookieConsentState = {
      essential: true,
      analytics,
      decidedAt: new Date().toISOString(),
    }
    setConsent(next)
    setAnalyticsDraft(analytics)
    setBannerOpen(false)
    setCustomizing(false)
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    } catch {
      // Ignore storage access errors
    }
  }

  return (
    <>
      {mounted && consent?.analytics ? <Analytics /> : null}
      {mounted && bannerOpen ? (
        <aside
          aria-label="Cookie preferences"
          className="fixed bottom-4 left-4 right-4 z-40 mx-auto max-w-[760px] rounded-2xl border border-[#cfd7e6] bg-white p-5 shadow-2xl"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#ecf2fa] text-[#1b365d]">
                <Cookie size={18} />
              </span>
              <div>
                <h2 className="text-[14.5px] font-bold text-[#101f38]">Cookie &amp; privacy preferences</h2>
                <p className="mt-1 text-[13px] leading-relaxed text-[#4c566a]">
                  ScopeOS uses essential cookies strictly required for authentication, session security,
                  and keeping you signed in. Optional aggregated analytics remain off unless you opt in.{' '}
                  <Link href="/legal/cookies" className="font-semibold text-[#1b365d] underline">
                    Read our Cookie Policy
                  </Link>
                  .
                </p>
              </div>
            </div>
            {consent ? (
              <button
                type="button"
                aria-label="Close cookie preferences"
                onClick={() => {
                  setBannerOpen(false)
                  setCustomizing(false)
                }}
                className="rounded-lg p-1.5 text-[#5f6b7e] hover:bg-[#f0f3f8]"
              >
                <X size={16} />
              </button>
            ) : null}
          </div>

          {customizing && (
            <div className="mt-4 space-y-2.5 rounded-xl border border-[#e7ecf3] bg-[#f8f9fc] p-3.5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[13px] font-semibold text-[#101f38]">Essential session cookies</p>
                  <p className="text-[12px] text-[#5f6b7e]">
                    Required for secure sign-in, session refresh, and CSRF protection. Always active.
                  </p>
                </div>
                <span className="rounded-full bg-[#e6ebf2] px-2.5 py-0.5 text-[11px] font-semibold text-[#1b365d]">
                  Always on
                </span>
              </div>
              <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-[#e7ecf3] pt-2.5">
                <div>
                  <p className="text-[13px] font-semibold text-[#101f38]">Aggregated usage analytics</p>
                  <p className="text-[12px] text-[#5f6b7e]">
                    Optional privacy-conscious page-view metrics via Vercel Analytics to improve site performance.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={analyticsDraft}
                  onChange={e => setAnalyticsDraft(e.target.checked)}
                  className="h-4 w-4 accent-[#1b365d]"
                />
              </label>
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
            {!customizing ? (
              <button
                type="button"
                onClick={() => setCustomizing(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#cfd7e6] bg-white px-3.5 py-2 text-[12.5px] font-semibold text-[#1b365d] hover:bg-[#f0f3f8]"
              >
                <Settings2 size={14} /> Manage preferences
              </button>
            ) : (
              <button
                type="button"
                onClick={() => save(analyticsDraft)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#cfd7e6] bg-white px-3.5 py-2 text-[12.5px] font-semibold text-[#1b365d] hover:bg-[#f0f3f8]"
              >
                Save preferences
              </button>
            )}
            <button
              type="button"
              onClick={() => save(false)}
              className="rounded-xl border border-[#cfd7e6] bg-white px-3.5 py-2 text-[12.5px] font-semibold text-[#101f38] hover:bg-[#f0f3f8]"
            >
              Essential only
            </button>
            <button
              type="button"
              onClick={() => save(true)}
              className="rounded-xl bg-[#101f38] px-3.5 py-2 text-[12.5px] font-semibold text-white hover:bg-[#1b365d]"
            >
              Accept analytics
            </button>
          </div>
        </aside>
      ) : null}
    </>
  )
}
