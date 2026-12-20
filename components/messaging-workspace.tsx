'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowRight,
  Building2,
  Check,
  CheckCheck,
  Edit3,
  GraduationCap,
  Link2,
  Lock,
  Mail,
  MessageSquare,
  Phone,
  Plus,
  Search,
  Send,
  ShieldAlert,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react'
import { createSupabaseBrowserClient } from '@/lib/supabase/client'
import {
  createStudyGroup,
  deleteChatMessage,
  editChatMessage,
  generateGroupInvitation,
  markConversationRead,
  recordStudentConcernAlert,
  requestGroupJoinByToken,
  reviewGroupMembership,
  revokeGroupInvitation,
  sendChatMessage,
  startDepartmentConversation,
  startStaffDirectConversation,
  startTeacherParentConversation,
  updateGroupSettings,
} from '@/app/messaging-actions'
import { PrivateFileUpload, openPrivateFile } from '@/components/private-file-upload'
import { hasPermission } from '@/lib/rbac-shared'
import {
  CONCERN_TEMPLATES,
  buildTelHref,
  isDepartmentContactableByRole,
  resolveTeachersForStudent,
  resolveVerifiedGuardiansForStudent,
  type CommunicationConfig,
  type MinimalAssignment,
  type MinimalStaff,
} from '@/lib/institutional-policy'
import type {
  ConversationRecord,
  DepartmentRecord,
  GroupInvitation,
  GroupMembership,
  MessageRecord,
  StudyGroup,
} from '@/lib/erp-types'
import type { Student } from '@/components/library-workspace'
import type { Guardian, GuardianLink } from '@/components/foundation-workspace'
import { PageHeader, PastelBadge, SegmentedTabs } from '@/components/ui/workspace-primitives'
import { useAutoDismiss, useToast } from '@/components/ui/toast-system'

type MessageWithReads = MessageRecord & { read_by_others?: number }

const AVAILABILITY_TONE: Record<string, 'mint' | 'blue' | 'cream' | 'peach' | 'slate'> = {
  available: 'mint',
  in_class: 'blue',
  busy: 'cream',
  on_leave: 'peach',
  unavailable: 'slate',
}

