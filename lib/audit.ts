import 'server-only'
import { headers } from 'next/headers'
import type { SupabaseClient } from '@supabase/supabase-js'

const SENSITIVE_KEY_PATTERN = /(password|token|secret|authorization|cookie|api_?key|service_role)/i

export function sanitizeAuditMetadata(
  meta: Record<string, unknown> | undefined
): Record<string, unknown> {
  if (!meta) return {}
  const cleaned: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(meta)) {
    if (SENSITIVE_KEY_PATTERN.test(k)) continue
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      cleaned[k] = sanitizeAuditMetadata(v as Record<string, unknown>)
    } else {
      cleaned[k] = v
    }
  }
  return cleaned
}

export async function getRequestIp(): Promise<string | null> {
  try {
    const h = await headers()
    const forwarded = h.get('x-forwarded-for')
    if (forwarded) return forwarded.split(',')[0]?.trim() || null
    return h.get('x-real-ip') || null
  } catch {
    return null
  }
}

export async function recordAuditLog(
  client: SupabaseClient,
  params: {
    institutionId: string
    actorUserId: string | null
    moduleName: string
    actionName: string
    resourceType: string
    resourceId?: string | null
    summary: string
    metadata?: Record<string, unknown>
    ipAddress?: string | null
  }
): Promise<void> {
  const ip = params.ipAddress ?? (await getRequestIp())
  await client.from('audit_logs').insert({
    institution_id: params.institutionId,
    actor_user_id: params.actorUserId,
    module_name: params.moduleName,
    action_name: params.actionName,
    resource_type: params.resourceType,
    resource_id: params.resourceId ?? null,
    entity_id: params.resourceId ?? null,
    ip_address: ip,
    metadata: sanitizeAuditMetadata(params.metadata),
    summary: params.summary.slice(0, 500),
  })
}
