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
          className="fixed bottom-4 left-4 right-4 z-40 mx-auto max-w-[760px] glass-readable rounded-[22px] p-5"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white bg-[#EEEDEF] text-[#17171A]">
                <Cookie size={15} strokeWidth={1.6} />
              </span>
              <div>
                <h2 className="text-[13.5px] font-semibold text-[#17171A]">Cookie &amp; privacy preferences</h2>
                <p className="mt-1 text-[12.5px] leading-relaxed text-[#77757D]">
                  ScopeOS uses essential cookies strictly required for authentication and session security. Optional aggregated analytics remain off unless you opt in.{' '}
                  <Link href="/legal/cookies" className="font-medium text-[#17171A] underline">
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
                className="rounded-md p-1.5 text-[#77757D] hover:bg-[#F3F1EC]"
              >
                <X size={15} />
              </button>
            ) : null}
          </div>

          {customizing && (
            <div className="mt-4 space-y-2.5 rounded-lg border border-[#E9E7E1] bg-[#FBFAF8] p-3.5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[12.5px] font-medium text-[#17171A]">Essential session cookies</p>
                  <p className="text-[11.5px] text-[#77757D]">
                    Required for secure sign-in, session refresh, and CSRF protection.
                  </p>
                </div>
                <span className="rounded bg-[#F3F1EC] px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-[#373737]">
                  Always on
                </span>
              </div>
              <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-[#E9E7E1] pt-2.5">
                <div>
                  <p className="text-[12.5px] font-medium text-[#17171A]">Aggregated usage analytics</p>
                  <p className="text-[11.5px] text-[#77757D]">
                    Optional privacy-conscious page-view metrics via Vercel Analytics.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={analyticsDraft}
                  onChange={e => setAnalyticsDraft(e.target.checked)}
                  className="h-4 w-4 accent-[#17171A]"
                />
              </label>
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
            {!customizing ? (
              <button
                type="button"
                onClick={() => setCustomizing(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E9E7E1] bg-white px-3 py-1.5 text-[12px] font-medium text-[#373737] hover:bg-[#F3F1EC]"
              >
                <Settings2 size={13} /> Manage preferences
              </button>
            ) : (
              <button
                type="button"
                onClick={() => save(analyticsDraft)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E9E7E1] bg-white px-3 py-1.5 text-[12px] font-medium text-[#373737] hover:bg-[#F3F1EC]"
              >
                Save preferences
              </button>
            )}
            <button
              type="button"
              onClick={() => save(false)}
              className="rounded-lg border border-[#E9E7E1] bg-white px-3 py-1.5 text-[12px] font-medium text-[#17171A] hover:bg-[#F3F1EC]"
            >
              Essential only
            </button>
            <button
              type="button"
              onClick={() => save(true)}
              className="rounded-full bg-[#17171A] px-3.5 py-1.5 text-[12px] font-medium text-white hover:bg-[#29292D]"
            >
              Accept analytics
            </button>
          </div>
        </aside>
      ) : null}
    </>
  )
}
