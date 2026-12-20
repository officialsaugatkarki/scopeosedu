'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, ArrowRight, CalendarDays, Clock3, Plus, Trash2, X } from 'lucide-react'
import { createTimetableEvent, deleteTimetableEvent } from '@/app/timetable-actions'
import { hasPermission } from '@/lib/rbac-shared'
import { PageHeader, PastelBadge } from '@/components/ui/workspace-primitives'
import { useAutoDismiss } from '@/components/ui/toast-system'

export type TimetableEvent = {
  id: string
  program: string
  subject: string
  room: string | null
  teacher: string | null
  event_date: string
  starts_at: string
  ends_at: string
  event_type: 'class' | 'lab' | 'exam' | 'break' | 'meeting'
}

type Props = {
  email: string | null
  institutionId: string | null
  role: string | null
  events: TimetableEvent[]
  classes?: { id: string; name: string }[]
  sections?: { id: string; class_id: string; code: string }[]
  subjects?: { id: string; code: string; name: string }[]
  teachers?: { id: string; full_name: string }[]
  loadError: boolean
  onSignIn: () => void
  onBack: () => void
}

const weekStartFor = (date: Date) => {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7))
  return start
}
const localDate = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const clock = (time: string) => time.slice(0, 5)

export function TimetableWorkspace({
  email,
  institutionId,
  role,
  events,
  classes = [],
  sections = [],
  subjects: subjectCatalog = [],
  teachers = [],
  loadError,
  onSignIn,
  onBack,
}: Props) {
  const router = useRouter()
  const [weekStart, setWeekStart] = useState(() => weekStartFor(new Date()))
  const [subject, setSubject] = useState('All')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  useAutoDismiss(message, () => setMessage(''))
  const canManage = Boolean(email && institutionId && hasPermission(role, 'timetable.manage'))
  const canView = Boolean(email && institutionId && (canManage || hasPermission(role, 'timetable.read')))

  const days = useMemo(
    () =>
      Array.from({ length: 7 }, (_, index) => {
        const date = new Date(weekStart)
        date.setDate(date.getDate() + index)
        return date
      }),
    [weekStart]
  )

  const weekEvents = events.filter(event => {
    const inWeek = event.event_date >= localDate(days[0]) && event.event_date <= localDate(days[6])
    return inWeek && (subject === 'All' || event.subject === subject)
  })
  const subjects = ['All', ...new Set(events.map(event => event.subject))].slice(0, 6)
  const weekLabel =
    days[0].getMonth() === days[6].getMonth()
      ? `${days[0].toLocaleDateString('en', { month: 'long' })} ${days[0].getDate()}–${days[6].getDate()}, ${days[6].getFullYear()}`
      : `${days[0].toLocaleDateString('en', { month: 'short', day: 'numeric' })} – ${days[6].toLocaleDateString('en', { month: 'short', day: 'numeric', year: 'numeric' })}`

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!institutionId || busy) return
    setBusy(true)
    setMessage('')
    try {
      const result = await createTimetableEvent(institutionId, new FormData(event.currentTarget))
      if (result.error) setMessage(result.error)
      else {
        setMessage('Class added to the timetable.')
        setDialogOpen(false)
        router.refresh()
      }
    } catch {
      setMessage('The event could not be saved. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeader
        breadcrumbs={['Academics', 'Timetable & Schedule']}
        title="Schedule & Conflict Guard"
        subtitle="Plan classes, labs, exams, and institutional activities across the week with automatic clash detection."
        badge={<PastelBadge tone="blue">Weekly Timetable</PastelBadge>}
        actions={
          canManage && !loadError ? (
            <button
              type="button"
              className="primary-button"
              onClick={() => {
                setMessage('')
                setDialogOpen(true)
              }}
            >
              <Plus size={15} /> Add event
            </button>
          ) : (
            <button type="button" className="outline-button" onClick={onBack}>
              Back to overview
            </button>
          )
        }
      />

      {!canView ? (
        <section className="module-empty panel">
          <span className="module-icon">
            <CalendarDays size={22} />
          </span>
          <h2>{email ? 'Schedule access is unavailable' : 'Sign in to view the schedule'}</h2>
          <p>Schedule records are available to authorized institution members.</p>
          {!email && (
            <button type="button" className="primary-button" onClick={onSignIn}>
              Sign in <ArrowRight size={15} />
            </button>
          )}
        </section>
      ) : loadError ? (
        <div className="empty-row panel" role="alert">
          The schedule could not be loaded. Refresh the page to try again.
        </div>
      ) : (
        <section className="panel schedule-panel">
          <div className="schedule-toolbar">
            <div className="schedule-month">
              <CalendarDays size={18} />
              <strong>{weekLabel}</strong>
            </div>
            <div className="schedule-controls">
              <button
                type="button"
                className="calendar-nav"
                aria-label="Previous week"
                onClick={() =>
                  setWeekStart(date => {
                    const next = new Date(date)
                    next.setDate(next.getDate() - 7)
                    return next
                  })
                }
              >
                <ArrowLeft size={14} />
              </button>
              <button
                type="button"
                className="outline-button schedule-today"
                onClick={() => setWeekStart(weekStartFor(new Date()))}
              >
                This week
              </button>
              <button
                type="button"
                className="calendar-nav"
                aria-label="Next week"
                onClick={() =>
                  setWeekStart(date => {
                    const next = new Date(date)
                    next.setDate(next.getDate() + 7)
                    return next
                  })
                }
              >
                <ArrowRight size={14} />
              </button>
            </div>
          </div>

          <div className="schedule-filters" role="group" aria-label="Filter schedule by subject">
            {subjects.map(item => (
              <button
                type="button"
                key={item}
                className={`schedule-filter ${subject === item ? 'selected' : ''}`}
                aria-pressed={subject === item}
                onClick={() => setSubject(item)}
              >
                {item}
              </button>
            ))}
          </div>

          {message && !dialogOpen && (
            <p className="admission-message" style={{ margin: '0 20px 14px' }} role="status">
              {message}
            </p>
          )}

          <div className="schedule-scroll">
            <div className="schedule-grid">
              <div className="schedule-time-head" aria-hidden="true" />
              {days.map(day => (
                <div
                  className={`schedule-day-head ${localDate(day) === localDate(new Date()) ? 'today' : ''}`}
                  key={localDate(day)}
                >
                  <span>{day.toLocaleDateString('en', { weekday: 'short' })}</span>
                  <strong>{day.getDate()}</strong>
                </div>
              ))}

              <div className="schedule-time-column">
                {['08:00', '10:00', '12:00', '14:00', '16:00'].map(time => (
                  <span key={time}>{time}</span>
                ))}
              </div>

              {days.map((day, dayIndex) => {
                const dayEvents = weekEvents
                  .filter(event => event.event_date === localDate(day))
                  .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
                return (
                  <div className="schedule-day-column" key={localDate(day)}>
                    {dayEvents.map((event, eventIndex) => (
                      <article
                        className={`schedule-event event-tone-${(dayIndex + eventIndex) % 3}`}
                        key={event.id}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                          <strong>{event.subject}</strong>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span style={{ fontSize: 9.5, textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 700 }}>
                              {event.event_type}
                            </span>
                            {canManage && (
                              <button
                                type="button"
                                aria-label={`Remove ${event.subject}`}
                                onClick={() => deleteTimetableEvent(institutionId!, event.id).then(() => router.refresh())}
                                style={{ background: 'transparent', border: 0, padding: 0, color: 'inherit', opacity: 0.7 }}
                              >
                                <Trash2 size={11} />
                              </button>
                            )}
                          </div>
                        </div>
                        <span>{event.program}</span>
                        <small className="mono">
                          <Clock3 size={11} />
                          {clock(event.starts_at)}–{clock(event.ends_at)}
                        </small>
                        {(event.room || event.teacher) && (
                          <small>{[event.room, event.teacher].filter(Boolean).join(' · ')}</small>
                        )}
                      </article>
                    ))}
                    {dayEvents.length === 0 && <span className="schedule-empty">—</span>}
                  </div>
                )
              })}
            </div>
          </div>

          {weekEvents.length === 0 && (
            <div className="schedule-empty-note">
              No events for this week yet. Add a class to get started.
            </div>
          )}
        </section>
      )}

      {dialogOpen && canManage && (
        <div className="modal-backdrop" onClick={() => !busy && setDialogOpen(false)}>
          <section
            className="admission-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="schedule-dialog-title"
            onClick={event => event.stopPropagation()}
          >
            <button
              type="button"
              className="icon-button close"
              onClick={() => setDialogOpen(false)}
              aria-label="Close form"
              disabled={busy}
            >
              <X size={18} />
            </button>
            <p className="eyebrow">CLASS SCHEDULE</p>
            <h2 id="schedule-dialog-title">Add an event</h2>
            <p className="login-copy">Create a timetable entry for your institution.</p>
            <form onSubmit={submit} className="admission-form">
              <div className="admission-fields">
                <label>
                  Program
                  <input name="program" required maxLength={120} autoFocus />
                </label>
                <label>
                  Subject
                  <input name="subject" required maxLength={120} />
                </label>
                <label>
                  Date
                  <input name="date" type="date" required />
                </label>
                <label>
                  Event type
                  <select name="event_type" defaultValue="class">
                    <option value="class">Class</option>
                    <option value="lab">Lab</option>
                    <option value="exam">Exam</option>
                    <option value="meeting">Meeting</option>
                    <option value="break">Break</option>
                  </select>
                </label>
                <label>
                  Starts at
                  <input name="starts_at" type="time" required />
                </label>
                <label>
                  Ends at
                  <input name="ends_at" type="time" required />
                </label>
                <label>
                  Room <span>(optional)</span>
                  <input name="room" maxLength={80} />
                </label>
                <label>
                  Teacher <span>(optional)</span>
                  <input name="teacher" maxLength={120} />
                </label>
                {classes.length > 0 && (
                  <label>
                    Class cohort <span>(conflict check)</span>
                    <select name="classId" defaultValue="">
                      <option value="">General / Program</option>
                      {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </label>
                )}
                {sections.length > 0 && (
                  <label>
                    Section <span>(optional)</span>
                    <select name="sectionId" defaultValue="">
                      <option value="">All sections</option>
                      {sections.map(s => <option key={s.id} value={s.id}>{s.code}</option>)}
                    </select>
                  </label>
                )}
                {subjectCatalog.length > 0 && (
                  <label>
                    Subject record <span>(optional)</span>
                    <select name="subjectId" defaultValue="">
                      <option value="">Custom</option>
                      {subjectCatalog.map(s => <option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}
                    </select>
                  </label>
                )}
                {teachers.length > 0 && (
                  <label>
                    Assigned teacher <span>(conflict check)</span>
                    <select name="teacherId" defaultValue="">
                      <option value="">Unspecified</option>
                      {teachers.map(t => <option key={t.id} value={t.id}>{t.full_name}</option>)}
                    </select>
                  </label>
                )}
              </div>
              {message && (
                <p className="form-error" role="alert">
                  {message}
                </p>
              )}
              <div className="dialog-actions">
                <button
                  type="button"
                  className="outline-button"
                  onClick={() => setDialogOpen(false)}
                  disabled={busy}
                >
                  Cancel
                </button>
                <button className="primary-button" type="submit" disabled={busy}>
                  {busy ? 'Saving…' : 'Add event'} <ArrowRight size={15} />
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  )
}
