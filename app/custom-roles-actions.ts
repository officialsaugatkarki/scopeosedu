'use server'

import { revalidatePath } from 'next/cache'
import { getAuthorizedContext } from '@/lib/auth-context'
import { recordAuditLog } from '@/lib/audit'
import { cleanTextField, emailSchema, uuidSchema } from '@/lib/validation'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { INSTITUTION_ROLES } from '@/lib/rbac-shared'
import {
  slugifyRoleName,
  validateCustomRoleGrantSafety,
  type ModulePermissionGrant,
} from '@/lib/permissions-builder'

const validUuid = (v: string | null | undefined): v is string => Boolean(v && uuidSchema.safeParse(v).success)

function dbErr(err: { code?: string; message?: string } | null | undefined, fallback: string): string {
  if (!err) return fallback
  if (err.code === '42P01' || err.code === '42703' || err.code === 'PGRST204') {
    return `${fallback} Apply pending Supabase migration 202612200002 to enable custom roles and invitations.`
  }
  if (err.code === '23505') return `${fallback} A role with that name already exists in this institution.`
  return err.message ? `${fallback} (${err.message.slice(0, 140)})` : fallback
}

export async function saveCustomRole(
  institutionId: string,
  params: {
    roleId?: string | null
    name: string
    description?: string | null
    baseRole: string
    templateKey?: string | null
    permissions: ModulePermissionGrant[]
  }
): Promise<{ error?: string; roleId?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'roles.manage')
  if (!ctx) return { error: 'Institution administrator access is required to manage roles.' }

  const safety = validateCustomRoleGrantSafety({
    actorRole: ctx.role,
    actorUserId: ctx.userId,
    permissions: params.permissions,
  })
  if (!safety.safe) return { error: safety.reason }

  const name = params.name.trim().slice(0, 80)
  const slug = slugifyRoleName(name)
  if (!name || !slug) return { error: 'Enter a valid role name.' }
  if (!(INSTITUTION_ROLES as readonly string[]).includes(params.baseRole) || (params.baseRole === 'super_admin' && ctx.role !== 'super_admin')) {
    return { error: 'Invalid or protected base role selection.' }
  }

  const now = new Date().toISOString()
  let roleId = params.roleId ?? null

  if (roleId && validUuid(roleId)) {
    const { error } = await ctx.client
      .from('institution_roles')
      .update({
        name,
        description: params.description?.trim().slice(0, 300) || null,
        base_role: params.baseRole,
        template_key: params.templateKey || null,
        updated_at: now,
      })
      .eq('institution_id', institutionId)
      .eq('id', roleId)
    if (error) return { error: dbErr(error, 'Could not update custom role.') }
  } else {
    const { data, error } = await ctx.client
      .from('institution_roles')
      .insert({
        institution_id: institutionId,
        name,
        slug,
        description: params.description?.trim().slice(0, 300) || null,
        base_role: params.baseRole,
        template_key: params.templateKey || null,
        created_by: ctx.userId,
      })
      .select('id')
      .single()
    if (error || !data) return { error: dbErr(error, 'Could not create custom role.') }
    roleId = data.id
  }

  // Upsert granular module permissions
  const rows = params.permissions.map(p => ({
    institution_id: institutionId,
    role_id: roleId!,
    module_key: p.module_key,
    can_view: Boolean(p.can_view),
    can_create: Boolean(p.can_create),
    can_edit: Boolean(p.can_edit),
    can_delete: Boolean(p.can_delete),
    can_approve: Boolean(p.can_approve),
    can_publish: Boolean(p.can_publish),
    can_export: Boolean(p.can_export),
    can_manage: Boolean(p.can_manage),
    data_scope: p.data_scope,
    updated_at: now,
  }))

  const { error: permErr } = await ctx.client
    .from('institution_role_permissions')
    .upsert(rows, { onConflict: 'role_id,module_key' })

  if (permErr) return { error: dbErr(permErr, 'Role saved, but permissions matrix failed to save.') }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Security',
    actionName: params.roleId ? 'CUSTOM_ROLE_UPDATED' : 'CUSTOM_ROLE_CREATED',
    resourceType: 'institution_role',
    resourceId: roleId,
    metadata: { name, baseRole: params.baseRole, grantedModules: rows.filter(r => r.can_view || r.can_manage).length },
    summary: `${params.roleId ? 'Updated' : 'Created'} custom role "${name}"`,
  })

  revalidatePath('/')
  return { roleId: roleId ?? undefined }
}

