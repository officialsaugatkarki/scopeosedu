import Link from 'next/link'
import { ArrowLeft, ShieldCheck } from 'lucide-react'
import { ScopeOsLogo } from '@/components/public/scopeos-logo'

export function LegalPageShell({
  eyebrow,
  title,
  summary,
  lastUpdated = 'December 20, 2026',
  children,
}: {
  eyebrow: string
  title: string
  summary: string
  lastUpdated?: string
  children: React.ReactNode
}) {
  return (
    <div className="min-h-screen bg-[#f6f7fa] text-[#161b26]">
      <header className="sticky top-0 z-30 border-b border-[#e6ebf2] bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-5">
          <Link href="/" className="focus-visible:outline-2 focus-visible:outline-[#254879]">
            <ScopeOsLogo />
          </Link>
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#cfd7e6] bg-white px-3.5 py-2 text-[13px] font-semibold text-[#101f38] hover:bg-[#f0f3f8]"
            >
              <ArrowLeft size={14} /> Back to home
            </Link>
          </div>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-4xl px-5 py-12">
        <div className="rounded-2xl border border-[#e6ebf2] bg-white p-7 sm:p-10 shadow-sm">
          <p className="text-[11px] font-bold tracking-[0.1em] text-[#355d91] uppercase">{eyebrow}</p>
          <h1 className="mt-2 text-[30px] sm:text-[34px] font-bold leading-tight tracking-[-0.025em] text-[#101f38]">
            {title}
          </h1>
          <p className="mt-3 text-[15px] leading-relaxed text-[#4c566a]">{summary}</p>

          <div className="mt-5 flex flex-wrap items-center gap-3 border-b border-[#e7ecf3] pb-6 text-[12.5px] text-[#5f6b7e]">
            <span>Last updated: <strong className="text-[#101f38]">{lastUpdated}</strong></span>
            <span aria-hidden="true">·</span>
            <span>Operator: <strong className="text-[#101f38]">ScopeOS</strong> (scopeos.com.np)</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 text-[#254879]">
              <ShieldCheck size={13} /> Jurisdiction review recommended prior to live commercial rollout
            </span>
          </div>

          <article className="mt-7 space-y-7 text-[14.5px] leading-[1.7] text-[#2d3748] [&_h2]:text-[19px] [&_h2]:font-bold [&_h2]:tracking-[-0.015em] [&_h2]:text-[#101f38] [&_h2]:mb-2 [&_h3]:text-[15.5px] [&_h3]:font-semibold [&_h3]:text-[#101f38] [&_h3]:mb-1.5 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1.5 [&_a]:text-[#1b365d] [&_a]:underline [&_a]:font-medium">
            {children}
          </article>
        </div>

        <footer className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-[#e6ebf2] pt-6 text-[12.5px] text-[#5f6b7e]">
          <p>© {new Date().getFullYear()} ScopeOS · Education Management Platform</p>
          <nav aria-label="Legal navigation" className="flex flex-wrap gap-x-4 gap-y-2">
            <Link href="/legal/privacy" className="hover:text-[#101f38] hover:underline">Privacy</Link>
            <Link href="/legal/terms" className="hover:text-[#101f38] hover:underline">Terms</Link>
            <Link href="/legal/cookies" className="hover:text-[#101f38] hover:underline">Cookies</Link>
            <Link href="/legal/refund" className="hover:text-[#101f38] hover:underline">Refunds</Link>
            <Link href="/legal/accessibility" className="hover:text-[#101f38] hover:underline">Accessibility</Link>
            <Link href="/data-request" className="hover:text-[#101f38] hover:underline">Data Request</Link>
            <Link href="/unsubscribe" className="hover:text-[#101f38] hover:underline">Unsubscribe</Link>
          </nav>
        </footer>
      </main>
    </div>
  )
}
