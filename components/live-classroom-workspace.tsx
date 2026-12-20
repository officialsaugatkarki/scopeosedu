'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Hand,
  Lock,
  Mic,
  MicOff,
  MonitorUp,
  PhoneOff,
  Play,
  Plus,
  Radio,
  Send,
  ShieldAlert,
  Unlock,
  Users,
  Video,
  VideoOff,
  X,
} from 'lucide-react'
import {
  controlLiveParticipant,
  joinLiveClassSession,
  leaveLiveClassSession,
  scheduleLiveClass,
  sendLiveClassMessage,
  syncLiveClassAttendanceToRegister,
  toggleRaiseHand,
  updateLiveClassStatus,
} from '@/app/live-actions'
import { PageHeader, PastelBadge, SegmentedTabs } from '@/components/ui/workspace-primitives'
import { useAutoDismiss, useToast } from '@/components/ui/toast-system'

export type LiveClassRecord = {
  id: string
  title: string
  description: string | null
  subject_id: string | null
  class_id: string | null
  section_id: string | null
  host_user_id: string
  meeting_code: string
  provider: 'livekit' | 'jitsi' | 'custom_webrtc'
  provider_room_name: string
  scheduled_date: string
  starts_at: string
  ends_at: string
  timezone: string
  status: 'scheduled' | 'live' | 'ended' | 'cancelled'
  waiting_room_enabled: boolean
  recording_enabled: boolean
  is_locked: boolean
  min_attendance_pct: number
  attendance_synced_at: string | null
}

export type LiveParticipantRow = {
  id: string
  live_class_id: string
  user_id: string
  display_name: string
  participant_role: string
  admission_status: string
  is_muted: boolean
  hand_raised: boolean
}

export type LiveMessageRow = {
  id: string
  live_class_id: string
  sender_name: string
  body: string
  created_at: string
}

