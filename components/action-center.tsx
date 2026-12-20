'use client'

import { useState } from 'react'
import { ArrowRight, CheckCircle2, Clock, Download, Filter } from 'lucide-react'
import type { ActionCenterItem } from '@/lib/action-center'
import { EmptyStateIllustration, ModuleIcon, PriorityIndicator } from '@/components/ui/visual-system'

export function ActionCenterPanel({
  items,
  onNavigate,
  title = 'Action Center',
  subtitle = 'Live institutional items requiring your review or action',
}: {
  items: ActionCenterItem[]
  onNavigate: (moduleName: string) => void
  title?: string
  subtitle?: string
}) {
  const [filter, setFilter] = useState<'active' | 'urgent' | 'completed'>('active')

  const activeItems = items.filter(i => i.status === 'overdue' || i.status === 'pending')
  const urgentItems = activeItems.filter(i => i.status === 'overdue' || i.priority === 'urgent')
  const completedItems = items.filter(i => i.status === 'completed')

  const displayed =
    filter === 'active' ? activeItems : filter === 'urgent' ? urgentItems : completedItems

  return (
    <section className="bg-white border border-[#E6EBF2] rounded-2xl p-5 flex flex-col gap-4" aria-label="Role Action Center">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-[16px] font-bold text-slate-900">{title}</h2>
            <span className={`pastel-badge ${urgentItems.length > 0 ? 'pastel-badge-peach' : 'pastel-badge-blue'}`}>
              {activeItems.length} open{urgentItems.length > 0 ? ` · ${urgentItems.length} urgent` : ''}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 bg-slate-100/80 p-1 rounded-xl" role="tablist">
          {[
            { id: 'active' as const, label: 'Pending', count: activeItems.length },
            { id: 'urgent' as const, label: 'Overdue / Urgent', count: urgentItems.length },
            { id: 'completed' as const, label: 'Completed', count: completedItems.length },
          ].map(tab => {
            const isSel = filter === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSel}
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all inline-flex items-center gap-1.5 ${
                  isSel ? 'bg-[#101F38] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>{tab.label}</span>
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] tabular-nums ${isSel ? 'bg-white/20 text-white' : 'bg-white text-slate-700'}`}>
                  {tab.count}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {displayed.length === 0 ? (
        <EmptyStateIllustration
          scene={filter === 'completed' ? 'academics' : 'general'}
          title={
            filter === 'active'
              ? 'All caught up — zero pending action items'
              : filter === 'urgent'
                ? 'No overdue or urgent alerts right now'
                : 'No completed workflow history recorded yet'
          }
          description="Action Center updates automatically as assignments, attendance registers, admissions, fees, and library records change in PostgreSQL."
          action={
            filter !== 'active' && activeItems.length > 0 ? (
              <button type="button" className="outline-button" onClick={() => setFilter('active')}>
                <Filter size={13} /> View {activeItems.length} pending items
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="divide-y divide-slate-100">
          {displayed.slice(0, 8).map(item => (
            <div
              key={item.id}
              className="py-3 first:pt-1 last:pb-1 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3"
            >
              <div className="flex items-start gap-3 min-w-0 flex-1">
                <ModuleIcon module={item.targetModule} size={16} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong className="text-[13.5px] font-semibold text-slate-900">{item.title}</strong>
                    <PriorityIndicator priority={item.priority} />
                    {item.status === 'overdue' && (
                      <span className="pastel-badge pastel-badge-peach">Overdue</span>
                    )}
                    {item.status === 'completed' && (
                      <span className="pastel-badge pastel-badge-mint">
                        <CheckCircle2 size={11} /> Completed
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5 leading-snug">{item.description}</p>
                  <div className="flex flex-wrap items-center gap-3 mt-1.5 text-[11px] text-slate-400">
                    <span className="font-semibold text-slate-500">{item.targetModule}</span>
                    <span>·</span>
                    <span>{item.entityLabel}</span>
                    {item.deadline && (
                      <>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 font-mono">
                          <Clock size={11} /> {item.deadline}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="shrink-0">
                {item.href ? (
                  <a
                    href={item.href}
                    className="outline-button"
                    style={{ padding: '6px 12px', fontSize: 12 }}
                  >
                    <Download size={12.5} /> {item.actionLabel}
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => onNavigate(item.targetModule)}
                    className={item.status === 'completed' ? 'outline-button' : 'primary-button'}
                    style={{ padding: '6px 13px', fontSize: 12 }}
                  >
                    {item.actionLabel} <ArrowRight size={12.5} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
