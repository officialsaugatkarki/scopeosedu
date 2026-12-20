'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Lock, Plus, Save, ShieldCheck, UserPlus } from 'lucide-react'
import {
  assignCustomRoleToUser,
  createStaffAccountWithInvitation,
  saveCustomRole,
} from '@/app/custom-roles-actions'
import {
  DATA_SCOPES,
  PERMISSION_ACTIONS,
  PERMISSION_MODULES,
  ROLE_TEMPLATES,
  expandTemplatePermissions,
  type DataScope,
  type ModulePermissionGrant,
  type PermissionActionKey,
} from '@/lib/permissions-builder'
import type { DepartmentRecord } from '@/lib/erp-types'
import { PastelBadge } from '@/components/ui/workspace-primitives'

export type CustomRoleRow = {
  id: string
  name: string
  slug: string
  description: string | null
  base_role: string
  template_key: string | null
  active: boolean
}

export type StaffInvitationRow = {
  id: string
  email: string
  full_name: string
  designation: string | null
  base_role: string
  status: string
  created_at: string
  provider_message: string | null
}

const ACTION_FIELD_MAP: Record<PermissionActionKey, keyof Omit<ModulePermissionGrant, 'module_key' | 'data_scope'>> = {
  view: 'can_view',
  create: 'can_create',
  edit: 'can_edit',
  delete: 'can_delete',
  approve: 'can_approve',
  publish: 'can_publish',
  export: 'can_export',
  manage: 'can_manage',
}

