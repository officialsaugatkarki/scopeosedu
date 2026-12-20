import { DashboardSkeleton, Skeleton } from '@/components/ui/skeleton'

export default function Loading() {
  return (
    <div
      className="min-h-screen scopeos-glass-bg flex gap-3 p-3"
      role="status"
      aria-live="polite"
      aria-label="Loading ScopeOS"
    >
      <aside className="hidden lg:flex w-[240px] shrink-0 flex-col gap-5 glass-panel rounded-[24px] p-4">
        <div className="flex items-center gap-2.5 px-1">
          <Skeleton className="h-8 w-8 rounded-xl" />
          <Skeleton className="h-4 w-24 rounded-md" />
        </div>
        <div className="space-y-2.5 pt-2">
          <Skeleton className="h-2.5 w-20 rounded-full" />
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-9 w-full rounded-xl" />
          ))}
        </div>
      </aside>
      <div className="flex-1 min-w-0 flex flex-col gap-4">
        <header className="h-[64px] glass-panel rounded-[20px] px-6 flex items-center justify-between">
          <Skeleton className="h-4 w-48 rounded-md" />
          <div className="flex items-center gap-2.5">
            <Skeleton className="h-9 w-52 rounded-full hidden sm:block" />
            <Skeleton className="h-9 w-9 rounded-full" />
            <Skeleton className="h-9 w-9 rounded-full" />
          </div>
        </header>
        <main className="flex-1 p-2 sm:p-4 max-w-[1440px] w-full mx-auto">
          <DashboardSkeleton />
        </main>
      </div>
    </div>
  )
}
