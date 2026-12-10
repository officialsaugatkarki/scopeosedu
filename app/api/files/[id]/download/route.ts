import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { getStorageProvider } from '@/lib/storage/providers'
import type { StorageProviderKind } from '@/lib/storage/types'
import { uuidSchema } from '@/lib/validation'

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: 'Invalid file ID' }, { status: 400 })
  }

  const client = await createSupabaseServerClient()
  const {
    data: { user },
  } = await client.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  // RLS on file_attachments enforces ownership, tenant, and entity authorization
  const { data: file, error } = await client
    .from('file_attachments')
    .select('id, institution_id, storage_provider, bucket, storage_key, original_name, mime_type, scan_status')
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle()

  if (error || !file) {
    return NextResponse.json({ error: 'File not found or access denied' }, { status: 404 })
  }

  if (file.scan_status === 'quarantined') {
    return NextResponse.json({ error: 'File has been quarantined by security scan' }, { status: 403 })
  }

  try {
    const provider = getStorageProvider(client, file.storage_provider as StorageProviderKind)
    const signed = await provider.createSignedDownloadUrl({
      bucket: file.bucket,
      storageKey: file.storage_key,
      expiresInSeconds: 300,
    })

    return NextResponse.json({
      fileId: file.id,
      originalName: file.original_name,
      mimeType: file.mime_type,
      ...signed,
    })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to generate download URL' },
      { status: 503 }
    )
  }
}