export function CustomRolesAndAccountsPanel({
  institutionId,
  customRoles = [],
  invitations = [],
  departments = [],
  memberships = [],
  onNotify,
}: {
  institutionId: string
  customRoles?: CustomRoleRow[]
  invitations?: StaffInvitationRow[]
  departments?: DepartmentRecord[]
  memberships?: { id: string; user_id: string; role: string; active: boolean }[]
  onNotify: (msg: string, tone: 'success' | 'error') => void
}) {
  const router = useRouter()
  const [roleName, setRoleName] = useState('')
  const [roleDesc, setRoleDesc] = useState('')
  const [baseRole, setBaseRole] = useState('staff')
  const [templateKey, setTemplateKey] = useState('')
  const [matrix, setMatrix] = useState<ModulePermissionGrant[]>(() => expandTemplatePermissions(''))
  const [busy, setBusy] = useState(false)

  const applyTemplate = (key: string) => {
    setTemplateKey(key)
    const tpl = ROLE_TEMPLATES.find(t => t.key === key)
    if (!tpl) return
    setRoleName(tpl.name)
    setRoleDesc(tpl.description)
    setBaseRole(tpl.baseRole)
    setMatrix(expandTemplatePermissions(key))
  }

  const toggleAction = (moduleKey: string, action: PermissionActionKey) => {
    const field = ACTION_FIELD_MAP[action]
    setMatrix(prev =>
      prev.map(row => (row.module_key === moduleKey ? { ...row, [field]: !row[field] } : row))
    )
  }

  const setScope = (moduleKey: string, scope: DataScope) => {
    setMatrix(prev =>
      prev.map(row => (row.module_key === moduleKey ? { ...row, data_scope: scope } : row))
    )
  }

  return (
    <div className="foundation-content">
      {/* 1. Custom Staff Account Creation */}
      <section className="panel foundation-panel space-y-4">
        <div className="panel-heading">
          <div>
            <h2>Create Institutional Staff Account</h2>
            <p>Provision accounts for Examination Controllers, HR Assistants, Finance Officers, Wardens, or custom roles with secure email invitation.</p>
          </div>
          <UserPlus size={18} />
        </div>
        <form
          className="admission-form"
          onSubmit={async e => {
            e.preventDefault()
            setBusy(true)
            const formEl = e.currentTarget
            const res = await createStaffAccountWithInvitation(institutionId, new FormData(formEl))
            setBusy(false)
            if (res.error) onNotify(res.error, 'error')
            else {
              formEl.reset()
              onNotify(res.message || 'Account invitation created.', 'success')
              router.refresh()
            }
          }}
        >
          <div className="admission-fields">
            <label>Full Name *<input name="fullName" required maxLength={150} /></label>
            <label>Official Email *<input name="email" type="email" required maxLength={254} /></label>
            <label>Contact Number<input name="phone" maxLength={40} /></label>
            <label>Designation<input name="designation" placeholder="e.g., Examination Controller" maxLength={80} /></label>
            <label>Department
              <select name="departmentId" defaultValue="">
                <option value="">Optional</option>
                {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </label>
            <label>Employee ID (optional)<input name="employeeNumber" placeholder="EMP-..." maxLength={40} /></label>
            <label>Base Permission Role
              <select name="baseRole" defaultValue="staff">
                <option value="principal">Principal</option>
                <option value="academic_coordinator">Academic Coordinator</option>
                <option value="accountant">Accounts Admin</option>
                <option value="hr_manager">HR Manager</option>
                <option value="admission_officer">Admission Officer</option>
                <option value="teacher">Teacher</option>
                <option value="librarian">Librarian</option>
                <option value="staff">Staff / Custom</option>
              </select>
            </label>
            <label>Custom Role Profile
              <select name="customRoleId" defaultValue="">
                <option value="">None (use base role only)</option>
                {customRoles.filter(r => r.active).map(r => (
                  <option key={r.id} value={r.id}>{r.name}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="dialog-actions">
            <button type="submit" className="primary-button" disabled={busy}>
              <Plus size={14} /> {busy ? 'Inviting…' : 'Create & Send Invitation'}
            </button>
          </div>
        </form>

        {invitations.length > 0 && (
          <div className="foundation-list pt-3 border-t border-slate-100">
            <strong className="text-[11px] uppercase tracking-wider text-slate-500">Invitation Tracker ({invitations.length})</strong>
            {invitations.slice(0, 10).map(inv => (
              <div key={inv.id} className="foundation-row">
                <span>
                  <strong>{inv.full_name} · {inv.email}</strong>
                  <small>{inv.designation || inv.base_role} · {inv.created_at.slice(0, 10)}{inv.provider_message ? ` · ${inv.provider_message}` : ''}</small>
                </span>
                <PastelBadge tone={inv.status === 'sent' || inv.status === 'accepted' ? 'mint' : 'cream'}>{inv.status}</PastelBadge>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 2. Role Templates & Granular Permission Builder */}
      <section className="panel foundation-panel space-y-4">
        <div className="panel-heading">
          <div>
            <h2>Custom Role &amp; Permission Builder (23 Modules)</h2>
            <p>Start from a ready-made template or customize granular module actions and data scopes. Administrators cannot grant permissions beyond their authority.</p>
          </div>
          <ShieldCheck size={18} />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {ROLE_TEMPLATES.map(tpl => (
            <button
              key={tpl.key}
              type="button"
              onClick={() => applyTemplate(tpl.key)}
              className={`px-2.5 py-1.5 rounded-lg text-[11.5px] font-semibold border transition-colors ${
                templateKey === tpl.key
                  ? 'bg-[#17171A] text-white border-[#17171A]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {tpl.name}
            </button>
          ))}
        </div>

        <div className="admission-fields">
          <label>Custom Role Name *<input value={roleName} onChange={e => setRoleName(e.target.value)} placeholder="e.g., Examination Controller" /></label>
          <label>Underlying Base Role
            <select value={baseRole} onChange={e => setBaseRole(e.target.value)}>
              <option value="academic_coordinator">Academic Coordinator</option>
              <option value="accountant">Accounts</option>
              <option value="hr_manager">HR</option>
              <option value="admission_officer">Admissions</option>
              <option value="librarian">Library</option>
              <option value="teacher">Teacher</option>
              <option value="staff">Staff</option>
            </select>
          </label>
          <label className="field-wide">Description<input value={roleDesc} onChange={e => setRoleDesc(e.target.value)} placeholder="Role scope and operational responsibilities" /></label>
        </div>

        <div className="admission-table-wrap border border-slate-200 rounded-xl overflow-hidden max-h-96 overflow-y-auto">
          <table className="admission-table text-[11.5px]">
            <thead>
              <tr>
                <th>MODULE</th>
                {PERMISSION_ACTIONS.map(a => (
                  <th key={a} style={{ textTransform: 'uppercase', textAlign: 'center' }}>{a}</th>
                ))}
                <th>DATA SCOPE</th>
              </tr>
            </thead>
            <tbody>
              {PERMISSION_MODULES.map(mod => {
                const row = matrix.find(r => r.module_key === mod.key)!
                return (
                  <tr key={mod.key}>
                    <td><strong>{mod.label}</strong></td>
                    {PERMISSION_ACTIONS.map(act => {
                      const field = ACTION_FIELD_MAP[act]
                      return (
                        <td key={act} style={{ textAlign: 'center' }}>
                          <input
                            type="checkbox"
                            checked={Boolean(row[field])}
                            onChange={() => toggleAction(mod.key, act)}
                            aria-label={`${mod.label} ${act}`}
                          />
                        </td>
                      )
                    })}
                    <td>
                      <select
                        className="register-select"
                        style={{ padding: '3px 6px', fontSize: 11 }}
                        value={row.data_scope}
                        onChange={e => setScope(mod.key, e.target.value as DataScope)}
                      >
                        {DATA_SCOPES.map(sc => (
                          <option key={sc} value={sc}>{sc}</option>
                        ))}
                      </select>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11.5px] text-slate-500">
            <Lock size={13} /> Platform Super Admin controls and self-elevation are permanently blocked.
          </span>
          <button
            type="button"
            className="primary-button"
            disabled={busy || !roleName.trim()}
            onClick={async () => {
              setBusy(true)
              const res = await saveCustomRole(institutionId, {
                name: roleName,
                description: roleDesc,
                baseRole,
                templateKey: templateKey || null,
                permissions: matrix,
              })
              setBusy(false)
              if (res.error) onNotify(res.error, 'error')
              else {
                onNotify(`Custom role "${roleName}" saved and audited.`, 'success')
                router.refresh()
              }
            }}
          >
            <Save size={14} /> {busy ? 'Saving…' : 'Save Custom Role'}
          </button>
        </div>

        {customRoles.length > 0 && (
          <div className="pt-4 border-t border-slate-100 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Saved Custom Roles ({customRoles.length})</h3>
            <div className="foundation-list">
              {customRoles.map(r => (
                <div key={r.id} className="foundation-row">
                  <span>
                    <strong>{r.name}</strong>
                    <small>{r.description || `Base role: ${r.base_role}`}</small>
                  </span>
                  <PastelBadge tone="lavender">{r.base_role}</PastelBadge>
                </div>
              ))}
            </div>

            {memberships.length > 0 && (
              <form
                className="foundation-inline-form"
                onSubmit={async e => {
                  e.preventDefault()
                  const fd = new FormData(e.currentTarget)
                  setBusy(true)
                  const res = await assignCustomRoleToUser(institutionId, String(fd.get('userId')), String(fd.get('roleId')))
                  setBusy(false)
                  if (res.error) onNotify(res.error, 'error')
                  else {
                    onNotify('Custom role assigned.', 'success')
                    router.refresh()
                  }
                }}
              >
                <label>Existing Account
                  <select name="userId" required defaultValue="">
                    <option value="" disabled>Select account</option>
                    {memberships.filter(m => m.active && m.role !== 'super_admin').map(m => (
                      <option key={m.id} value={m.user_id}>{m.user_id.slice(0, 8)} · {m.role}</option>
                    ))}
                  </select>
                </label>
                <label>Custom Role
                  <select name="roleId" required defaultValue="">
                    <option value="" disabled>Select custom role</option>
                    {customRoles.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                  </select>
                </label>
                <button type="submit" className="outline-button" disabled={busy}>Assign Custom Role</button>
              </form>
            )}
          </div>
        )}
      </section>
    </div>
  )
}