export async function assignCustomRoleToUser(
  institutionId: string,
  targetUserId: string,
  roleId: string
): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'roles.manage')
  if (!ctx || !validUuid(targetUserId) || !validUuid(roleId)) {
    return { error: 'Administrator access and valid identifiers are required.' }
  }

  if (targetUserId === ctx.userId && ctx.role !== 'super_admin') {
    return { error: 'You cannot modify custom role permissions on your own account.' }
  }

  const { error } = await ctx.client.from('user_custom_roles').upsert(
    {
      institution_id: institutionId,
      user_id: targetUserId,
      role_id: roleId,
      assigned_by: ctx.userId,
      active: true,
      assigned_at: new Date().toISOString(),
    },
    { onConflict: 'institution_id,user_id,role_id' }
  )

  if (error) return { error: dbErr(error, 'Could not assign custom role.') }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Security',
    actionName: 'CUSTOM_ROLE_ASSIGNED',
    resourceType: 'user_custom_role',
    resourceId: targetUserId,
    metadata: { roleId },
    summary: `Assigned custom role to user ${targetUserId.slice(0, 8)}`,
  })

  revalidatePath('/')
  return {}
}

export async function createStaffAccountWithInvitation(
  institutionId: string,
  form: FormData
): Promise<{ error?: string; message?: string; status?: 'sent' | 'pending' }> {
  const ctx = await getAuthorizedContext(institutionId, 'users.manage')
  if (!ctx) return { error: 'Institution administrator access is required.' }

  const fullName = cleanTextField(form, 'fullName', 150, true)
  const email = cleanTextField(form, 'email', 254, true)?.toLowerCase()
  const phone = cleanTextField(form, 'phone', 40)
  const designation = cleanTextField(form, 'designation', 80)
  const departmentId = cleanTextField(form, 'departmentId', 36)
  const employeeNumber = cleanTextField(form, 'employeeNumber', 40)
  const baseRole = cleanTextField(form, 'baseRole', 30, true) || 'staff'
  const customRoleId = cleanTextField(form, 'customRoleId', 36)

  if (!fullName || !email || !emailSchema.safeParse(email).success) {
    return { error: 'Enter a valid full name and official email address.' }
  }
  if (baseRole === 'super_admin' && ctx.role !== 'super_admin') {
    return { error: 'Cannot create a Super Admin account.' }
  }

  let inviteStatus: 'sent' | 'pending' = 'pending'
  let invitedUserId: string | null = null
  let providerMessage: string | null = null

  const admin = createSupabaseAdminClient()
  if (admin) {
    const { data: invited, error: invErr } = await admin.auth.admin.inviteUserByEmail(email, {
      data: { full_name: fullName, designation: designation || undefined },
    })
    if (invErr) {
      return { error: invErr.message || 'Invitation failed (email may already exist).' }
    }
    if (invited?.user) {
      invitedUserId = invited.user.id
      inviteStatus = 'sent'
      await admin.from('institution_memberships').upsert(
        { institution_id: institutionId, user_id: invited.user.id, role: baseRole, active: true },
        { onConflict: 'institution_id,user_id' }
      )
      await admin.from('user_profiles').upsert(
        {
          user_id: invited.user.id,
          institution_id: institutionId,
          full_name: fullName,
          email,
          phone: phone || null,
          account_status: 'active',
        },
        { onConflict: 'user_id' }
      )
      if (validUuid(customRoleId)) {
        await admin.from('user_custom_roles').upsert(
          {
            institution_id: institutionId,
            user_id: invited.user.id,
            role_id: customRoleId,
            assigned_by: ctx.userId,
            active: true,
          },
          { onConflict: 'institution_id,user_id,role_id' }
        )
      }
      if (employeeNumber) {
        await admin.from('institution_staff').insert({
          institution_id: institutionId,
          user_id: invited.user.id,
          employee_number: employeeNumber.toUpperCase(),
          full_name: fullName,
          employee_type: baseRole === 'teacher' ? 'teacher' : 'staff',
          job_title: designation || null,
          email,
          phone: phone || null,
          employment_status: 'active',
        })
      }
    }
  } else {
    providerMessage = 'Invitation recorded. Configure server-side email invitation credentials to send activation emails.'
  }

  const { error } = await ctx.client.from('staff_invitations').insert({
    institution_id: institutionId,
    email,
    full_name: fullName,
    phone: phone || null,
    designation: designation || null,
    department_id: validUuid(departmentId) ? departmentId : null,
    employee_number: employeeNumber ? employeeNumber.toUpperCase() : null,
    base_role: baseRole,
    custom_role_id: validUuid(customRoleId) ? customRoleId : null,
    invited_user_id: invitedUserId,
    status: inviteStatus,
    provider_message: providerMessage,
    invited_by: ctx.userId,
  })

  if (error) return { error: dbErr(error, 'Account record created, but invitation log failed.') }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Security',
    actionName: 'STAFF_ACCOUNT_INVITED',
    resourceType: 'staff_invitation',
    resourceId: invitedUserId,
    metadata: { email, baseRole, customRoleId, inviteStatus },
    summary: `Created invitation for ${fullName} (${email}) with role ${baseRole}`,
  })

  revalidatePath('/')
  return {
    status: inviteStatus,
    message:
      inviteStatus === 'sent'
        ? `Invitation emailed to ${email}. Account will activate once password setup is completed.`
        : `Account invitation queued for ${email} (email delivery service is not configured on this server).`,
  }
}
