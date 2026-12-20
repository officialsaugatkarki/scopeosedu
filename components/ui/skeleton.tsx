'use client'

import { cn } from '@/lib/utils'

export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden="true" className={cn('scopeos-skeleton block', className)} />
}

export function PageHeaderSkeleton() {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 pb-3">
      <div className="space-y-2.5">
        <Skeleton className="h-3 w-40 rounded-full" />
        <Skeleton className="h-9 w-72 max-w-full rounded-xl" />
        <Skeleton className="h-4 w-96 max-w-full rounded-lg" />
      </div>
      <div className="flex items-center gap-2.5">
        <Skeleton className="h-10 w-32 rounded-full" />
        <Skeleton className="h-10 w-36 rounded-full" />
      </div>
    </div>
  )
}

export function StatStripSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="glass-panel rounded-[20px] p-5 space-y-3">
          <Skeleton className="h-3 w-28 rounded-full" />
          <Skeleton className="h-8 w-32 rounded-lg" />
          <Skeleton className="h-3.5 w-36 rounded-md" />
        </div>
      ))}
    </div>
  )
}

export function TableSkeleton({ rows = 6, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="glass-readable rounded-[22px] overflow-hidden" aria-busy="true" aria-label="Loading records">
      <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[#DEDDE0]/70">
        <Skeleton className="h-9 w-60 rounded-full" />
        <div className="flex items-center gap-2">
          <Skeleton className="h-9 w-24 rounded-full" />
          <Skeleton className="h-9 w-28 rounded-full" />
        </div>
      </div>
      <div className="divide-y divide-[#DEDDE0]/55">
        {Array.from({ length: rows }).map((_, rIdx) => (
          <div
            key={rIdx}
            className="grid gap-4 px-5 py-4 items-center"
            style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: cols }).map((_, cIdx) => (
              <Skeleton
                key={cIdx}
                className={cn(
                  'h-4 rounded-md',
                  cIdx === 0 ? 'w-4/5' : cIdx === cols - 1 ? 'w-20 ml-auto' : 'w-3/5'
                )}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

export function ConversationSkeleton({ items = 4 }: { items?: number }) {
  return (
    <div className="divide-y divide-[#DEDDE0]/55" aria-busy="true" aria-label="Loading conversations">
      {Array.from({ length: items }).map((_, idx) => (
        <div key={idx} className="flex items-start gap-3 px-4 py-4">
          <Skeleton className="h-10 w-10 rounded-full shrink-0" />
          <div className="flex-1 min-w-0 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Skeleton className="h-3.5 w-36 rounded-md" />
              <Skeleton className="h-3 w-12 rounded-md" />
            </div>
            <Skeleton className="h-3.5 w-4/5 rounded-md" />
          </div>
        </div>
      ))}
    </div>
  )
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading dashboard">
      <PageHeaderSkeleton />
      <StatStripSkeleton count={4} />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 glass-panel rounded-[22px] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <Skeleton className="h-5 w-44 rounded-md" />
            <Skeleton className="h-8 w-28 rounded-full" />
          </div>
          <Skeleton className="h-56 w-full rounded-2xl" />
        </div>
        <div className="lg:col-span-4 glass-panel rounded-[22px] p-6 space-y-4">
          <Skeleton className="h-5 w-40 rounded-md" />
          <div className="space-y-3">
            <Skeleton className="h-14 w-full rounded-2xl" />
            <Skeleton className="h-14 w-full rounded-2xl" />
            <Skeleton className="h-14 w-full rounded-2xl" />
            <Skeleton className="h-14 w-full rounded-2xl" />
          </div>
        </div>
      </div>
    </div>
  )
}