export function LiveClassroomWorkspace({
  email,
  institutionId,
  role,
  currentUserId,
  liveClasses = [],
  participants = [],
  messages = [],
  classes = [],
  sections = [],
  subjects = [],
  academicYears = [],
  onSignIn,
  onBack,
}: {
  email: string | null
  institutionId: string | null
  role: string | null
  currentUserId: string | null
  liveClasses?: LiveClassRecord[]
  participants?: LiveParticipantRow[]
  messages?: LiveMessageRow[]
  classes?: { id: string; name: string }[]
  sections?: { id: string; class_id: string; code: string }[]
  subjects?: { id: string; name: string }[]
  academicYears?: { id: string; name: string; is_current?: boolean }[]
  onSignIn: () => void
  onBack: () => void
}) {
  const router = useRouter()
  const [tab, setTab] = useState<'upcoming' | 'live' | 'ended'>('upcoming')
  const [scheduleOpen, setScheduleOpen] = useState(false)
  const [activeClassId, setActiveClassId] = useState<string | null>(null)
  const [sessionInfo, setSessionInfo] = useState<{
    configured: boolean
    provider: string
    serverUrl: string | null
    token: string | null
    missingConfigMessage?: string
  } | null>(null)
  const [micOn, setMicOn] = useState(true)
  const [camOn, setCamOn] = useState(true)
  const [screenSharing, setScreenSharing] = useState(false)
  const [handRaised, setHandRaised] = useState(false)
  const [chatText, setChatText] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [msgTone, setMsgTone] = useState<'info' | 'error'>('info')
  const { showToast } = useToast()
  useAutoDismiss(msg, () => setMsg(''), msgTone === 'error' ? 'error' : 'success')

  const canHost = Boolean(
    email && institutionId && ['super_admin', 'admin', 'principal', 'academic_coordinator', 'teacher'].includes(role ?? '')
  )
  const isParent = role === 'parent'

  const activeClass = liveClasses.find(c => c.id === activeClassId) ?? null
  const activeParticipants = participants.filter(p => p.live_class_id === activeClassId)
  const activeMessages = messages.filter(m => m.live_class_id === activeClassId)
  const waitingStudents = activeParticipants.filter(p => p.admission_status === 'waiting')
  const admittedMembers = activeParticipants.filter(p => p.admission_status === 'admitted')

  const filteredClasses = liveClasses.filter(c => {
    if (tab === 'live') return c.status === 'live'
    if (tab === 'ended') return c.status === 'ended' || c.status === 'cancelled'
    return c.status === 'scheduled'
  })

  const notify = (text: string, tone: 'info' | 'error' = 'info') => {
    setMsgTone(tone)
    setMsg(text)
    showToast(text, tone === 'error' ? 'error' : 'success')
  }

  async function handleJoin(lc: LiveClassRecord) {
    if (!institutionId || busy) return
    setBusy(true)
    setMsg('')
    const res = await joinLiveClassSession(institutionId, lc.id)
    setBusy(false)
    if (res.error) {
      notify(res.error, 'error')
      return
    }
    setActiveClassId(lc.id)
    if (res.sessionTokenInfo) setSessionInfo(res.sessionTokenInfo)
    if (res.admissionStatus === 'waiting') {
      notify('You are in the waiting room. The host teacher will admit you shortly.')
    }
    router.refresh()
  }

  async function handleLeave() {
    if (!institutionId || !activeClassId) return
    await leaveLiveClassSession(institutionId, activeClassId)
    setActiveClassId(null)
    setSessionInfo(null)
    setHandRaised(false)
    router.refresh()
  }

  return (
    <>
      <PageHeader
        breadcrumbs={['Academics', 'ScopeOS Live']}
        title="ScopeOS Live — Virtual Classrooms"
        subtitle="Integrated real-time classes with waiting rooms, host controls, live chat, attendance sync, and private recordings."
        badge={<PastelBadge tone="lavender">WebRTC Classroom</PastelBadge>}
        actions={
          canHost ? (
            <button type="button" className="primary-button" onClick={() => { setMsg(''); setScheduleOpen(true) }}>
              <Plus size={15} /> Schedule live class
            </button>
          ) : (
            <button type="button" className="outline-button" onClick={onBack}>
              Back to overview
            </button>
          )
        }
      />

      {!email ? (
        <section className="module-empty panel">
          <span className="module-icon"><Video size={22} /></span>
          <h2>Sign in to access ScopeOS Live</h2>
          <p>Live classes are strictly scoped to authorized teachers and enrolled students.</p>
          <button type="button" className="primary-button" onClick={onSignIn}>
            Sign in <ArrowRight size={15} />
          </button>
        </section>
      ) : activeClass ? (
        /* ======================= INTEGRATED CLASSROOM ROOM ======================= */
        <section className="saas-card overflow-hidden">
          <div className="bg-[#0F1E36] text-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className={`inline-flex items-center gap-1.5 text-[11px] font-bold uppercase px-2.5 py-1 rounded-full ${activeClass.status === 'live' ? 'bg-rose-500 text-white' : 'bg-white/15 text-slate-200'}`}>
                <Radio size={12} /> {activeClass.status}
              </span>
              <div>
                <h2 className="text-sm font-bold">{activeClass.title}</h2>
                <small className="text-[11px] text-slate-300 font-mono">
                  Meeting ID: {activeClass.meeting_code} · Provider: {activeClass.provider.toUpperCase()}
                  {activeClass.is_locked ? ' · LOCKED' : ''}
                </small>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {canHost && (
                <>
                  {activeClass.status === 'scheduled' && (
                    <button type="button" className="primary-button" onClick={() => updateLiveClassStatus(institutionId!, activeClass.id, 'start').then(() => router.refresh())}>
                      <Play size={13} /> Start Class
                    </button>
                  )}
                  <button
                    type="button"
                    className="outline-button"
                    style={{ background: 'rgba(255,255,255,0.1)', color: '#fff', borderColor: 'rgba(255,255,255,0.2)' }}
                    onClick={() => updateLiveClassStatus(institutionId!, activeClass.id, activeClass.is_locked ? 'unlock' : 'lock').then(() => router.refresh())}
                  >
                    {activeClass.is_locked ? <Unlock size={13} /> : <Lock size={13} />}
                    {activeClass.is_locked ? 'Unlock' : 'Lock'}
                  </button>
                  <button
                    type="button"
                    className="outline-button"
                    style={{ background: 'rgba(255,255,255,0.1)', color: '#fff', borderColor: 'rgba(255,255,255,0.2)' }}
                    onClick={async () => {
                      const res = await syncLiveClassAttendanceToRegister(institutionId!, activeClass.id)
                      if (res.error) notify(res.error, 'error')
                      else {
                        notify(`Synced attendance for ${res.syncedCount} student(s) (threshold ${activeClass.min_attendance_pct}%).`)
                        router.refresh()
                      }
                    }}
                  >
                    <CheckCircle2 size={13} /> Sync Attendance
                  </button>
                  {activeClass.status === 'live' && (
                    <button
                      type="button"
                      className="outline-button"
                      style={{ background: '#dc2626', color: '#fff', borderColor: '#dc2626' }}
                      onClick={() => updateLiveClassStatus(institutionId!, activeClass.id, 'end').then(() => { setActiveClassId(null); router.refresh() })}
                    >
                      End for All
                    </button>
                  )}
                </>
              )}
              <button type="button" className="outline-button" style={{ background: 'rgba(255,255,255,0.15)', color: '#fff', borderColor: 'rgba(255,255,255,0.25)' }} onClick={handleLeave}>
                <PhoneOff size={13} /> Leave
              </button>
            </div>
          </div>

          {msg && (
            <p className={msgTone === 'error' ? 'form-error m-4' : 'admission-message m-4'} role="status">{msg}</p>
          )}

          {sessionInfo && !sessionInfo.configured && (
            <div className="m-4 p-4 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-3">
              <ShieldAlert size={18} className="text-amber-700 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-900 space-y-1">
                <strong>Real-time WebRTC video server not yet connected</strong>
                <p>{sessionInfo.missingConfigMessage}</p>
                <p className="text-amber-800">
                  Classroom controls, waiting room, live chat, meeting authorization, and attendance tracking below are live and database-backed.
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] min-h-[460px]">
            {/* Video Stage */}
            <div className="bg-[#162742] p-5 flex flex-col justify-between gap-4">
              {sessionInfo?.configured && sessionInfo.provider === 'jitsi' && sessionInfo.serverUrl ? (
                <iframe
                  src={`${sessionInfo.serverUrl}${sessionInfo.token ? `?jwt=${encodeURIComponent(sessionInfo.token)}` : ''}`}
                  title={activeClass.title}
                  allow="camera; microphone; fullscreen; display-capture"
                  className="w-full h-[380px] rounded-xl border-0 bg-black"
                />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 flex-1 content-start">
                  {admittedMembers.length === 0 ? (
                    <div className="col-span-full text-center text-slate-300 py-16 text-sm">
                      Waiting for participants to join <strong>{activeClass.title}</strong>…
                    </div>
                  ) : (
                    admittedMembers.map(p => (
                      <div key={p.id} className="bg-[#1F3557] rounded-xl p-4 border border-white/10 flex flex-col justify-between min-h-[130px] text-white">
                        <div className="flex items-center justify-between">
                          <span className="text-[10.5px] uppercase font-bold tracking-wider text-blue-200">{p.participant_role}</span>
                          <div className="flex items-center gap-1.5">
                            {p.hand_raised && <Hand size={14} className="text-amber-300" />}
                            {p.is_muted ? <MicOff size={14} className="text-rose-300" /> : <Mic size={14} className="text-emerald-300" />}
                          </div>
                        </div>
                        <div className="my-2">
                          <div className="w-10 h-10 rounded-full bg-white/15 grid place-items-center font-bold text-sm">
                            {p.display_name.slice(0, 2).toUpperCase()}
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <strong className="text-xs truncate">{p.display_name}</strong>
                          {canHost && p.user_id !== currentUserId && (
                            <div className="flex gap-1">
                              <button
                                type="button"
                                className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20"
                                onClick={() => controlLiveParticipant(institutionId!, activeClass.id, p.user_id, p.is_muted ? 'unmute' : 'mute').then(() => router.refresh())}
                              >
                                {p.is_muted ? 'Unmute' : 'Mute'}
                              </button>
                              <button
                                type="button"
                                className="text-[10px] px-1.5 py-0.5 rounded bg-rose-500/80 hover:bg-rose-500"
                                onClick={() => controlLiveParticipant(institutionId!, activeClass.id, p.user_id, 'remove').then(() => router.refresh())}
                              >
                                Kick
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* Bottom Media Control Bar */}
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setMicOn(v => !v)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 ${micOn ? 'bg-white/15 text-white' : 'bg-rose-600 text-white'}`}
                >
                  {micOn ? <Mic size={14} /> : <MicOff size={14} />} {micOn ? 'Mute' : 'Unmute'}
                </button>
                <button
                  type="button"
                  onClick={() => setCamOn(v => !v)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 ${camOn ? 'bg-white/15 text-white' : 'bg-rose-600 text-white'}`}
                >
                  {camOn ? <Video size={14} /> : <VideoOff size={14} />} {camOn ? 'Camera On' : 'Camera Off'}
                </button>
                <button
                  type="button"
                  onClick={() => setScreenSharing(v => !v)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 ${screenSharing ? 'bg-blue-600 text-white' : 'bg-white/15 text-white'}`}
                >
                  <MonitorUp size={14} /> {screenSharing ? 'Stop Share' : 'Share Screen'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = !handRaised
                    setHandRaised(next)
                    toggleRaiseHand(institutionId!, activeClass.id, next).then(() => router.refresh())
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 ${handRaised ? 'bg-amber-500 text-white' : 'bg-white/15 text-white'}`}
                >
                  <Hand size={14} /> {handRaised ? 'Lower Hand' : 'Raise Hand'}
                </button>
              </div>
            </div>

            {/* Right Sidebar: Waiting Room + Live Chat */}
            <aside className="border-l border-slate-200 bg-white flex flex-col">
              {canHost && waitingStudents.length > 0 && (
                <div className="p-3 bg-amber-50 border-b border-amber-200 space-y-2">
                  <strong className="text-[11px] uppercase tracking-wider text-amber-900">Waiting Room ({waitingStudents.length})</strong>
                  {waitingStudents.map(w => (
                    <div key={w.id} className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-800 truncate">{w.display_name}</span>
                      <button
                        type="button"
                        className="px-2 py-1 rounded bg-emerald-600 text-white text-[10.5px] font-semibold"
                        onClick={() => controlLiveParticipant(institutionId!, activeClass.id, w.user_id, 'admit').then(() => router.refresh())}
                      >
                        Admit
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="px-3.5 py-2.5 border-b border-slate-100 flex items-center justify-between">
                <strong className="text-xs font-bold text-slate-900">Classroom Chat</strong>
                <span className="text-[11px] text-slate-500"><Users size={11} className="inline mr-1" />{admittedMembers.length}</span>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-2 max-h-80">
                {activeMessages.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-8">No messages yet.</p>
                ) : (
                  activeMessages.map(m => (
                    <div key={m.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                      <div className="flex justify-between gap-2 text-[10.5px] text-slate-500 mb-0.5">
                        <strong className="text-slate-700">{m.sender_name}</strong>
                        <span className="mono">{m.created_at.slice(11, 16)}</span>
                      </div>
                      <p className="text-slate-800">{m.body}</p>
                    </div>
                  ))
                )}
              </div>

              <form
                className="p-3 border-t border-slate-100 flex gap-2"
                onSubmit={async e => {
                  e.preventDefault()
                  if (!chatText.trim()) return
                  const res = await sendLiveClassMessage(institutionId!, activeClass.id, chatText)
                  if (!res.error) {
                    setChatText('')
                    router.refresh()
                  }
                }}
              >
                <input
                  value={chatText}
                  onChange={e => setChatText(e.target.value)}
                  placeholder="Send message…"
                  className="flex-1 px-3 py-2 rounded-lg border border-slate-200 text-xs"
                />
                <button type="submit" className="primary-button" style={{ padding: '6px 10px' }}>
                  <Send size={13} />
                </button>
              </form>
            </aside>
          </div>
        </section>
      ) : (
        /* ======================= CLASS SCHEDULE LIST ======================= */
        <section className="panel space-y-4">
          {msg && <p className={msgTone === 'error' ? 'form-error m-4' : 'admission-message m-4'} role="status">{msg}</p>}
          {isParent && (
            <div className="setup-banner mx-4 mt-4">
              <div className="setup-icon"><CalendarDays size={18} /></div>
              <div className="setup-text">
                <strong>Parent Schedule View</strong>
                <p>You can see your child&apos;s scheduled live classes here. Joining classroom video streams is restricted to enrolled students and authorized teachers.</p>
              </div>
            </div>
          )}
          <div className="library-toolbar">
            <SegmentedTabs
              active={tab}
              onChange={id => setTab(id as typeof tab)}
              tabs={[
                { id: 'upcoming', label: 'Scheduled', count: liveClasses.filter(c => c.status === 'scheduled').length },
                { id: 'live', label: 'Live Now', count: liveClasses.filter(c => c.status === 'live').length },
                { id: 'ended', label: 'Completed / Cancelled', count: liveClasses.filter(c => c.status === 'ended' || c.status === 'cancelled').length },
              ]}
            />
          </div>

          {filteredClasses.length === 0 ? (
            <div className="empty-row">
              {canHost
                ? 'No live classes in this list yet. Click "Schedule live class" to create one.'
                : 'No live classes scheduled here right now.'}
            </div>
          ) : (
            <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredClasses.map(lc => {
                const subName = subjects.find(s => s.id === lc.subject_id)?.name
                const clsName = classes.find(c => c.id === lc.class_id)?.name
                return (
                  <article key={lc.id} className="saas-card p-5 flex flex-col justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <PastelBadge tone={lc.status === 'live' ? 'peach' : lc.status === 'ended' ? 'slate' : 'blue'}>
                          {lc.status === 'live' ? 'Live Now' : lc.status}
                        </PastelBadge>
                        <span className="font-mono text-[11px] text-slate-500">{lc.meeting_code}</span>
                      </div>
                      <h3 className="text-[15.5px] font-bold text-slate-900">{lc.title}</h3>
                      <p className="text-xs text-slate-500 mt-1">
                        {clsName || 'All Classes'}{subName ? ` · ${subName}` : ''} · {lc.scheduled_date} ({lc.starts_at.slice(0, 5)}–{lc.ends_at.slice(0, 5)} {lc.timezone})
                      </p>
                      {lc.description && <p className="text-xs text-slate-600 mt-2">{lc.description}</p>}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                      <span className="text-[11px] text-slate-500">
                        Attendance threshold: <strong>{lc.min_attendance_pct}%</strong>
                        {lc.attendance_synced_at ? ' · Synced' : ''}
                      </span>
                      <div className="flex gap-2">
                        {!isParent && (lc.status === 'scheduled' || lc.status === 'live') && (
                          <button type="button" className="primary-button" disabled={busy} onClick={() => handleJoin(lc)}>
                            <Video size={14} /> {canHost ? (lc.status === 'live' ? 'Rejoin Host' : 'Open Classroom') : 'Join Class'}
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </section>
      )}

      {/* Schedule Live Class Modal */}
      {scheduleOpen && canHost && (
        <div className="modal-backdrop" onClick={() => !busy && setScheduleOpen(false)}>
          <section className="admission-dialog" role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}>
            <button type="button" className="icon-button close" onClick={() => setScheduleOpen(false)}><X size={18} /></button>
            <p className="eyebrow">SCOPEOS LIVE</p>
            <h2>Schedule Virtual Classroom</h2>
            <form
              className="admission-form"
              onSubmit={async e => {
                e.preventDefault()
                setBusy(true)
                const res = await scheduleLiveClass(institutionId!, new FormData(e.currentTarget))
                setBusy(false)
                if (res.error) notify(res.error, 'error')
                else {
                  setScheduleOpen(false)
                  notify(`Live class scheduled (Meeting ID: ${res.meetingCode}). Eligible students notified.`)
                  router.refresh()
                }
              }}
            >
              <div className="admission-fields">
                <label className="field-wide">Class Title *<input name="title" required maxLength={160} placeholder="e.g., Database Systems — Normalization" /></label>
                <label>Class
                  <select name="classId" defaultValue="">
                    <option value="">All classes</option>
                    {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </label>
                <label>Section
                  <select name="sectionId" defaultValue="">
                    <option value="">All sections</option>
                    {sections.map(s => <option key={s.id} value={s.id}>Section {s.code}</option>)}
                  </select>
                </label>
                <label>Subject
                  <select name="subjectId" defaultValue="">
                    <option value="">Optional</option>
                    {subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </label>
                <label>Academic Year
                  <select name="academicYearId" defaultValue={academicYears.find(y => y.is_current)?.id ?? ''}>
                    <option value="">Optional</option>
                    {academicYears.map(y => <option key={y.id} value={y.id}>{y.name}</option>)}
                  </select>
                </label>
                <label>Date *<input name="scheduledDate" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} /></label>
                <label>Start Time *<input name="startsAt" type="time" required defaultValue="10:00" /></label>
                <label>End Time *<input name="endsAt" type="time" required defaultValue="11:00" /></label>
                <label>Video Provider
                  <select name="provider" defaultValue="livekit">
                    <option value="livekit">LiveKit (WebRTC Cloud/Self-hosted)</option>
                    <option value="jitsi">Jitsi Meet</option>
                    <option value="custom_webrtc">Custom WebRTC</option>
                  </select>
                </label>
                <label>Attendance Threshold (%)<input name="minAttendancePct" type="number" min="10" max="100" defaultValue="70" /></label>
                <label className="field-wide">Description<textarea name="description" rows={2} maxLength={600} /></label>
                <label className="foundation-check"><input type="checkbox" name="waitingRoom" defaultChecked /> Enable Waiting Room</label>
                <label className="foundation-check"><input type="checkbox" name="recordingEnabled" /> Enable Recording (where storage allowed)</label>
              </div>
              <div className="dialog-actions">
                <button type="button" className="outline-button" onClick={() => setScheduleOpen(false)}>Cancel</button>
                <button type="submit" className="primary-button" disabled={busy}>{busy ? 'Scheduling…' : 'Schedule Class'}</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  )
}
