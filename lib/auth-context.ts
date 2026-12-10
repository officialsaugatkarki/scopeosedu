import 'server-only'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { hasPermission, hasAnyPermission, isInstitutionRole, type InstitutionRole, type Permission } from '@/lib/rbac-shared'
import { uuidSchema } from '@/lib/validation'

export type AuthorizedContext = {
  client: Awaited<ReturnType<typeof createSupabaseServerClient>>
  userId: string
  email: string | null
  institutionId: string
  role: InstitutionRole
}

export async function getAuthorizedContext(
  institutionId: string,
  required?: Permission | Permission[]
): Promise<AuthorizedContext | null> {
  if (!uuidSchema.safeParse(institutionId).success) return null

  const client = await createSupabaseServerClient()
  const {
    data: { user },
    error: authError,
  } = await client.auth.getUser()

  if (authError || !user) return null

  // Enforce active account lifecycle check
  const { data: profile } = await client
    .from('user_profiles')
    .select('account_status')
    .eq('user_id', user.id)
    .maybeSingle()

  if (profile && profile.account_status !== 'active') {
    return null
  }

  const { data: membership, error: membershipError } = await client
    .from('institution_memberships')
    .select('role, active')
    .eq('institution_id', institutionId)
    .eq('user_id', user.id)
    .eq('active', true)
    .maybeSingle()

  if (membershipError || !membership || !isInstitutionRole(membership.role)) {
    return null
  }

  if (required) {
    const perms = Array.isArray(required) ? required : [required]
    if (!hasAnyPermission(membership.role, perms)) {
      return null
    }
  }

  return {
    client,
    userId: user.id,
    email: user.email ?? null,
    institutionId,
    role: membership.role,
  }
}

export async function requirePermission(
  institutionId: string,
  permission: Permission
): Promise<AuthorizedContext> {
  const ctx = await getAuthorizedContext(institutionId, permission)
  if (!ctx || !hasPermission(ctx.role, permission)) {
    throw new Error('Forbidden: insufficient institutional permissions')
  }
  return ctx
}
