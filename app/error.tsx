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
    <div className="min-h-screen scopeos-glass-bg flex items-center justify-center p-5">
      <section className="glass-readable w-full max-w-[460px] rounded-[26px] p-8 text-center">
        <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-[#E8CDCD] bg-[#F9EFEF] text-[#7D2C2C]">
          <AlertTriangle size={22} strokeWidth={1.75} />
        </span>
        <h1 className="mt-5 text-[28px] font-semibold leading-tight tracking-[-0.025em] text-[#17171A]">
          Something went wrong
        </h1>
        <p className="mt-2.5 text-[15px] leading-relaxed text-[#77757D]">
          We encountered an unexpected issue while loading this page. Your institutional data has not been modified.
        </p>
        {error.digest && (
          <p className="mt-4 font-mono text-[12px] text-[#77757D] bg-[#EEEDEF] border border-white rounded-full py-1.5 px-3.5 inline-block">
            Ref: {error.digest}
          </p>
        )}
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#17171A] px-5 py-2.5 text-[14px] font-semibold text-white hover:bg-[#29292D] transition-colors"
          >
            <RotateCcw size={15} /> Try again
          </button>
          <Link
            href="/"
            className="rounded-full border border-white/90 bg-white/80 px-5 py-2.5 text-[14px] font-medium text-[#17171A] hover:bg-white transition-colors"
          >
            Go home
          </Link>
        </div>
      </section>
    </div>
  )
}
