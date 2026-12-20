import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { getAuthorizedContext } from '@/lib/auth-context'
import { checkRateLimit } from '@/lib/rate-limit'
import { recordAuditLog } from '@/lib/audit'
import {
  ConfigurableMalwareScanner,
  DEFAULT_PRIVATE_BUCKET,
  getStorageProvider,
} from '@/lib/storage/providers'
import {
  FILE_ENTITY_TYPES,
  isFileEntityType,
  sanitizeStorageKeySegment,
  validateUploadFile,
  type FileEntityType,
} from '@/lib/storage/types'

const ROLE_ALLOWED: Readonly<Record<FileEntityType, readonly string[]>> = {
  profile_avatar: ['super_admin', 'admin', 'principal', 'academic_coordinator', 'accountant', 'hr_manager', 'admission_officer', 'staff', 'librarian', 'teacher', 'receptionist', 'parent', 'student'],
  student_photo: ['super_admin', 'admin', 'principal', 'academic_coordinator', 'admission_officer', 'staff'],
  institution_logo: ['super_admin', 'admin', 'principal'],
  assignment_ref: ['super_admin', 'admin', 'principal', 'academic_coordinator', 'teacher'],
  submission: ['super_admin', 'admin', 'student'],
  submission_video: ['super_admin', 'admin', 'student'],
  expense_doc: ['super_admin', 'admin', 'principal', 'accountant'],
  receipt: ['super_admin', 'admin', 'principal', 'accountant'],
  notice: ['super_admin', 'admin', 'principal', 'academic_coordinator', 'teacher'],
  group_avatar: ['super_admin', 'admin', 'principal', 'academic_coordinator', 'teacher'],
  group_message: ['super_admin', 'admin', 'principal', 'academic_coordinator', 'accountant', 'hr_manager', 'admission_officer', 'librarian', 'staff', 'receptionist', 'teacher', 'parent', 'student'],
}

const uploadReqSchema = z.object({
  institutionId: z.string().uuid(),
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.string().trim().min(1).max(120),
  sizeBytes: z.number().int().positive(),
  entityType: z.enum(FILE_ENTITY_TYPES),
  entityId: z.string().uuid().optional().nullable(),
})

async function verifyEntityOwnership(params: {
  client: NonNullable<Awaited<ReturnType<typeof getAuthorizedContext>>>['client']
  institutionId: string
  userId: string
  role: string
  entityType: FileEntityType
  entityId: string
}): Promise<boolean> {
  const { client, institutionId, userId, role, entityType, entityId } = params
  const isAdmin = role === 'super_admin' || role === 'admin'

  if (entityType === 'profile_avatar') {
    return entityId === userId || isAdmin
  }
  if (entityType === 'institution_logo') {
    return entityId === institutionId
  }

  const tableByEntity: Partial<Record<FileEntityType, string>> = {
    student_photo: 'students',
    assignment_ref: 'assignments',
    submission: 'assignments',
    submission_video: 'assignments',
    expense_doc: 'expenses',
    receipt: 'fee_invoice_payments',
    notice: 'notices',
    group_avatar: 'study_groups',
    group_message: 'conversations',
  }

  const table = tableByEntity[entityType]
  if (!table) return false

  const { data } = await client
    .from(table)
    .select('id')
    .eq('id', entityId)
    .eq('institution_id', institutionId)
    .maybeSingle()

  return Boolean(data)
}

export async function POST(request: NextRequest) {
  let payload: unknown
  try {
    payload = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request' }, { status: 400 })
  }

  const parsed = uploadReqSchema.safeParse(payload)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid file upload request parameters.' }, { status: 400 })
  }

  const { institutionId, fileName, mimeType, sizeBytes, entityType: rawEntityType, entityId } = parsed.data
  if (!isFileEntityType(rawEntityType)) {
    return NextResponse.json({ error: 'Invalid upload entity type.' }, { status: 400 })
  }
  const entityType: FileEntityType = rawEntityType

  const ctx = await getAuthorizedContext(institutionId)
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication and institution membership required.' }, { status: 401 })
  }

  const rl = checkRateLimit(`upload:${ctx.userId}`, 30, 60_000)
  if (!rl.allowed) {
    return NextResponse.json({ error: 'Upload rate limit reached. Please wait.' }, { status: 429 })
  }

  // Role-specific upload authorization
  const allowedRoles = ROLE_ALLOWED[entityType]
  if (!allowedRoles.includes(ctx.role)) {
    return NextResponse.json({ error: 'You are not authorized to upload files for this target.' }, { status: 403 })
  }

  // Verify target entity ownership & tenant scope when entityId is supplied
  if (entityId) {
    const ownsEntity = await verifyEntityOwnership({
      client: ctx.client,
      institutionId,
      userId: ctx.userId,
      role: ctx.role,
      entityType,
      entityId,
    })
    if (!ownsEntity) {
      return NextResponse.json(
        { error: 'Target record was not found in this institution or access is denied.' },
        { status: 403 }
      )
    }
  }

  const validation = validateUploadFile({ fileName, mimeType, sizeBytes, entityType })
  if (!validation.valid) {
    return NextResponse.json({ error: validation.error }, { status: 400 })
  }

  const scanner = new ConfigurableMalwareScanner()
  const scanResult = await scanner.scanFile({ fileName, mimeType, sizeBytes })
  if (scanResult.status === 'quarantined') {
    return NextResponse.json({ error: scanResult.details }, { status: 400 })
  }

  const safeName = sanitizeStorageKeySegment(fileName)
  const storageKey = `${institutionId}/${entityType}/${ctx.userId}/${crypto.randomUUID()}-${safeName}`

  const preferredProvider =
    entityType === 'submission_video' && process.env.CF_STREAM_ACCOUNT_ID
      ? 'cloudflare_stream'
      : undefined

  try {
    const provider = getStorageProvider(ctx.client, preferredProvider)
    const signed = await provider.createSignedUploadUrl({
      bucket: DEFAULT_PRIVATE_BUCKET,
      storageKey,
      mimeType,
    })

    const { data: meta, error: metaErr } = await ctx.client
      .from('file_attachments')
      .insert({
        institution_id: institutionId,
        owner_user_id: ctx.userId,
        storage_provider: signed.provider,
        bucket: signed.bucket,
        storage_key: signed.storageKey,
        original_name: fileName.slice(0, 255),
        mime_type: mimeType,
        size_bytes: sizeBytes,
        entity_type: entityType,
        entity_id: entityId ?? null,
        is_private: true,
        scan_status: scanResult.status,
        scan_details: scanResult.details,
      })
      .select('id')
      .single()

    if (metaErr || !meta) {
      return NextResponse.json({ error: 'Could not register file attachment metadata.' }, { status: 500 })
    }

    await recordAuditLog(ctx.client, {
      institutionId,
      actorUserId: ctx.userId,
      moduleName: 'Files',
      actionName: 'FILE_UPLOAD_URL_ISSUED',
      resourceType: 'file_attachment',
      resourceId: meta.id,
      metadata: { entityType, mimeType, sizeBytes, provider: signed.provider },
      summary: `Issued signed upload URL for ${fileName}`,
    })

    return NextResponse.json({
      fileId: meta.id,
      ...signed,
    })
  } catch {
    return NextResponse.json(
      { error: 'Unable to issue upload URL right now. Storage provider unavailable.' },
      { status: 503 }
    )
  }
}
