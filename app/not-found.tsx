import Link from 'next/link'

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#f6f7fa] flex items-center justify-center p-5">
      <section className="w-full max-w-[440px] rounded-2xl border border-[#dfe5ef] bg-white p-8 text-center shadow-sm">
        <p className="font-mono text-[12px] font-semibold tracking-widest text-[#355d91] uppercase">
          404 · Not Found
        </p>
        <h1 className="mt-2 text-[24px] font-bold tracking-[-0.02em] text-[#101f38]">
          Page not found
        </h1>
        <p className="mt-2 text-[14px] leading-relaxed text-[#4c566a]">
          The page you requested does not exist or may have been moved.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex items-center justify-center rounded-xl bg-[#101f38] px-5 py-2.5 text-[13.5px] font-semibold text-white hover:bg-[#1b365d]"
        >
          Return to ScopeOS
        </Link>
      </section>
    </div>
  )
}
