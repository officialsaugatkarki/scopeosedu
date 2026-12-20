export default function Loading() {
  return (
    <div
      className="min-h-screen bg-[#f6f7fa] flex items-center justify-center p-5"
      role="status"
      aria-live="polite"
      aria-label="Loading ScopeOS"
    >
      <div className="flex flex-col items-center gap-3">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#d6e5ff] border-t-[#101f38]" />
        <p className="text-[13px] font-medium text-[#5f6b7e]">Loading ScopeOS…</p>
      </div>
    </div>
  )
}
