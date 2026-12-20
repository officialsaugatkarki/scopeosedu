'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Archive,
  ArrowLeft,
  ArrowRight,
  Bell,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  FileImage,
  FileText,
  History,
  Paperclip,
  Plus,
  Send,
  ShieldCheck,
  Users,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import {
  acknowledgeNotice,
  createOrSaveNotice,
  getNoticeAcknowledgementReport,
  getNoticeAttachmentsMeta,
  getNoticeVersions,
  transitionNoticeStatus,
  type NoticeAttachmentDetail,
} from '@/app/notice-actions'
import { markNoticeRead } from '@/app/account-actions'
import { PrivateFileUpload, openPrivateFile } from '@/components/private-file-upload'
import {
  NOTICE_AUDIENCE_OPTIONS,
  NOTICE_CATEGORY_OPTIONS,
  canCreateClassAnnouncement,
  canPublishOfficialNotice,
  formatFileSize,
  isNoticeVisibleToUser,
  normalizeNoticeAudiences,
  type NoticeConfig,
} from '@/lib/institutional-policy'
import type { DepartmentRecord, NoticeItem, NoticeReadEntry } from '@/lib/erp-types'
import { PageHeader, PastelBadge, SegmentedTabs } from '@/components/ui/workspace-primitives'
import { useAutoDismiss, useToast } from '@/components/ui/toast-system'

function renderFormattedNoticeBody(body: string) {
  const blocks = body.split(/\n{2,}/)
  return blocks.map((block, bIdx) => {
    const lines = block.split('\n')
    const isBulletList = lines.every(l => /^\s*[-*•]\s+/.test(l))
    const isNumberList = lines.every(l => /^\s*\d+[.)]\s+/.test(l))

    if (isBulletList) {
      return (
        <ul key={bIdx} className="list-disc pl-6 space-y-1.5 text-[14.5px] leading-relaxed text-slate-700">
          {lines.map((l, i) => (
            <li key={i}>{l.replace(/^\s*[-*•]\s+/, '')}</li>
          ))}
        </ul>
      )
    }
    if (isNumberList) {
      return (
        <ol key={bIdx} className="list-decimal pl-6 space-y-1.5 text-[14.5px] leading-relaxed text-slate-700">
          {lines.map((l, i) => (
            <li key={i}>{l.replace(/^\s*\d+[.)]\s+/, '')}</li>
          ))}
        </ol>
      )
    }
    const first = lines[0]?.trim() || ''
    if (first.startsWith('# ')) {
      return (
        <h3 key={bIdx} className="text-lg font-bold text-slate-900 pt-2">
          {first.slice(2)}
        </h3>
      )
    }
    if (first.startsWith('## ')) {
      return (
        <h4 key={bIdx} className="text-[15.5px] font-bold text-slate-900 pt-1">
          {first.slice(3)}
        </h4>
      )
    }
    return (
      <p key={bIdx} className="text-[14.5px] leading-7 text-slate-700 whitespace-pre-wrap">
        {block}
      </p>
    )
  })
}

