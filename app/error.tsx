'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { AlertTriangle, RotateCcw } from 'lucide-react'

export default function RouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error('[ScopeOS error boundary]', error.digest ?? 'no-digest')
  }, [error])

  return (
    <div className="min-h-screen bg-[#f6f7fa] flex items-center justify-center p-5">
      <section className="w-full max-w-[460px] rounded-2xl border border-[#dfe5ef] bg-white p-7 text-center shadow-sm">
        <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-xl bg-[#fff1ee] text-[#b91c1c]">
          <AlertTriangle size={22} />
        </span>
        <h1 className="mt-4 text-[22px] font-bold tracking-[-0.02em] text-[#101f38]">
          Something went wrong
        </h1>
        <p className="mt-2 text-[14px] leading-relaxed text-[#4c566a]">
          We encountered an unexpected issue while loading this page. Your data has not been
          modified.
        </p>
        {error.digest && (
          <p className="mt-3 font-mono text-[11.5px] text-[#687385]">
            Reference: {error.digest}
          </p>
        )}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={reset}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#101f38] px-4 py-2.5 text-[13.5px] font-semibold text-white hover:bg-[#1b365d]"
          >
            <RotateCcw size={14} /> Try again
          </button>
          <Link
            href="/"
            className="rounded-xl border border-[#cfd7e6] bg-white px-4 py-2.5 text-[13.5px] font-semibold text-[#101f38] hover:bg-[#f0f3f8]"
          >
            Go home
          </Link>
        </div>
      </section>
    </div>
  )
}