export function MessagingWorkspace({
  email,
  institutionId,
  role,
  currentUserId,
  studyGroups,
  invitations,
  memberships,
  conversations,
  students,
  guardians,
  guardianLinks,
  staff = [],
  classAssignments = [],
  subjectAssignments = [],
  classes = [],
  sections = [],
  subjects = [],
  departments = [],
  commConfig = null,
  onSignIn,
  onBack,
}: {
  email: string | null
  institutionId: string | null
  role: string | null
  currentUserId: string | null
  studyGroups: StudyGroup[]
  invitations: GroupInvitation[]
  memberships: GroupMembership[]
  conversations: ConversationRecord[]
  students: Student[]
  guardians: Guardian[]
  guardianLinks: GuardianLink[]
  staff?: MinimalStaff[]
  classAssignments?: MinimalAssignment[]
  subjectAssignments?: MinimalAssignment[]
  classes?: { id: string; name: string }[]
  sections?: { id: string; code: string }[]
  subjects?: { id: string; name: string; code?: string }[]
  departments?: DepartmentRecord[]
  commConfig?: Partial<CommunicationConfig> | null
  onSignIn: () => void
  onBack: () => void
}) {
  const router = useRouter()
  const isParent = role === 'parent'
  const isTeacher = role === 'teacher'
  const isStudent = role === 'student'
  const canManageGroups = hasPermission(role, 'groups.manage')
  const canJoinGroup = hasPermission(role, 'groups.join')
  const canInitiateTeacherParent =
    hasPermission(role, 'messaging.teacher_parent') && !isParent && !isStudent
  const canUseDirectory = !isStudent && hasPermission(role, 'messaging.directory')
  const canMessagePeers =
    !isStudent &&
    !isParent &&
    ['admin', 'super_admin', 'principal', 'academic_coordinator', 'teacher', 'hr_manager', 'accountant', 'admission_officer', 'librarian', 'staff'].includes(role ?? '')

  const defaultTab = isParent ? 'teachers' : conversations.length > 0 ? 'inbox' : canUseDirectory ? 'departments' : 'inbox'
  const [activeTab, setActiveTab] = useState<'inbox' | 'teachers' | 'departments' | 'colleagues'>(defaultTab)
  const [selectedChildId, setSelectedChildId] = useState(students[0]?.id ?? '')
  const [selectedConvId, setSelectedConvId] = useState(conversations[0]?.id ?? '')
  const [localConvs, setLocalConvs] = useState<ConversationRecord[]>(conversations)
  const [messages, setMessages] = useState<MessageWithReads[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [loadingMsgs, setLoadingMsgs] = useState(false)
  const [msgSearch, setMsgSearch] = useState('')
  const [composer, setComposer] = useState('')
  const [attachIds, setAttachIds] = useState<string[]>([])
  const [attachNames, setAttachNames] = useState<string[]>([])
  const [isAnnouncement, setIsAnnouncement] = useState(false)
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null)
  const [editingBody, setEditingBody] = useState('')
  const [deptSubject, setDeptSubject] = useState('')
  const [deptTarget, setDeptTarget] = useState<DepartmentRecord | null>(null)

  const [dialog, setDialog] = useState<'new_group' | 'join_token' | 'invite' | 'teacher_parent' | 'dept_inquiry' | null>(null)
  const [activeGroupId, setActiveGroupId] = useState('')
  const [joinToken, setJoinToken] = useState('')
  const [generatedToken, setGeneratedToken] = useState('')
  const [tpStudentId, setTpStudentId] = useState('')
  const [tpParentUserId, setTpParentUserId] = useState('')
  const [tpConcernType, setTpConcernType] = useState('')
  const [tpInitialMessage, setTpInitialMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [noticeTone, setNoticeTone] = useState<'info' | 'error'>('info')
  const { showToast } = useToast()
  useAutoDismiss(notice, () => setNotice(''), noticeTone === 'error' ? 'error' : 'success')

  useEffect(() => {
    setLocalConvs(conversations)
  }, [conversations])

  const selectedConv = localConvs.find(c => c.id === selectedConvId) ?? localConvs[0]
  const activeGroup = studyGroups.find(g => g.id === selectedConv?.group_id)
  const selectedChild = students.find(s => s.id === selectedChildId) ?? students[0] ?? null

  // Relationship-derived teachers for the selected child (Parent view ONLY)
  const childTeachers = useMemo(() => {
    if (!isParent || !selectedChild) return []
    return resolveTeachersForStudent({
      student: selectedChild,
      classAssignments,
      subjectAssignments,
      staff,
      classes,
      sections,
      subjects,
    })
  }, [isParent, selectedChild, classAssignments, subjectAssignments, staff, classes, sections, subjects])

  // Relationship-derived verified, non-revoked guardians for Teacher -> Parent modal
  const eligibleGuardians = useMemo(
    () => resolveVerifiedGuardiansForStudent(tpStudentId, guardians, guardianLinks),
    [tpStudentId, guardians, guardianLinks]
  )

  // Role-filtered authorized institutional departments
  const contactableDepartments = useMemo(() => {
    return departments.filter(
      d =>
        d.active &&
        isDepartmentContactableByRole(
          role,
          d.department_type,
          {
            is_contactable_by_parents: d.is_contactable_by_parents,
            is_contactable_by_teachers: d.is_contactable_by_teachers,
            is_contactable_by_students: d.is_contactable_by_students,
          },
          commConfig
        )
    )
  }, [departments, role, commConfig])

  // Staff colleagues directory (strictly hidden from parents & students!)
  const colleagueList = useMemo(() => {
    if (!canMessagePeers) return []
    return staff.filter(
      s =>
        s.employment_status === 'active' &&
        Boolean(s.user_id) &&
        s.user_id !== currentUserId
    )
  }, [canMessagePeers, staff, currentUserId])

  const selectedChildClassName = useMemo(() => {
    if (!selectedChild) return ''
    const cls = classes.find(c => c.id === selectedChild.class_id)
    const sec = selectedChild.section_id ? sections.find(s => s.id === selectedChild.section_id) : null
    if (cls) return `${cls.name}${sec ? ` · Section ${sec.code}` : ''}`
    return selectedChild.program || 'Class pending assignment'
  }, [selectedChild, classes, sections])

  const showStatus = (msg: string, tone: 'info' | 'error' = 'info') => {
    setNoticeTone(tone)
    setNotice(msg)
    showToast(msg, tone === 'error' ? 'error' : 'success')
  }

  const loadMessages = useCallback(
    async (convId: string, before?: string | null, query?: string) => {
      if (!institutionId || !convId) return
      setLoadingMsgs(true)
      try {
        const params = new URLSearchParams({ institutionId, conversationId: convId, limit: '30' })
        if (before) params.set('before', before)
        if (query) params.set('q', query)
        const res = await fetch(`/api/messages?${params.toString()}`)
        const json = (await res.json()) as {
          messages?: MessageWithReads[]
          hasMore?: boolean
          nextCursor?: string | null
        }
        if (res.ok && json.messages) {
          setMessages(prev => (before ? [...json.messages!, ...prev] : json.messages!))
          setHasMore(Boolean(json.hasMore))
          setNextCursor(json.nextCursor ?? null)
        }
      } finally {
        setLoadingMsgs(false)
      }
    },
    [institutionId]
  )

  useEffect(() => {
    if (!selectedConv?.id || !institutionId) return
    loadMessages(selectedConv.id, null, msgSearch)
    markConversationRead(institutionId, selectedConv.id).catch(() => {})
  }, [selectedConv?.id, msgSearch, loadMessages, institutionId])

  useEffect(() => {
    if (!selectedConv?.id) return
    const client = createSupabaseBrowserClient()
    const channel = client
      .channel(`conv:${selectedConv.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${selectedConv.id}`,
        },
        payload => {
          if (payload.eventType === 'INSERT') {
            const row = payload.new as MessageWithReads
            setMessages(prev => (prev.some(m => m.id === row.id) ? prev : [...prev, row]))
          } else if (payload.eventType === 'UPDATE') {
            const row = payload.new as MessageWithReads
            setMessages(prev =>
              row.deleted_at
                ? prev.filter(m => m.id !== row.id)
                : prev.map(m => (m.id === row.id ? { ...m, ...row } : m))
            )
          }
        }
      )
      .subscribe()

    return () => {
      client.removeChannel(channel)
    }
  }, [selectedConv?.id])

  const pendingRequests = memberships.filter(m => m.status === 'pending')

  async function openDirectTeacherChat(teacherUserId: string, teacherName: string) {
    if (!institutionId || !selectedChild || busy) return
    setBusy(true)
    setNotice('')
    const res = await startTeacherParentConversation(institutionId, selectedChild.id, teacherUserId)
    setBusy(false)
    if (res.error) {
      showStatus(res.error, 'error')
      return
    }
    if (res.conversationId) {
      if (!localConvs.some(c => c.id === res.conversationId)) {
        setLocalConvs(prev => [
          {
            id: res.conversationId!,
            conversation_type: 'teacher_parent',
            group_id: null,
            student_id: selectedChild.id,
            context_label: `${selectedChild.full_name} (${selectedChildClassName})`,
            title: `${teacherName} · Re: ${selectedChild.full_name}`,
            created_by: currentUserId || '',
            last_message_at: new Date().toISOString(),
          },
          ...prev,
        ])
      }
      setSelectedConvId(res.conversationId)
      setActiveTab('inbox')
      router.refresh()
    }
  }

  async function openDepartmentChannel(dept: DepartmentRecord, subject?: string) {
    if (!institutionId || busy) return
    setBusy(true)
    setNotice('')
    const res = await startDepartmentConversation(institutionId, {
      departmentId: dept.id,
      studentId: isParent ? selectedChild?.id ?? null : null,
      subject: subject || null,
    })
    setBusy(false)
    if (res.error) {
      showStatus(res.error, 'error')
      return
    }
    if (res.conversationId) {
      if (!localConvs.some(c => c.id === res.conversationId)) {
        setLocalConvs(prev => [
          {
            id: res.conversationId!,
            conversation_type: 'department',
            group_id: null,
            student_id: isParent ? selectedChild?.id ?? null : null,
            department_id: dept.id,
            context_label: isParent && selectedChild ? `${dept.name} · Re: ${selectedChild.full_name}` : dept.name,
            title: subject ? `${dept.name} — ${subject}` : dept.name,
            created_by: currentUserId || '',
            last_message_at: new Date().toISOString(),
          },
          ...prev,
        ])
      }
      setDialog(null)
      setDeptTarget(null)
      setDeptSubject('')
      setSelectedConvId(res.conversationId)
      setActiveTab('inbox')
      router.refresh()
    }
  }

  async function openStaffDirectChat(targetStaff: MinimalStaff) {
    if (!institutionId || !targetStaff.user_id || busy) return
    setBusy(true)
    setNotice('')
    const res = await startStaffDirectConversation(institutionId, targetStaff.user_id)
    setBusy(false)
    if (res.error) {
      showStatus(res.error, 'error')
      return
    }
    if (res.conversationId) {
      if (!localConvs.some(c => c.id === res.conversationId)) {
        setLocalConvs(prev => [
          {
            id: res.conversationId!,
            conversation_type: 'direct_staff',
            group_id: null,
            student_id: null,
            context_label: targetStaff.job_title || targetStaff.employee_type,
            title: targetStaff.full_name,
            created_by: currentUserId || '',
            last_message_at: new Date().toISOString(),
          },
          ...prev,
        ])
      }
      setSelectedConvId(res.conversationId)
      setActiveTab('inbox')
      router.refresh()
    }
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault()
    if (!institutionId || !selectedConv || busy) return
    setBusy(true)
    setNotice('')
    const res = await sendChatMessage(institutionId, {
      conversationId: selectedConv.id,
      body: composer,
      attachmentFileIds: attachIds,
      isAnnouncement,
    })
    setBusy(false)
    if (res.error) showStatus(res.error, 'error')
    else {
      setComposer('')
      setAttachIds([])
      setAttachNames([])
      setIsAnnouncement(false)
      loadMessages(selectedConv.id, null, msgSearch)
    }
  }

  const tabs: { id: 'inbox' | 'teachers' | 'departments' | 'colleagues'; label: string; count?: number }[] = [
    ...(isParent ? [{ id: 'teachers' as const, label: "Child's Teachers", count: childTeachers.length }] : []),
    { id: 'inbox', label: 'Conversations', count: localConvs.length },
    ...(canUseDirectory ? [{ id: 'departments' as const, label: 'Departments', count: contactableDepartments.length }] : []),
    ...(canMessagePeers ? [{ id: 'colleagues' as const, label: 'Staff Directory', count: colleagueList.length }] : []),
  ]

  const channelTypeLabel = (type: ConversationRecord['conversation_type']) => {
    if (type === 'group') return 'Study Group'
    if (type === 'department') return 'Department'
    if (type === 'direct_staff') return 'Staff'
    return 'Teacher–Parent'
  }

  return (
    <>
      <PageHeader
        breadcrumbs={['Communication', isParent ? 'Teacher Messages' : 'Institutional Messaging']}
        title={isParent ? 'Teacher & Department Messages' : 'Institutional Messaging'}
        subtitle={
          isParent
            ? "Message your child's assigned class & subject teachers or authorized institutional departments."
            : 'Relationship-scoped channels for verified parents, teachers, authorized departments, and study groups.'
        }
        badge={<PastelBadge tone="lavender">{isParent ? 'Verified Directory' : 'Relationship-Scoped'}</PastelBadge>}
        actions={
          email ? (
            <>
              {canJoinGroup && (
                <button type="button" className="outline-button" onClick={() => { setNotice(''); setDialog('join_token') }}>
                  <Link2 size={14} /> Join via invite code
                </button>
              )}
              {canInitiateTeacherParent && (
                <button
                  type="button"
                  className="primary-button"
                  onClick={() => {
                    setNotice('')
                    setTpStudentId('')
                    setTpParentUserId('')
                    setTpConcernType('')
                    setTpInitialMessage('')
                    setDialog('teacher_parent')
                  }}
                >
                  <UserPlus size={15} /> Message verified parent
                </button>
              )}
              {canManageGroups && (
                <button type="button" className="outline-button" onClick={() => { setNotice(''); setDialog('new_group') }}>
                  <Plus size={15} /> Study group
                </button>
              )}
            </>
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
            <MessageSquare size={22} />
          </span>
          <h2>Sign in to access institutional messaging</h2>
          <p>Messaging channels are restricted to verified institutional members.</p>
          <button type="button" className="primary-button" onClick={onSignIn}>
            Sign in <ArrowRight size={15} />
          </button>
        </section>
      ) : (
        <>
          {notice && (
            <p className={noticeTone === 'error' ? 'form-error' : 'admission-message'} role={noticeTone === 'error' ? 'alert' : 'status'}>
              {notice}
            </p>
          )}

          {isStudent && (
            <div className="setup-banner">
              <div className="setup-icon">
                <ShieldAlert size={18} />
              </div>
              <div className="setup-text">
                <strong>Student messaging policy</strong>
                <p>
                  Students can participate inside teacher-approved study groups. Private one-to-one messaging between students or departments is disabled.
                </p>
              </div>
            </div>
          )}

          {role === 'accountant' && (
            <div className="setup-banner">
              <div className="setup-icon">
                <Lock size={18} />
              </div>
              <div className="setup-text">
                <strong>Accounts communication scope</strong>
                <p>
                  You can respond to authorized Accounts Department inquiries from parents, teachers, and staff. Private academic and teacher–parent conversations remain strictly isolated.
                </p>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <SegmentedTabs active={activeTab} onChange={id => setActiveTab(id as typeof activeTab)} tabs={tabs} />
            {isParent && students.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-[11.5px] font-semibold uppercase tracking-wider text-slate-500">Child:</span>
                {students.length > 1 ? (
                  <select
                    className="register-select"
                    value={selectedChild?.id ?? ''}
                    onChange={e => setSelectedChildId(e.target.value)}
                    aria-label="Select verified child"
                  >
                    {students.map(s => (
                      <option key={s.id} value={s.id}>
                        {s.full_name} — {s.program}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="pastel-badge pastel-badge-blue">
                    {selectedChild?.full_name} · {selectedChildClassName}
                  </span>
                )}
              </div>
            )}
          </div>

          {canManageGroups && pendingRequests.length > 0 && (
            <section className="panel" style={{ padding: 18 }}>
              <h2 style={{ fontSize: 14, marginBottom: 10 }}>
                Pending group membership approvals ({pendingRequests.length})
              </h2>
              <div className="foundation-list">
                {pendingRequests.map(req => {
                  const grp = studyGroups.find(g => g.id === req.group_id)
                  const stu = students.find(s => s.id === req.student_id)
                  return (
                    <div key={req.id} className="foundation-row">
                      <span>
                        <strong>{stu?.full_name || 'Verified Student'}</strong>
                        <small>Requested to join {grp?.name || 'Group'}</small>
                      </span>
                      <div className="review-actions">
                        <button
                          type="button"
                          onClick={() => reviewGroupMembership(institutionId!, req.id, 'approved').then(() => router.refresh())}
                        >
                          <Check size={12} /> Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => reviewGroupMembership(institutionId!, req.id, 'rejected').then(() => router.refresh())}
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          )}

          {/* ======================= PARENT -> TEACHER DIRECTORY ======================= */}
          {activeTab === 'teachers' && isParent && (
            <section className="flex flex-col gap-4">
              {!selectedChild ? (
                <section className="module-empty panel">
                  <span className="module-icon"><GraduationCap size={22} /></span>
                  <h2>No verified children linked yet</h2>
                  <p>
                    An institutional administrator must link and verify your parent relationship to a student before their assigned teachers appear here.
                  </p>
                </section>
              ) : (
                <>
                  <div className="saas-card p-5 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <div className="w-10 h-10 rounded-lg bg-[#17171A] text-white grid place-items-center font-mono font-medium text-xs shrink-0">
                        {selectedChild.full_name.slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <PastelBadge tone="mint">Verified Child</PastelBadge>
                          <span className="font-mono text-xs text-slate-500">{selectedChild.admission_number}</span>
                        </div>
                        <h2 className="text-[16px] font-bold text-slate-900 mt-0.5">{selectedChild.full_name}</h2>
                        <p className="text-xs text-slate-500">{selectedChildClassName}</p>
                      </div>
                    </div>
                    <div className="text-xs text-slate-500">
                      Showing <strong className="text-slate-900">{childTeachers.length}</strong> assigned teacher{childTeachers.length === 1 ? '' : 's'}
                    </div>
                  </div>

                  {childTeachers.length === 0 ? (
                    <section className="module-empty panel">
                      <span className="module-icon"><Users size={22} /></span>
                      <h2>No teachers assigned to {selectedChild.full_name}&apos;s class yet</h2>
                      <p>
                        Once the College Administrator assigns a class teacher or subject teachers to <strong>{selectedChildClassName}</strong>, they will appear automatically here. You can still contact College Administration or Accounts in the <strong>Departments</strong> tab.
                      </p>
                      {canUseDirectory && (
                        <button type="button" className="outline-button" onClick={() => setActiveTab('departments')}>
                          <Building2 size={14} /> Open Departments Directory
                        </button>
                      )}
                    </section>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                      {childTeachers.map(t => {
                        const telHref = buildTelHref(t.callablePhone)
                        return (
                          <article key={t.staffId} className="saas-card p-5 flex flex-col gap-3.5 justify-between">
                            <div className="flex items-start gap-3">
                              <div className="w-10 h-10 rounded-lg bg-[#EEEDEF] text-[#17171A] font-mono font-medium grid place-items-center text-xs shrink-0 border border-[#D9D7DC]">
                                {t.fullName
                                  .split(/\s+/)
                                  .slice(0, 2)
                                  .map(w => w[0])
                                  .join('')
                                  .toUpperCase()}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <h3 className="text-[14.5px] font-bold text-slate-900 truncate">{t.fullName}</h3>
                                </div>
                                <p className="text-xs text-slate-500 mt-0.5">{t.designation}</p>
                                <div className="flex flex-wrap gap-1.5 mt-2">
                                  {t.isClassTeacher && <PastelBadge tone="blue">Class Teacher</PastelBadge>}
                                  <PastelBadge tone={AVAILABILITY_TONE[t.availabilityStatus] ?? 'slate'}>
                                    {t.availabilityStatus.replace('_', ' ')}
                                  </PastelBadge>
                                </div>
                              </div>
                            </div>

                            <div className="text-xs text-slate-600 space-y-1 bg-slate-50 border border-slate-100 rounded-xl p-3">
                              <div className="flex justify-between gap-2">
                                <span className="text-slate-400 font-medium">Class</span>
                                <span className="font-semibold text-slate-800 text-right">{t.assignedClassName}</span>
                              </div>
                              <div className="flex justify-between gap-2">
                                <span className="text-slate-400 font-medium">Subject(s)</span>
                                <span className="font-semibold text-slate-800 text-right">
                                  {t.subjectNames.length > 0 ? t.subjectNames.join(', ') : 'Class Coordinator'}
                                </span>
                              </div>
                              {t.department && (
                                <div className="flex justify-between gap-2">
                                  <span className="text-slate-400 font-medium">Department</span>
                                  <span className="text-slate-700 text-right">{t.department}</span>
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-2 pt-1">
                              <button
                                type="button"
                                className="primary-button flex-1 justify-center"
                                disabled={busy}
                                onClick={() => openDirectTeacherChat(t.userId, t.fullName)}
                              >
                                <MessageSquare size={14} /> Message
                              </button>
                              {telHref && (
                                <a href={telHref} className="outline-button" title={`Call ${t.fullName}`}>
                                  <Phone size={14} /> Call
                                </a>
                              )}
                            </div>
                          </article>
                        )
                      })}
                    </div>
                  )}
                </>
              )}
            </section>
          )}

          {/* ======================= INSTITUTIONAL DEPARTMENTS DIRECTORY ======================= */}
          {activeTab === 'departments' && canUseDirectory && (
            <section className="flex flex-col gap-4">
              {isParent && (
                <div className="setup-banner">
                  <div className="setup-icon">
                    <Building2 size={18} />
                  </div>
                  <div className="setup-text">
                    <strong>Authorized departmental inquiries</strong>
                    <p>
                      Contact official institutional departments (such as Accounts for tuition invoices, Admissions, or College Administration). Messages are routed securely to authorized staff — private employee numbers and financial records are never exposed.
                    </p>
                  </div>
                </div>
              )}

              {contactableDepartments.length === 0 ? (
                <section className="module-empty panel">
                  <span className="module-icon"><Building2 size={22} /></span>
                  <h2>No departments configured for messaging yet</h2>
                  <p>
                    The College Administrator can create institutional departments (Accounts, Admissions, HR, Administration, Academic Coordinators) inside <strong>Institution Setup → Departments</strong>.
                  </p>
                </section>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {contactableDepartments.map(dept => {
                    const deptTel = buildTelHref(dept.contact_phone)
                    return (
                      <article key={dept.id} className="saas-card p-5 flex flex-col gap-3.5 justify-between">
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <span className="font-mono text-[11px] font-semibold text-slate-500 uppercase">{dept.code}</span>
                            <PastelBadge tone={dept.department_type === 'accounts' ? 'mint' : dept.department_type === 'administration' ? 'blue' : 'lavender'}>
                              {dept.department_type}
                            </PastelBadge>
                          </div>
                          <h3 className="text-[15px] font-bold text-slate-900">{dept.name}</h3>
                          <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                            {dept.description || `Official ${dept.department_type} inquiry channel.`}
                          </p>
                          {(dept.office_location || dept.contact_email) && (
                            <div className="mt-3 pt-3 border-t border-slate-100 space-y-1 text-xs text-slate-600">
                              {dept.office_location && <div>Office: <strong className="text-slate-800">{dept.office_location}</strong></div>}
                              {dept.contact_email && (
                                <div className="flex items-center gap-1.5">
                                  <Mail size={12} className="text-slate-400" />
                                  <span className="truncate">{dept.contact_email}</span>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            className="primary-button flex-1 justify-center"
                            disabled={busy}
                            onClick={() => {
                              setDeptTarget(dept)
                              setDeptSubject(dept.department_type === 'accounts' ? 'Tuition / Fee Inquiry' : '')
                              setDialog('dept_inquiry')
                            }}
                          >
                            <MessageSquare size={14} /> Message dept
                          </button>
                          {deptTel && (
                            <a href={deptTel} className="outline-button" title={`Call ${dept.name}`}>
                              <Phone size={14} /> Call
                            </a>
                          )}
                        </div>
                      </article>
                    )
                  })}
                </div>
              )}
            </section>
          )}

          {/* ======================= STAFF COLLEAGUES DIRECTORY ======================= */}
          {activeTab === 'colleagues' && canMessagePeers && (
            <section className="saas-card p-5 flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[16px] font-bold text-slate-900">Authorized Institutional Staff</h2>
                  <p className="text-xs text-slate-500">Connect with active teachers, coordinators, and department personnel.</p>
                </div>
                <span className="text-xs text-slate-500">{colleagueList.length} active staff account{colleagueList.length === 1 ? '' : 's'}</span>
              </div>
              {colleagueList.length === 0 ? (
                <div className="empty-row">No other linked active staff accounts found.</div>
              ) : (
                <div className="foundation-list">
                  {colleagueList.map(member => (
                    <div key={member.id} className="foundation-row">
                      <span>
                        <strong>{member.full_name}</strong>
                        <small>
                          {member.job_title || member.employee_type}
                          {member.department ? ` · ${member.department}` : ''}
                        </small>
                      </span>
                      <div className="flex items-center gap-2">
                        <PastelBadge tone={member.employee_type === 'teacher' ? 'blue' : 'slate'}>
                          {member.employee_type}
                        </PastelBadge>
                        <button
                          type="button"
                          className="outline-button"
                          style={{ padding: '5px 12px', fontSize: 12 }}
                          disabled={busy}
                          onClick={() => openStaffDirectChat(member)}
                        >
                          <MessageSquare size={13} /> Message
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* ======================= CONVERSATION INBOX ======================= */}
          {activeTab === 'inbox' && (
            <div className="grid grid-cols-1 lg:grid-cols-[310px_1fr] gap-4">
              <section className="panel" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <strong style={{ fontSize: 11.5, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--muted)' }}>
                  Authorized channels ({localConvs.length})
                </strong>
                {localConvs.length === 0 ? (
                  <div className="empty-row" style={{ padding: 16 }}>
                    {isParent
                      ? "No conversations yet. Select a teacher from Child's Teachers or a department to start."
                      : 'No active conversations yet.'}
                  </div>
                ) : (
                  localConvs.map(conv => (
                    <button
                      key={conv.id}
                      type="button"
                      className={`editorial-item-card ${selectedConv?.id === conv.id ? 'active' : ''}`}
                      style={{
                        borderColor: selectedConv?.id === conv.id ? 'var(--navy)' : undefined,
                        background: selectedConv?.id === conv.id ? 'var(--navy-soft)' : undefined,
                        textAlign: 'left',
                      }}
                      onClick={() => setSelectedConvId(conv.id)}
                    >
                      <div className="editorial-item-top">
                        <span className="status-pill">{channelTypeLabel(conv.conversation_type)}</span>
                        <small className="mono">{conv.last_message_at.slice(5, 16).replace('T', ' ')}</small>
                      </div>
                      <div className="editorial-item-title">{conv.title || 'Conversation'}</div>
                      {conv.context_label && (
                        <small style={{ color: 'var(--muted)', display: 'block', marginTop: 2 }}>
                          {conv.context_label}
                        </small>
                      )}
                    </button>
                  ))
                )}

                {canManageGroups && studyGroups.length > 0 && (
                  <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border-soft)' }}>
                    <strong style={{ fontSize: 11, color: 'var(--muted)', display: 'block', marginBottom: 8 }}>
                      MANAGE STUDY GROUPS
                    </strong>
                    {studyGroups.map(g => (
                      <div key={g.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, fontSize: 12 }}>
                        <span className="truncate">{g.name} {g.is_closed ? '(Closed)' : ''}</span>
                        <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                          <button
                            type="button"
                            className="text-button"
                            style={{ fontSize: 11 }}
                            onClick={() => {
                              setActiveGroupId(g.id)
                              setGeneratedToken('')
                              setDialog('invite')
                            }}
                          >
                            Invite
                          </button>
                          <button
                            type="button"
                            className="text-button"
                            style={{ fontSize: 11 }}
                            onClick={() => updateGroupSettings(institutionId!, g.id, { isClosed: !g.is_closed }).then(() => router.refresh())}
                          >
                            {g.is_closed ? 'Reopen' : 'Close'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="panel" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12, minHeight: 480 }}>
                {!selectedConv ? (
                  <div className="empty-row" style={{ margin: 'auto' }}>
                    {isParent
                      ? "Choose a teacher from Child's Teachers or select a conversation."
                      : 'Select a conversation or start an authorized channel.'}
                  </div>
                ) : (
                  <>
                    <div className="library-toolbar" style={{ padding: 0, borderBottom: '1px solid var(--border-soft)', paddingBottom: 10 }}>
                      <div>
                        <h2 style={{ fontSize: 16 }}>{selectedConv.title}</h2>
                        <small style={{ color: 'var(--muted)' }}>
                          {channelTypeLabel(selectedConv.conversation_type)}
                          {selectedConv.context_label ? ` · ${selectedConv.context_label}` : ''}
                          {activeGroup?.is_closed ? ' · Closed' : ''}
                        </small>
                      </div>
                      <label className="library-search" style={{ width: 210 }}>
                        <Search size={14} />
                        <input value={msgSearch} onChange={e => setMsgSearch(e.target.value)} placeholder="Search messages…" />
                      </label>
                    </div>

                    {hasMore && (
                      <button
                        type="button"
                        className="outline-button"
                        style={{ alignSelf: 'center', fontSize: 12 }}
                        disabled={loadingMsgs}
                        onClick={() => loadMessages(selectedConv.id, nextCursor, msgSearch)}
                      >
                        Load earlier messages
                      </button>
                    )}

                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 380, overflowY: 'auto', paddingRight: 4 }}>
                      {messages.length === 0 ? (
                        <div className="empty-row">No messages yet. Start the conversation below.</div>
                      ) : (
                        messages.map(m => {
                          const isMine = m.sender_user_id === currentUserId
                          const senderStaff = staff.find(s => s.user_id === m.sender_user_id)
                          const senderGuardian = guardians.find(g => g.user_id === m.sender_user_id)
                          const senderName = isMine ? 'You' : senderStaff?.full_name || senderGuardian?.full_name || 'Participant'
                          return (
                            <div
                              key={m.id}
                              style={{
                                alignSelf: isMine ? 'flex-end' : 'flex-start',
                                maxWidth: '78%',
                                padding: '10px 14px',
                                borderRadius: 14,
                                background: m.is_announcement ? 'var(--warning-bg)' : isMine ? 'var(--navy)' : 'var(--surface-soft)',
                                color: isMine && !m.is_announcement ? '#fff' : 'var(--text)',
                                border: '1px solid var(--border-soft)',
                              }}
                            >
                              {!isMine && (
                                <div style={{ fontSize: 10.5, fontWeight: 700, opacity: 0.7, marginBottom: 3 }}>
                                  {senderName}
                                </div>
                              )}
                              {m.is_announcement && (
                                <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', marginBottom: 4 }}>
                                  Concern / Announcement
                                </div>
                              )}
                              {editingMsgId === m.id ? (
                                <div style={{ display: 'flex', gap: 6 }}>
                                  <input value={editingBody} onChange={e => setEditingBody(e.target.value)} style={{ color: '#000', padding: '4px 8px', borderRadius: 6 }} />
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await editChatMessage(institutionId!, m.id, editingBody)
                                      setEditingMsgId(null)
                                      loadMessages(selectedConv.id, null, msgSearch)
                                    }}
                                  >
                                    Save
                                  </button>
                                </div>
                              ) : (
                                <p style={{ fontSize: 13.5, lineHeight: 1.45, whiteSpace: 'pre-wrap' }}>{m.body}</p>
                              )}
                              {m.attachment_file_ids?.length > 0 && (
                                <div style={{ marginTop: 6, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                  {m.attachment_file_ids.map((fid, i) => (
                                    <button
                                      key={fid}
                                      type="button"
                                      className="text-button"
                                      style={{ fontSize: 11, color: isMine && !m.is_announcement ? '#dbeafe' : 'var(--navy)' }}
                                      onClick={() => openPrivateFile(fid)}
                                    >
                                      Attachment #{i + 1}
                                    </button>
                                  ))}
                                </div>
                              )}
                              <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 4, fontSize: 10.5, opacity: 0.78 }}>
                                <span className="mono">{m.created_at.slice(0, 16).replace('T', ' ')}</span>
                                {m.edited_at && <span>(edited)</span>}
                                {isMine && (
                                  <span title={(m.read_by_others ?? 0) > 0 ? 'Read' : 'Sent'}>
                                    {(m.read_by_others ?? 0) > 0 ? <CheckCheck size={12} /> : <Check size={12} />}
                                  </span>
                                )}
                                {isMine && (
                                  <button type="button" onClick={() => { setEditingMsgId(m.id); setEditingBody(m.body) }} title="Edit message">
                                    <Edit3 size={11} />
                                  </button>
                                )}
                                {(isMine || canManageGroups) && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await deleteChatMessage(institutionId!, m.id)
                                      loadMessages(selectedConv.id, null, msgSearch)
                                    }}
                                    title="Delete message"
                                  >
                                    <Trash2 size={11} />
                                  </button>
                                )}
                              </div>
                            </div>
                          )
                        })
                      )}
                    </div>

                    <form onSubmit={handleSend} style={{ display: 'flex', flexDirection: 'column', gap: 8, borderTop: '1px solid var(--border-soft)', paddingTop: 10 }}>
                      {attachNames.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {attachNames.map((n, i) => (
                            <span key={`${n}-${i}`} className="pastel-badge pastel-badge-blue">
                              {n}
                              <button
                                type="button"
                                className="ml-1"
                                onClick={() => {
                                  setAttachIds(prev => prev.filter((_, idx) => idx !== i))
                                  setAttachNames(prev => prev.filter((_, idx) => idx !== i))
                                }}
                              >
                                ×
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                      <div style={{ display: 'flex', gap: 8 }}>
                        <input
                          value={composer}
                          onChange={e => setComposer(e.target.value)}
                          placeholder={activeGroup?.is_closed ? 'Group is closed' : 'Write a message…'}
                          disabled={busy || activeGroup?.is_closed}
                          style={{ flex: 1, padding: '10px 14px', borderRadius: 12, border: '1px solid var(--border-soft)' }}
                        />
                        <button type="submit" className="primary-button" disabled={busy || activeGroup?.is_closed}>
                          <Send size={14} /> Send
                        </button>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                        {institutionId && (
                          <PrivateFileUpload
                            institutionId={institutionId}
                            entityType="group_message"
                            entityId={selectedConv.id}
                            label="Attach file / image / PDF"
                            onUploaded={f => {
                              setAttachIds(prev => [...prev, f.fileId])
                              setAttachNames(prev => [...prev, f.fileName])
                            }}
                          />
                        )}
                        {canManageGroups && selectedConv.conversation_type === 'group' && (
                          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                            <input type="checkbox" checked={isAnnouncement} onChange={e => setIsAnnouncement(e.target.checked)} />
                            Mark as group announcement
                          </label>
                        )}
                      </div>
                    </form>
                  </>
                )}
              </section>
            </div>
          )}
        </>
      )}

      {/* ======================= DEPARTMENT INQUIRY MODAL ======================= */}
      {dialog === 'dept_inquiry' && deptTarget && (
        <div className="modal-backdrop" onClick={() => !busy && setDialog(null)}>
          <section className="admission-dialog" role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}>
            <button type="button" className="icon-button close" onClick={() => setDialog(null)}><X size={18} /></button>
            <p className="eyebrow">DEPARTMENTAL CHANNEL</p>
            <h2>Contact {deptTarget.name}</h2>
            <p className="login-copy">
              Your message will be routed securely to authorized {deptTarget.name} staff.
              {isParent && selectedChild ? ` Child context: ${selectedChild.full_name}.` : ''}
            </p>
            <form
              className="admission-form"
              onSubmit={e => {
                e.preventDefault()
                openDepartmentChannel(deptTarget, deptSubject)
              }}
            >
              <div className="admission-fields">
                <label className="field-wide">
                  Inquiry topic
                  <input
                    value={deptSubject}
                    onChange={e => setDeptSubject(e.target.value)}
                    placeholder={deptTarget.department_type === 'accounts' ? 'e.g., Tuition Invoice Question' : 'Brief subject line'}
                    maxLength={80}
                  />
                </label>
              </div>
              <div className="dialog-actions">
                <button type="button" className="outline-button" onClick={() => setDialog(null)} disabled={busy}>Cancel</button>
                <button type="submit" className="primary-button" disabled={busy}>
                  {busy ? 'Opening…' : 'Open channel'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* ======================= NEW STUDY GROUP MODAL ======================= */}
      {dialog === 'new_group' && canManageGroups && (
        <div className="modal-backdrop" onClick={() => !busy && setDialog(null)}>
          <section className="admission-dialog" role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}>
            <button type="button" className="icon-button close" onClick={() => setDialog(null)}><X size={18} /></button>
            <p className="eyebrow">TEACHER-MANAGED GROUP</p>
            <h2>Create study group</h2>
            <form
              className="admission-form"
              onSubmit={async e => {
                e.preventDefault()
                setBusy(true)
                const res = await createStudyGroup(institutionId!, new FormData(e.currentTarget))
                setBusy(false)
                if (res.error) showStatus(res.error, 'error')
                else {
                  setDialog(null)
                  showStatus('Study group created.')
                  router.refresh()
                }
              }}
            >
              <div className="admission-fields">
                <label className="field-wide">Group name<input name="name" required maxLength={120} /></label>
                <label className="field-wide">Description<textarea name="description" rows={3} maxLength={400} /></label>
              </div>
              <div className="dialog-actions">
                <button type="button" className="outline-button" onClick={() => setDialog(null)}>Cancel</button>
                <button type="submit" className="primary-button" disabled={busy}>Create group</button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* ======================= JOIN BY TOKEN MODAL ======================= */}
      {dialog === 'join_token' && (
        <div className="modal-backdrop" onClick={() => !busy && setDialog(null)}>
          <section className="admission-dialog" role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}>
            <button type="button" className="icon-button close" onClick={() => setDialog(null)}><X size={18} /></button>
            <p className="eyebrow">GROUP INVITATION</p>
            <h2>Request group membership</h2>
            <p className="login-copy">Verified active students can request to join using a teacher invitation code. Access begins after teacher approval.</p>
            <form
              className="admission-form"
              onSubmit={async e => {
                e.preventDefault()
                setBusy(true)
                const res = await requestGroupJoinByToken(institutionId!, joinToken)
                setBusy(false)
                if (res.error) showStatus(res.error, 'error')
                else {
                  setDialog(null)
                  setJoinToken('')
                  showStatus(`Membership request submitted for ${res.groupName}. Awaiting teacher approval.`)
                  router.refresh()
                }
              }}
            >
              <div className="admission-fields">
                <label className="field-wide">
                  Invitation code
                  <input value={joinToken} onChange={e => setJoinToken(e.target.value)} required placeholder="SCOPE-..." />
                </label>
              </div>
              <div className="dialog-actions">
                <button type="button" className="outline-button" onClick={() => setDialog(null)}>Cancel</button>
                <button type="submit" className="primary-button" disabled={busy}>Request to join</button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* ======================= INVITE CODES MODAL ======================= */}
      {dialog === 'invite' && activeGroupId && (
        <div className="modal-backdrop" onClick={() => setDialog(null)}>
          <section className="admission-dialog" role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}>
            <button type="button" className="icon-button close" onClick={() => setDialog(null)}><X size={18} /></button>
            <p className="eyebrow">GROUP INVITE LINKS</p>
            <h2>Manage invitation codes</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <button
                type="button"
                className="primary-button"
                onClick={async () => {
                  const res = await generateGroupInvitation(institutionId!, activeGroupId, 72, 100)
                  if (res.token) setGeneratedToken(res.token)
                  router.refresh()
                }}
              >
                <Users size={14} /> Generate 72-hour invite code
              </button>
              {generatedToken && (
                <div className="admission-message" data-persistent="true">
                  Invite code: <strong className="mono">{generatedToken}</strong>
                </div>
              )}
              <div className="foundation-list">
                {invitations
                  .filter(i => i.group_id === activeGroupId)
                  .map(inv => (
                    <div key={inv.id} className="foundation-row">
                      <span>
                        <strong className="mono">{inv.token}</strong>
                        <small>Uses: {inv.uses_count}{inv.max_uses ? `/${inv.max_uses}` : ''} · {inv.revoked_at ? 'Revoked' : 'Active'}</small>
                      </span>
                      {!inv.revoked_at && (
                        <button type="button" className="outline-button" onClick={() => revokeGroupInvitation(institutionId!, inv.id).then(() => router.refresh())}>
                          Revoke
                        </button>
                      )}
                    </div>
                  ))}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* ======================= TEACHER -> PARENT CONCERN MODAL ======================= */}
      {dialog === 'teacher_parent' && canInitiateTeacherParent && (
        <div className="modal-backdrop" onClick={() => !busy && setDialog(null)}>
          <section className="admission-dialog" role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}>
            <button type="button" className="icon-button close" onClick={() => setDialog(null)}><X size={18} /></button>
            <p className="eyebrow">TEACHER → PARENT COMMUNICATION</p>
            <h2>Message verified guardian</h2>
            <p className="login-copy">
              Select an assigned student to view only their verified, active parents or guardians.
            </p>
            <form
              className="admission-form"
              onSubmit={async e => {
                e.preventDefault()
                setBusy(true)
                setNotice('')
                const res = await startTeacherParentConversation(institutionId!, tpStudentId, tpParentUserId)
                if (res.error) {
                  setBusy(false)
                  showStatus(res.error, 'error')
                  return
                }
                if (res.conversationId) {
                  if (tpInitialMessage.trim()) {
                    const sendRes = await sendChatMessage(institutionId!, {
                      conversationId: res.conversationId,
                      body: tpConcernType ? `[${tpConcernType}] ${tpInitialMessage.trim()}` : tpInitialMessage.trim(),
                      isAnnouncement: Boolean(tpConcernType),
                    })
                    if (sendRes.error) showStatus(sendRes.error, 'error')
                    else {
                      if (tpConcernType) {
                        const tpl = CONCERN_TEMPLATES.find(t => t.id === tpConcernType)
                        await recordStudentConcernAlert(institutionId!, {
                          studentId: tpStudentId,
                          conversationId: res.conversationId,
                          concernType: tpConcernType,
                          severity: tpl?.severity ?? 'normal',
                          message: tpInitialMessage.trim(),
                        })
                      }
                      showStatus(
                        tpConcernType
                          ? 'Guardian concern alert sent, audited, and delivered in-app.'
                          : 'Message delivered in-app.'
                      )
                    }
                  }
                  setSelectedConvId(res.conversationId)
                  setActiveTab('inbox')
                  setTpConcernType('')
                  setTpInitialMessage('')
                  setDialog(null)
                  router.refresh()
                }
                setBusy(false)
              }}
            >
              <div className="admission-fields">
                <label className="field-wide">
                  Assigned student
                  <select value={tpStudentId} onChange={e => { setTpStudentId(e.target.value); setTpParentUserId('') }} required>
                    <option value="">Select assigned student</option>
                    {students.map(s => (
                      <option key={s.id} value={s.id}>{s.full_name} ({s.admission_number})</option>
                    ))}
                  </select>
                </label>
                <label className="field-wide">
                  Verified parent / guardian
                  <select value={tpParentUserId} onChange={e => setTpParentUserId(e.target.value)} required disabled={!tpStudentId || eligibleGuardians.length === 0}>
                    <option value="">
                      {!tpStudentId
                        ? 'Select a student first'
                        : eligibleGuardians.length === 0
                          ? 'No verified guardians linked to this student'
                          : 'Select verified guardian'}
                    </option>
                    {eligibleGuardians.map(g => (
                      <option key={g.id} value={g.user_id!}>{g.full_name} ({g.relationship || 'Guardian'})</option>
                    ))}
                  </select>
                </label>
                <label className="field-wide">
                  Concern template (optional)
                  <select
                    value={tpConcernType}
                    onChange={e => {
                      const val = e.target.value
                      setTpConcernType(val)
                      const stuName = students.find(s => s.id === tpStudentId)?.full_name || 'your ward'
                      const tpl = CONCERN_TEMPLATES.find(t => t.id === val)
                      if (tpl) setTpInitialMessage(tpl.template(stuName))
                    }}
                  >
                    <option value="">General message (no concern log)</option>
                    {CONCERN_TEMPLATES.map(t => (
                      <option key={t.id} value={t.id}>{t.label}</option>
                    ))}
                  </select>
                </label>
                <label className="field-wide">
                  Message to guardian
                  <textarea
                    rows={4}
                    maxLength={2000}
                    value={tpInitialMessage}
                    onChange={e => setTpInitialMessage(e.target.value)}
                    placeholder="Write or customize your message..."
                  />
                </label>
              </div>
              <div className="dialog-actions">
                <button type="button" className="outline-button" onClick={() => setDialog(null)} disabled={busy}>Cancel</button>
                <button type="submit" className="primary-button" disabled={busy || eligibleGuardians.length === 0}>
                  {busy ? 'Sending…' : tpInitialMessage.trim() ? 'Open & send message' : 'Open channel'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  )
}