export function NoticesWorkspace({
  email,
  institutionId,
  role,
  currentUserId = null,
  notices,
  noticeReads = [],
  departments = [],
  academicYears = [],
  semesters = [],
  classes = [],
  sections = [],
  staff = [],
  noticeConfig = null,
  viewerClassIds = [],
  viewerSectionIds = [],
  viewerDepartmentIds = [],
  onSignIn,
  onBack,
}: {
  email: string | null
  institutionId: string | null
  role: string | null
  currentUserId?: string | null
  notices: NoticeItem[]
  noticeReads?: NoticeReadEntry[]
  departments?: DepartmentRecord[]
  academicYears?: { id: string; name: string }[]
  semesters?: { id: string; name: string }[]
  classes?: { id: string; name: string }[]
  sections?: { id: string; class_id: string; code: string }[]
  staff?: { id: string; user_id?: string | null; full_name: string }[]
  noticeConfig?: Partial<NoticeConfig> | null
  viewerClassIds?: string[]
  viewerSectionIds?: string[]
  viewerDepartmentIds?: string[]
  onSignIn: () => void
  onBack: () => void
}) {
  const router = useRouter()
  const [filter, setFilter] = useState('all')
  const [kindFilter, setKindFilter] = useState<'all' | 'official' | 'class_announcement' | 'draft'>('all')
  const [selectedNoticeId, setSelectedNoticeId] = useState<string | null>(null)
  const [composerOpen, setComposerOpen] = useState(false)
  const [composerKind, setComposerKind] = useState<'official' | 'class_announcement'>('official')
  const [editingNotice, setEditingNotice] = useState<NoticeItem | null>(null)
  const [uploadedAttachments, setUploadedAttachments] = useState<{ fileId: string; fileName: string }[]>([])
  const [selectedAudiences, setSelectedAudiences] = useState<string[]>(['all'])
  const [composerClassId, setComposerClassId] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [msgTone, setMsgTone] = useState<'info' | 'error'>('info')
  const { showToast } = useToast()
  useAutoDismiss(msg, () => setMsg(''), msgTone === 'error' ? 'error' : 'success')

  const notifyUser = (text: string, tone: 'info' | 'error' = 'info') => {
    setMsgTone(tone)
    setMsg(text)
    showToast(text, tone === 'error' ? 'error' : 'success')
  }

  // Detail panel state
  const [attachmentMeta, setAttachmentMeta] = useState<NoticeAttachmentDetail[]>([])
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({})
  const [zoomFile, setZoomFile] = useState<{ name: string; url: string; mime: string } | null>(null)
  const [zoomScale, setZoomScale] = useState(1)
  const [versions, setVersions] = useState<Awaited<ReturnType<typeof getNoticeVersions>>['versions']>([])
  const [showVersions, setShowVersions] = useState(false)
  const [ackReport, setAckReport] = useState<Awaited<ReturnType<typeof getNoticeAcknowledgementReport>> | null>(null)
  const [ackClassFilter, setAckClassFilter] = useState('')
  const [ackAudienceFilter, setAckAudienceFilter] = useState('')
  const [showAckReport, setShowAckReport] = useState(false)
  const [localReads, setLocalReads] = useState<NoticeReadEntry[]>(noticeReads)

  useEffect(() => {
    setLocalReads(noticeReads)
  }, [noticeReads])

  const canPublishOfficial = Boolean(email && institutionId && canPublishOfficialNotice(role, noticeConfig))
  const canClassAnnounce = Boolean(email && institutionId && canCreateClassAnnouncement(role, noticeConfig))

  const visibleNotices = useMemo(() => {
    return notices.filter(n => {
      const ok = isNoticeVisibleToUser(n, {
        role,
        userId: currentUserId,
        noticeConfig,
        classIds: viewerClassIds,
        sectionIds: viewerSectionIds,
        departmentIds: viewerDepartmentIds,
      })
      if (!ok) return false
      if (filter !== 'all' && n.category !== filter) return false
      if (kindFilter === 'official' && (n.notice_kind || 'official') !== 'official') return false
      if (kindFilter === 'class_announcement' && n.notice_kind !== 'class_announcement') return false
      if (kindFilter === 'draft' && !['draft', 'in_review', 'archived'].includes(n.status)) return false
      return true
    })
  }, [notices, role, currentUserId, noticeConfig, viewerClassIds, viewerSectionIds, viewerDepartmentIds, filter, kindFilter])

  const selectedNotice = notices.find(n => n.id === selectedNoticeId) ?? null
  const myReadEntry = selectedNotice
    ? localReads.find(r => r.notice_id === selectedNotice.id && (!currentUserId || r.user_id === currentUserId))
    : undefined

  // Record notice read (NOT acknowledgement) and load attachment metadata + signed URLs on open
  useEffect(() => {
    if (!selectedNotice || !institutionId) return
    markNoticeRead(institutionId, selectedNotice.id).catch(() => {})
    setVersions([])
    setShowVersions(false)
    setAckReport(null)
    setShowAckReport(false)
    setSignedUrls({})

    const fileIds = selectedNotice.attachment_file_ids ?? []
    if (fileIds.length === 0) {
      setAttachmentMeta([])
      return
    }
    let cancelled = false
    getNoticeAttachmentsMeta(institutionId, fileIds).then(async res => {
      if (cancelled) return
      setAttachmentMeta(res.files)
      const urlEntries: Record<string, string> = {}
      await Promise.all(
        res.files.map(async f => {
          try {
            const dl = await fetch(`/api/files/${encodeURIComponent(f.id)}/download`)
            const json = (await dl.json()) as { downloadUrl?: string }
            if (dl.ok && json.downloadUrl) urlEntries[f.id] = json.downloadUrl
          } catch {
            // Keep graceful download fallback
          }
        })
      )
      if (!cancelled) setSignedUrls(urlEntries)
    })
    return () => {
      cancelled = true
    }
  }, [selectedNotice, institutionId])

  const openComposer = (kind: 'official' | 'class_announcement', existing?: NoticeItem | null) => {
    setMsg('')
    setComposerKind(existing?.notice_kind ?? kind)
    setEditingNotice(existing ?? null)
    setSelectedAudiences(existing ? normalizeNoticeAudiences(existing) : kind === 'class_announcement' ? ['students', 'parents'] : ['all'])
    setComposerClassId(existing?.target_class_id ?? '')
    setUploadedAttachments((existing?.attachment_file_ids ?? []).map((id, idx) => ({ fileId: id, fileName: `Existing Attachment #${idx + 1}` })))
    setComposerOpen(true)
  }

  async function submitNotice(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!institutionId || busy) return
    setBusy(true)
    setMsg('')
    const fd = new FormData(e.currentTarget)
    fd.set('noticeKind', composerKind)
    fd.delete('audiences')
    for (const a of selectedAudiences) fd.append('audiences', a)
    for (const f of uploadedAttachments) fd.append('attachmentFileIds', f.fileId)
    try {
      const res = await createOrSaveNotice(institutionId, fd, editingNotice?.id ?? null)
      if (res.error) {
        setMsgTone('error')
        setMsg(res.error)
        showToast(res.error, 'error')
      } else {
        setComposerOpen(false)
        setEditingNotice(null)
        setUploadedAttachments([])
        setMsgTone('info')
        setMsg(res.message || 'Notice saved.')
        showToast(res.message || 'Notice saved.', 'success')
        if (res.noticeId) setSelectedNoticeId(res.noticeId)
        router.refresh()
      }
    } catch {
      setMsgTone('error')
      setMsg('Notice could not be saved.')
    } finally {
      setBusy(false)
    }
  }

  async function handleAcknowledge(noticeId: string) {
    if (!institutionId || busy) return
    setBusy(true)
    const res = await acknowledgeNotice(institutionId, noticeId)
    setBusy(false)
    if (res.error) {
      setMsgTone('error')
      setMsg(res.error)
    } else {
      const nowIso = new Date().toISOString()
      setLocalReads(prev => {
        const idx = prev.findIndex(r => r.notice_id === noticeId && r.user_id === currentUserId)
        if (idx >= 0) return prev.map((r, i) => (i === idx ? { ...r, acknowledged_at: nowIso } : r))
        return [...prev, { notice_id: noticeId, user_id: currentUserId || '', read_at: nowIso, acknowledged_at: nowIso }]
      })
      setMsgTone('info')
      setMsg(res.alreadyAcknowledged ? 'Already acknowledged.' : 'Official notice acknowledged and logged.')
      showToast(res.alreadyAcknowledged ? 'Already acknowledged.' : 'Official notice acknowledged and logged.', 'success')
      router.refresh()
    }
  }

  async function loadAckReport(noticeId: string, clsId = ackClassFilter, aud = ackAudienceFilter) {
    if (!institutionId) return
    const res = await getNoticeAcknowledgementReport(institutionId, noticeId, {
      classId: clsId || undefined,
      audience: aud || undefined,
    })
    setAckReport(res)
    setShowAckReport(true)
  }

  async function loadVersions(noticeId: string) {
    if (!institutionId) return
    const res = await getNoticeVersions(institutionId, noticeId)
    setVersions(res.versions)
    setShowVersions(true)
  }

  const authorLabel = (userId?: string | null) => {
    if (!userId) return 'Institutional Administration'
    const stf = staff.find(s => s.user_id === userId)
    return stf?.full_name || 'Authorized Administrator'
  }

  const deptLabel = (id?: string | null) =>
    departments.find(d => d.id === id)?.name || 'Central Administration'

  const toggleAudience = (val: string) => {
    setSelectedAudiences(prev => {
      if (val === 'all') return ['all']
      const withoutAll = prev.filter(a => a !== 'all')
      return withoutAll.includes(val)
        ? withoutAll.filter(a => a !== val)
        : [...withoutAll, val]
    })
  }

  return (
    <>
      <PageHeader
        breadcrumbs={['Operations', 'Notices & Circulars']}
        title="Official Notices & Announcements"
        subtitle="Institutional circulars, scanned official documents, class announcements, and auditable acknowledgements."
        badge={<PastelBadge tone="blue">Document Center</PastelBadge>}
        actions={
          email ? (
            <div className="flex flex-wrap gap-2">
              {selectedNotice && (
                <button type="button" className="outline-button" onClick={() => setSelectedNoticeId(null)}>
                  <ArrowLeft size={14} /> All notices
                </button>
              )}
              {canClassAnnounce && !canPublishOfficial && (
                <button type="button" className="primary-button" onClick={() => openComposer('class_announcement')}>
                  <Plus size={15} /> Class announcement
                </button>
              )}
              {canPublishOfficial && (
                <>
                  <button type="button" className="outline-button" onClick={() => openComposer('class_announcement')}>
                    <Plus size={14} /> Class announcement
                  </button>
                  <button type="button" className="primary-button" onClick={() => openComposer('official')}>
                    <Plus size={15} /> Publish official notice
                  </button>
                </>
              )}
              {!canPublishOfficial && !canClassAnnounce && (
                <button type="button" className="outline-button" onClick={onBack}>
                  Back to overview
                </button>
              )}
            </div>
          ) : (
            <button type="button" className="outline-button" onClick={onBack}>
              Back to overview
            </button>
          )
        }
      />

      {!email ? (
        <section className="module-empty panel">
          <span className="module-icon">
            <Bell size={22} />
          </span>
          <h2>Sign in to view institutional notices</h2>
          <p>Official notices and scanned circulars are restricted to verified institutional members.</p>
          <button type="button" className="primary-button" onClick={onSignIn}>
            Sign in <ArrowRight size={15} />
          </button>
        </section>
      ) : (
        <>
          {msg && !composerOpen && (
            <p className={msgTone === 'error' ? 'form-error' : 'admission-message'} role={msgTone === 'error' ? 'alert' : 'status'}>
              {msg}
            </p>
          )}

          {/* ======================= FULL NOTICE DETAIL VIEW ======================= */}
          {selectedNotice ? (
            <article className="saas-card overflow-hidden">
              <div className="p-6 border-b border-slate-100 bg-slate-50/60">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <PastelBadge
                      tone={
                        selectedNotice.priority === 'urgent'
                          ? 'peach'
                          : selectedNotice.priority === 'important'
                            ? 'cream'
                            : 'mint'
                      }
                    >
                      {selectedNotice.priority}
                    </PastelBadge>
                    <PastelBadge tone={selectedNotice.notice_kind === 'class_announcement' ? 'lavender' : 'blue'}>
                      {selectedNotice.notice_kind === 'class_announcement' ? 'Class Announcement' : 'Official Circular'}
                    </PastelBadge>
                    <span className="status-pill">{selectedNotice.category}</span>
                    <span className="status-pill">{selectedNotice.status}</span>
                    {(selectedNotice.version_number ?? 1) > 1 && (
                      <span className="pastel-badge pastel-badge-slate">v{selectedNotice.version_number}</span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {(canPublishOfficial || (selectedNotice.notice_kind === 'class_announcement' && selectedNotice.created_by === currentUserId)) && (
                      <button
                        type="button"
                        className="outline-button"
                        onClick={() => openComposer(selectedNotice.notice_kind || 'official', selectedNotice)}
                      >
                        <Edit3 size={14} /> Edit
                      </button>
                    )}
                    {canPublishOfficial && selectedNotice.status !== 'published' && (
                      <button
                        type="button"
                        className="primary-button"
                        disabled={busy}
                        onClick={() => transitionNoticeStatus(institutionId!, selectedNotice.id, 'published').then(() => { notifyUser('Notice published.'); router.refresh() })}
                      >
                        <Send size={14} /> Approve &amp; publish
                      </button>
                    )}
                    {canPublishOfficial && selectedNotice.status === 'published' && (
                      <button
                        type="button"
                        className="outline-button"
                        disabled={busy}
                        onClick={() => transitionNoticeStatus(institutionId!, selectedNotice.id, 'archived').then(() => { notifyUser('Notice archived.'); router.refresh() })}
                      >
                        <Archive size={14} /> Archive
                      </button>
                    )}
                  </div>
                </div>

                <h2 className="text-2xl font-bold text-slate-900 tracking-tight">{selectedNotice.title}</h2>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-4 border-t border-slate-200/70 text-xs">
                  <div>
                    <span className="block text-slate-400 font-medium">Issuing Department</span>
                    <strong className="text-slate-800">{deptLabel(selectedNotice.department_id)}</strong>
                  </div>
                  <div>
                    <span className="block text-slate-400 font-medium">Published By</span>
                    <strong className="text-slate-800">{authorLabel(selectedNotice.created_by)}</strong>
                  </div>
                  <div>
                    <span className="block text-slate-400 font-medium">Publication Date</span>
                    <strong className="font-mono text-slate-800">{selectedNotice.publish_at.slice(0, 10)}</strong>
                  </div>
                  <div>
                    <span className="block text-slate-400 font-medium">Effective / Expiry</span>
                    <strong className="font-mono text-slate-800">
                      {selectedNotice.effective_at ? selectedNotice.effective_at.slice(0, 10) : 'Immediate'}
                      {selectedNotice.expires_at ? ` → ${selectedNotice.expires_at.slice(0, 10)}` : ''}
                    </strong>
                  </div>
                  <div>
                    <span className="block text-slate-400 font-medium">Target Audience</span>
                    <strong className="text-slate-800 capitalize">
                      {normalizeNoticeAudiences(selectedNotice).join(', ')}
                    </strong>
                  </div>
                  <div>
                    <span className="block text-slate-400 font-medium">Academic Year / Term</span>
                    <strong className="text-slate-800">
                      {academicYears.find(y => y.id === selectedNotice.academic_year_id)?.name ?? 'All Years'}
                      {selectedNotice.semester_id
                        ? ` · ${semesters.find(s => s.id === selectedNotice.semester_id)?.name ?? ''}`
                        : ''}
                    </strong>
                  </div>
                  {selectedNotice.target_class_id && (
                    <div>
                      <span className="block text-slate-400 font-medium">Class / Section</span>
                      <strong className="text-slate-800">
                        {classes.find(c => c.id === selectedNotice.target_class_id)?.name ?? 'Class'}
                        {selectedNotice.target_section_id
                          ? ` · Sec ${sections.find(s => s.id === selectedNotice.target_section_id)?.code ?? ''}`
                          : ''}
                      </strong>
                    </div>
                  )}
                  <div>
                    <span className="block text-slate-400 font-medium">Acknowledgement</span>
                    <strong className={myReadEntry?.acknowledged_at ? 'text-emerald-700' : 'text-slate-800'}>
                      {myReadEntry?.acknowledged_at
                        ? `Acknowledged ${myReadEntry.acknowledged_at.slice(0, 10)}`
                        : selectedNotice.require_acknowledgement
                          ? 'Required — Pending'
                          : 'Optional'}
                    </strong>
                  </div>
                </div>
              </div>

              <div className="p-6 space-y-6">
                <div className="space-y-4 max-w-4xl">
                  {renderFormattedNoticeBody(selectedNotice.body)}
                </div>

                {/* Scanned Official Documents / Image & PDF Attachments */}
                {(selectedNotice.attachment_file_ids?.length ?? 0) > 0 && (
                  <section className="pt-5 border-t border-slate-100 space-y-4">
                    <div className="flex items-center gap-2">
                      <Paperclip size={16} className="text-slate-500" />
                      <h3 className="text-[15px] font-bold text-slate-900">
                        Official Attachments ({attachmentMeta.length || selectedNotice.attachment_file_ids!.length})
                      </h3>
                    </div>

                    {attachmentMeta.length === 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {selectedNotice.attachment_file_ids!.map((fid, i) => (
                          <button key={fid} type="button" className="outline-button" onClick={() => openPrivateFile(fid)}>
                            <Download size={14} /> Download Attachment #{i + 1}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {attachmentMeta.map(file => {
                          const isImage = file.mime_type.startsWith('image/')
                          const isPdf = file.mime_type === 'application/pdf'
                          const url = signedUrls[file.id]
                          return (
                            <div key={file.id} className="border border-[#D9D7DC] rounded-xl overflow-hidden bg-white">
                              <div className="px-4 py-3 bg-slate-50 border-b border-slate-100 flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  {isImage ? <FileImage size={16} className="text-blue-600 shrink-0" /> : <FileText size={16} className="text-rose-600 shrink-0" />}
                                  <div className="min-w-0">
                                    <strong className="block text-xs font-semibold text-slate-900 truncate">{file.original_name}</strong>
                                    <small className="text-[11px] text-slate-500">
                                      {formatFileSize(file.size_bytes)} · Uploaded {file.created_at.slice(0, 10)}
                                    </small>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {isImage && url && (
                                    <button
                                      type="button"
                                      className="outline-button"
                                      style={{ padding: '4px 8px', fontSize: 11 }}
                                      onClick={() => {
                                        setZoomScale(1)
                                        setZoomFile({ name: file.original_name, url, mime: file.mime_type })
                                      }}
                                    >
                                      <ZoomIn size={13} /> Zoom
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    className="outline-button"
                                    style={{ padding: '4px 10px', fontSize: 11 }}
                                    onClick={() => openPrivateFile(file.id)}
                                  >
                                    <Download size={13} /> Download
                                  </button>
                                </div>
                              </div>
                              {isImage && url && (
                                <button
                                  type="button"
                                  className="w-full block bg-slate-100 p-3 cursor-zoom-in"
                                  onClick={() => {
                                    setZoomScale(1)
                                    setZoomFile({ name: file.original_name, url, mime: file.mime_type })
                                  }}
                                >
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={url}
                                    alt={file.original_name}
                                    className="max-h-72 w-auto mx-auto rounded-lg shadow-sm object-contain"
                                  />
                                </button>
                              )}
                              {isPdf && url && (
                                <div className="bg-slate-100">
                                  <iframe
                                    src={url}
                                    title={file.original_name}
                                    className="w-full h-80 border-0"
                                  />
                                </div>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </section>
                )}

                {/* Explicit Acknowledgement Action & Admin Reporting */}
                <section className="pt-5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    {myReadEntry?.acknowledged_at ? (
                      <span className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
                        <CheckCircle2 size={15} />
                        Acknowledged on {myReadEntry.acknowledged_at.slice(0, 16).replace('T', ' ')}
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="primary-button"
                        disabled={busy}
                        onClick={() => handleAcknowledge(selectedNotice.id)}
                      >
                        <ShieldCheck size={15} />
                        {selectedNotice.require_acknowledgement ? 'Acknowledge Official Notice' : 'Mark Acknowledged'}
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      className="outline-button"
                      onClick={() => (showVersions ? setShowVersions(false) : loadVersions(selectedNotice.id))}
                    >
                      <History size={14} /> Version history
                    </button>
                    {(canPublishOfficial || selectedNotice.created_by === currentUserId) && (
                      <button
                        type="button"
                        className="outline-button"
                        onClick={() => (showAckReport ? setShowAckReport(false) : loadAckReport(selectedNotice.id))}
                      >
                        <Users size={14} /> Acknowledgement report
                      </button>
                    )}
                  </div>
                </section>

                {/* Version History Drawer */}
                {showVersions && (
                  <section className="p-4 rounded-xl bg-[#F7F6F4] border border-[#D9D7DC] space-y-3">
                    <h4 className="text-sm font-bold text-slate-900">Notice Version History</h4>
                    {versions.length === 0 ? (
                      <p className="text-xs text-slate-500">No archived versions recorded yet.</p>
                    ) : (
                      <div className="foundation-list">
                        {versions.map(v => (
                          <div key={v.id} className="foundation-row">
                            <span>
                              <strong>v{v.version_number} · {v.title}</strong>
                              <small>{v.change_summary || 'Update'} · {v.created_at.slice(0, 16).replace('T', ' ')} · Status: {v.status}</small>
                            </span>
                            <PastelBadge tone="slate">Archived snapshot</PastelBadge>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                )}

                {/* Admin Acknowledgement Report */}
                {showAckReport && ackReport && (
                  <section className="p-5 rounded-xl bg-[#F7F6F4] border border-[#D9D7DC] space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h4 className="text-sm font-bold text-slate-900">Acknowledgement Compliance Report</h4>
                        <p className="text-xs text-slate-500">
                          {ackReport.acknowledgedCount} acknowledged · {ackReport.readOnlyCount} opened only · {ackReport.pendingCount} pending ({ackReport.totalEligible} eligible)
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <select
                          className="register-select"
                          value={ackAudienceFilter}
                          onChange={e => {
                            setAckAudienceFilter(e.target.value)
                            loadAckReport(selectedNotice.id, ackClassFilter, e.target.value)
                          }}
                        >
                          <option value="">All audiences</option>
                          <option value="students">Students</option>
                          <option value="parents">Parents</option>
                          <option value="teachers">Teachers</option>
                          <option value="staff">Staff</option>
                        </select>
                        <select
                          className="register-select"
                          value={ackClassFilter}
                          onChange={e => {
                            setAckClassFilter(e.target.value)
                            loadAckReport(selectedNotice.id, e.target.value, ackAudienceFilter)
                          }}
                        >
                          <option value="">All classes</option>
                          {classes.map(c => (
                            <option key={c.id} value={c.id}>{c.name}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                    {ackReport.error ? (
                      <p className="form-error">{ackReport.error}</p>
                    ) : ackReport.entries.length === 0 ? (
                      <p className="text-xs text-slate-500">No recipients match the current filter.</p>
                    ) : (
                      <div className="admission-table-wrap bg-white rounded-xl border border-slate-200">
                        <table className="admission-table">
                          <thead>
                            <tr><th>RECIPIENT</th><th>ROLE</th><th>CLASS</th><th>STATUS</th><th>TIMESTAMP</th></tr>
                          </thead>
                          <tbody>
                            {ackReport.entries.map(e => (
                              <tr key={e.userId}>
                                <td><strong>{e.name}</strong></td>
                                <td style={{ textTransform: 'capitalize' }}>{e.role.replace('_', ' ')}</td>
                                <td>{e.className || '—'}</td>
                                <td>
                                  <PastelBadge tone={e.status === 'acknowledged' ? 'mint' : e.status === 'read' ? 'blue' : 'cream'}>
                                    {e.status}
                                  </PastelBadge>
                                </td>
                                <td className="mono" style={{ fontSize: 11 }}>
                                  {(e.acknowledgedAt || e.readAt)?.slice(0, 16).replace('T', ' ') || '—'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                )}
              </div>
            </article>
          ) : (
            /* ======================= NOTICE LIST ======================= */
            <section className="panel">
              <div className="library-toolbar flex-wrap gap-3">
                <SegmentedTabs
                  active={filter}
                  onChange={setFilter}
                  tabs={[
                    { id: 'all', label: 'All' },
                    ...NOTICE_CATEGORY_OPTIONS.slice(0, 6).map(c => ({ id: c.value, label: c.label })),
                  ]}
                />
                <div className="flex flex-wrap gap-1.5">
                  {([
                    { id: 'all' as const, label: 'All Types' },
                    { id: 'official' as const, label: 'Official Circulars' },
                    { id: 'class_announcement' as const, label: 'Class Announcements' },
                    ...(canPublishOfficial ? [{ id: 'draft' as const, label: 'Drafts / Archived' }] : []),
                  ]).map(item => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setKindFilter(item.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                        kindFilter === item.id
                          ? 'bg-[#17171A] text-white border-[#17171A]'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {visibleNotices.length === 0 ? (
                <div className="empty-row">No notices available in this category for your role.</div>
              ) : (
                <div className="p-5 grid grid-cols-1 gap-3">
                  {visibleNotices.map(notice => {
                    const isAcked = localReads.some(r => r.notice_id === notice.id && Boolean(r.acknowledged_at) && (!currentUserId || r.user_id === currentUserId))
                    const attCount = notice.attachment_file_ids?.length ?? 0
                    return (
                      <button
                        key={notice.id}
                        type="button"
                        onClick={() => setSelectedNoticeId(notice.id)}
                        className="editorial-item-card w-full text-left hover:border-[#17171A] transition-colors"
                        style={{ background: 'var(--surface-soft)', cursor: 'pointer' }}
                      >
                        <div className="editorial-item-top flex-wrap gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <PastelBadge
                              tone={
                                notice.priority === 'urgent'
                                  ? 'peach'
                                  : notice.priority === 'important'
                                    ? 'cream'
                                    : 'mint'
                              }
                            >
                              {notice.priority}
                            </PastelBadge>
                            <PastelBadge tone={notice.notice_kind === 'class_announcement' ? 'lavender' : 'blue'}>
                              {notice.notice_kind === 'class_announcement' ? 'Class Announcement' : 'Official'}
                            </PastelBadge>
                            <span className="status-pill">{notice.category}</span>
                            {notice.status !== 'published' && <span className="status-pill">{notice.status}</span>}
                            {attCount > 0 && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-full">
                                <Paperclip size={11} /> {attCount} file{attCount === 1 ? '' : 's'}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            {isAcked && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                                <CheckCircle2 size={12} /> Acknowledged
                              </span>
                            )}
                            {notice.require_acknowledgement && !isAcked && (
                              <span className="text-[11px] font-semibold text-amber-700">Action required</span>
                            )}
                            <span className="mono text-[11px] text-slate-500">{notice.publish_at.slice(0, 10)}</span>
                          </div>
                        </div>
                        <div className="editorial-item-title mt-1.5 flex items-center justify-between gap-2">
                          <span>{notice.title}</span>
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#17171A] shrink-0">
                            <Eye size={13} /> Open
                          </span>
                        </div>
                        <p className="text-[13px] text-slate-600 line-clamp-2 leading-relaxed mt-1">
                          {notice.body}
                        </p>
                      </button>
                    )
                  })}
                </div>
              )}
            </section>
          )}
        </>
      )}

      {/* ======================= IMAGE ZOOM LIGHTBOX ======================= */}
      {zoomFile && (
        <div className="modal-backdrop" onClick={() => setZoomFile(null)}>
          <section
            className="bg-white rounded-xl shadow-[0_20px_56px_rgba(21,36,59,0.18)] border border-[#D9D7DC] max-w-5xl w-[94vw] max-h-[90vh] flex flex-col overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3">
              <strong className="text-sm text-slate-900 truncate">{zoomFile.name}</strong>
              <div className="flex items-center gap-2">
                <button type="button" className="outline-button" onClick={() => setZoomScale(s => Math.max(0.5, s - 0.25))}>
                  <ZoomOut size={14} />
                </button>
                <span className="font-mono text-xs w-12 text-center">{Math.round(zoomScale * 100)}%</span>
                <button type="button" className="outline-button" onClick={() => setZoomScale(s => Math.min(3, s + 0.25))}>
                  <ZoomIn size={14} />
                </button>
                <button type="button" className="icon-button" onClick={() => setZoomFile(null)}>
                  <X size={18} />
                </button>
              </div>
            </div>
            <div className="overflow-auto p-6 bg-slate-100 flex-1 grid place-items-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={zoomFile.url}
                alt={zoomFile.name}
                style={{ transform: `scale(${zoomScale})`, transformOrigin: 'center top', transition: 'transform 150ms ease' }}
                className="max-w-full rounded-lg shadow"
              />
            </div>
          </section>
        </div>
      )}

      {/* ======================= NOTICE COMPOSER MODAL ======================= */}
      {composerOpen && (
        <div className="modal-backdrop" onClick={() => !busy && setComposerOpen(false)}>
          <section
            className="admission-dialog"
            style={{ maxWidth: 740, maxHeight: '90vh', overflowY: 'auto' }}
            role="dialog"
            aria-modal="true"
            onClick={e => e.stopPropagation()}
          >
            <button type="button" className="icon-button close" onClick={() => setComposerOpen(false)} disabled={busy}>
              <X size={18} />
            </button>
            <p className="eyebrow">
              {composerKind === 'official' ? 'OFFICIAL INSTITUTIONAL CIRCULAR' : 'CLASS / TEACHER ANNOUNCEMENT'}
            </p>
            <h2>
              {editingNotice
                ? `Edit ${composerKind === 'official' ? 'Official Notice' : 'Class Announcement'}`
                : composerKind === 'official'
                  ? 'Compose Official Institutional Notice'
                  : 'Post Class Announcement'}
            </h2>
            <form className="admission-form" onSubmit={submitNotice}>
              <div className="admission-fields">
                <label className="field-wide">
                  Notice Title
                  <input name="title" required maxLength={180} defaultValue={editingNotice?.title ?? ''} autoFocus />
                </label>

                <label>
                  Category
                  <select name="category" defaultValue={editingNotice?.category ?? (composerKind === 'class_announcement' ? 'academic' : 'general')}>
                    {NOTICE_CATEGORY_OPTIONS.map(opt => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </label>

                <label>
                  Priority
                  <select name="priority" defaultValue={editingNotice?.priority ?? 'normal'}>
                    <option value="normal">Normal</option>
                    <option value="important">Important</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </label>

                <label>
                  Issuing Department
                  <select name="departmentId" defaultValue={editingNotice?.department_id ?? ''}>
                    <option value="">Central Administration</option>
                    {departments.map(d => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                </label>

                <label>
                  Status / Action
                  <select name="status" defaultValue={editingNotice?.status ?? 'published'}>
                    <option value="published">Publish now</option>
                    <option value="draft">Save as draft</option>
                    {composerKind === 'official' && <option value="in_review">Submit for review</option>}
                  </select>
                </label>

                <label>
                  Academic Year <span>(optional)</span>
                  <select name="academicYearId" defaultValue={editingNotice?.academic_year_id ?? ''}>
                    <option value="">All Academic Years</option>
                    {academicYears.map(y => (
                      <option key={y.id} value={y.id}>{y.name}</option>
                    ))}
                  </select>
                </label>

                <label>
                  Semester <span>(optional)</span>
                  <select name="semesterId" defaultValue={editingNotice?.semester_id ?? ''}>
                    <option value="">All Semesters</option>
                    {semesters.map(s => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </label>

                <label>
                  Target Class <span>(optional)</span>
                  <select name="targetClassId" value={composerClassId} onChange={e => setComposerClassId(e.target.value)}>
                    <option value="">All Classes</option>
                    {classes.map(c => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </label>

                <label>
                  Target Section <span>(optional)</span>
                  <select name="targetSectionId" defaultValue={editingNotice?.target_section_id ?? ''}>
                    <option value="">All Sections</option>
                    {sections
                      .filter(s => !composerClassId || s.class_id === composerClassId)
                      .map(s => (
                        <option key={s.id} value={s.id}>Section {s.code}</option>
                      ))}
                  </select>
                </label>

                <div className="field-wide">
                  <span className="block text-xs font-semibold text-slate-700 mb-2">Target Audiences (select one or more)</span>
                  <div className="flex flex-wrap gap-2">
                    {NOTICE_AUDIENCE_OPTIONS.map(aud => {
                      const active = selectedAudiences.includes(aud.value)
                      return (
                        <button
                          key={aud.value}
                          type="button"
                          onClick={() => toggleAudience(aud.value)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                            active
                              ? 'bg-[#17171A] text-white border-[#17171A]'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          {aud.label}
                        </button>
                      )
                    })}
                  </div>
                </div>

                <label>
                  Publication Date
                  <input name="publishAt" type="datetime-local" />
                </label>

                <label>
                  Expiry Date <span>(optional)</span>
                  <input name="expiresAt" type="datetime-local" />
                </label>

                <label className="field-wide">
                  Full Description <span>(supports headings with #, bullet lists with -, and numbered lists)</span>
                  <textarea
                    name="body"
                    rows={6}
                    maxLength={12000}
                    defaultValue={editingNotice?.body ?? ''}
                    placeholder="Write the full circular text, or attach scanned official notice image(s) / PDF below..."
                  />
                </label>

                {editingNotice && (
                  <label className="field-wide">
                    Change Summary (saved in version history)
                    <input name="changeSummary" maxLength={240} placeholder="e.g., Updated exam venue and reporting time" />
                  </label>
                )}

                <div className="field-wide space-y-2 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="block text-xs font-bold text-slate-800">
                    Scanned Notice / Official Document Attachments (JPEG, PNG, WebP, PDF)
                  </span>
                  <p className="text-[11.5px] text-slate-500">
                    Stored in private institutional storage. Attach signed letters, stamped circulars, or examination routines.
                  </p>
                  {institutionId && (
                    <PrivateFileUpload
                      institutionId={institutionId}
                      entityType="notice"
                      entityId={editingNotice?.id ?? null}
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      label="Upload scanned notice / PDF"
                      onUploaded={f => setUploadedAttachments(prev => [...prev, f])}
                    />
                  )}
                  {uploadedAttachments.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {uploadedAttachments.map((f, i) => (
                        <span key={f.fileId} className="pastel-badge pastel-badge-blue">
                          {f.fileName}
                          <button
                            type="button"
                            className="ml-1.5 font-bold"
                            onClick={() => setUploadedAttachments(prev => prev.filter((_, idx) => idx !== i))}
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <label className="field-wide flex items-center gap-2.5 text-sm font-medium text-slate-800">
                  <input
                    type="checkbox"
                    name="requireAcknowledgement"
                    defaultChecked={Boolean(editingNotice?.require_acknowledgement)}
                    style={{ width: 16, height: 16 }}
                  />
                  Require explicit acknowledgement from recipients (opening alone will not count)
                </label>
              </div>

              {msg && <p className={msgTone === 'error' ? 'form-error' : 'admission-message'}>{msg}</p>}

              <div className="dialog-actions">
                <button type="button" className="outline-button" onClick={() => setComposerOpen(false)} disabled={busy}>
                  Cancel
                </button>
                <button type="submit" className="primary-button" disabled={busy}>
                  {busy ? 'Saving…' : editingNotice ? 'Save updated version' : 'Save notice'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  )
}
