import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  DANGEROUS_EXTENSIONS,
  type MalwareScanner,
  type MalwareScanResult,
  type SignedDownloadResult,
  type SignedUploadResult,
  type StorageProvider,
  type StorageProviderKind,
} from '@/lib/storage/types'

export const DEFAULT_PRIVATE_BUCKET = process.env.SCOPEOS_PRIVATE_BUCKET || 'yetaos-private'

/**
 * Pluggable malware scanner integration point.
 * When CLAMAV_REST_URL or VIRUSTOTAL_API_KEY is configured, calls external scanner;
 * otherwise performs deterministic signature & extension screening and marks as 'skipped' with audit note.
 */
export class ConfigurableMalwareScanner implements MalwareScanner {
  async scanFile(params: {
    fileName: string
    mimeType: string
    sizeBytes: number
    buffer?: Uint8Array
  }): Promise<MalwareScanResult> {
    const lower = params.fileName.toLowerCase()
    const dot = lower.lastIndexOf('.')
    const ext = dot >= 0 ? lower.slice(dot) : ''
    if (DANGEROUS_EXTENSIONS.has(ext)) {
      return { status: 'quarantined', details: `Blocked dangerous extension ${ext}` }
    }

    if (params.buffer && params.buffer.length >= 2) {
      // Reject MZ (PE/EXE) and ELF executable magic headers even if renamed
      if (params.buffer[0] === 0x4d && params.buffer[1] === 0x5a) {
        return { status: 'quarantined', details: 'Blocked Windows PE executable header (MZ)' }
      }
      if (
        params.buffer.length >= 4 &&
        params.buffer[0] === 0x7f &&
        params.buffer[1] === 0x45 &&
        params.buffer[2] === 0x4c &&
        params.buffer[3] === 0x46
      ) {
        return { status: 'quarantined', details: 'Blocked ELF executable header' }
      }
    }

    const clamUrl = process.env.MALWARE_SCANNER_WEBHOOK_URL
    if (clamUrl && params.buffer) {
      const resp = await fetch(clamUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream', 'X-File-Name': params.fileName },
        body: Buffer.from(params.buffer),
      })
      if (!resp.ok) {
        throw new Error('External malware scanner unavailable')
      }
      const data = (await resp.json()) as { clean?: boolean; reason?: string }
      return data.clean
        ? { status: 'clean', details: 'Verified by external scanner' }
        : { status: 'quarantined', details: data.reason || 'Flagged by external scanner' }
    }

    return {
      status: 'skipped',
      details: 'Magic-byte & extension verified; external AV webhook not configured',
    }
  }
}

export class SupabaseStorageProvider implements StorageProvider {
  readonly kind: StorageProviderKind = 'supabase'
  constructor(private readonly client: SupabaseClient) {}

  async createSignedUploadUrl(params: {
    bucket: string
    storageKey: string
    mimeType: string
  }): Promise<SignedUploadResult> {
    const { data, error } = await this.client.storage
      .from(params.bucket)
      .createSignedUploadUrl(params.storageKey)

    if (error || !data) {
      throw new Error(error?.message || 'Could not create signed upload URL')
    }

    return {
      provider: 'supabase',
      bucket: params.bucket,
      storageKey: params.storageKey,
      uploadUrl: data.signedUrl,
      token: data.token,
      expiresInSeconds: 7200,
    }
  }

  async createSignedDownloadUrl(params: {
    bucket: string
    storageKey: string
    expiresInSeconds?: number
  }): Promise<SignedDownloadResult> {
    const expiresIn = params.expiresInSeconds ?? 300
    const { data, error } = await this.client.storage
      .from(params.bucket)
      .createSignedUrl(params.storageKey, expiresIn)

    if (error || !data?.signedUrl) {
      throw new Error(error?.message || 'Could not create signed download URL')
    }

    return {
      provider: 'supabase',
      downloadUrl: data.signedUrl,
      expiresInSeconds: expiresIn,
    }
  }

  async deleteObject(params: { bucket: string; storageKey: string }): Promise<void> {
    const { error } = await this.client.storage.from(params.bucket).remove([params.storageKey])
    if (error) throw new Error(error.message)
  }
}

export class CloudflareR2Provider implements StorageProvider {
  readonly kind: StorageProviderKind = 'cloudflare_r2'

  private ensureConfigured() {
    if (
      !process.env.R2_ACCOUNT_ID ||
      !process.env.R2_ACCESS_KEY_ID ||
      !process.env.R2_SECRET_ACCESS_KEY ||
      !process.env.R2_BUCKET
    ) {
      throw new Error(
        'Cloudflare R2 credentials (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET) are not configured.'
      )
    }
  }

  async createSignedUploadUrl(): Promise<SignedUploadResult> {
    this.ensureConfigured()
    throw new Error('Cloudflare R2 S3 presigner adapter requires @aws-sdk/s3-request-presigner.')
  }

  async createSignedDownloadUrl(): Promise<SignedDownloadResult> {
    this.ensureConfigured()
    throw new Error('Cloudflare R2 S3 presigner adapter requires @aws-sdk/s3-request-presigner.')
  }

  async deleteObject(): Promise<void> {
    this.ensureConfigured()
    throw new Error('Cloudflare R2 S3 delete adapter requires @aws-sdk/client-s3.')
  }
}

export class CloudflareStreamProvider implements StorageProvider {
  readonly kind: StorageProviderKind = 'cloudflare_stream'

  private ensureConfigured() {
    if (!process.env.CF_STREAM_ACCOUNT_ID || !process.env.CF_STREAM_API_TOKEN) {
      throw new Error(
        'Cloudflare Stream credentials (CF_STREAM_ACCOUNT_ID, CF_STREAM_API_TOKEN) are not configured.'
      )
    }
  }

  async createSignedUploadUrl(params: {
    bucket: string
    storageKey: string
  }): Promise<SignedUploadResult> {
    this.ensureConfigured()
    const accountId = process.env.CF_STREAM_ACCOUNT_ID!
    const apiToken = process.env.CF_STREAM_API_TOKEN!
    const resp = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${accountId}/stream/direct_upload`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ maxDurationSeconds: 1800, requireSignedURLs: true, meta: { key: params.storageKey } }),
      }
    )
    const json = (await resp.json()) as {
      success?: boolean
      result?: { uploadURL?: string; uid?: string }
    }
    if (!resp.ok || !json.success || !json.result?.uploadURL) {
      throw new Error('Cloudflare Stream direct upload request failed')
    }
    return {
      provider: 'cloudflare_stream',
      bucket: params.bucket,
      storageKey: json.result.uid || params.storageKey,
      uploadUrl: json.result.uploadURL,
      expiresInSeconds: 1800,
    }
  }

  async createSignedDownloadUrl(params: {
    bucket: string
    storageKey: string
    expiresInSeconds?: number
  }): Promise<SignedDownloadResult> {
    this.ensureConfigured()
    const accountId = process.env.CF_STREAM_ACCOUNT_ID!
    const apiToken = process.env.CF_STREAM_API_TOKEN!
    const resp = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${accountId}/stream/${params.storageKey}/token`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ exp: Math.floor(Date.now() / 1000) + (params.expiresInSeconds ?? 300) }),
      }
    )
    const json = (await resp.json()) as { success?: boolean; result?: { token?: string } }
    if (!resp.ok || !json.success || !json.result?.token) {
      throw new Error('Cloudflare Stream signed playback token request failed')
    }
    return {
      provider: 'cloudflare_stream',
      downloadUrl: `https://iframe.videodelivery.net/${json.result.token}`,
      expiresInSeconds: params.expiresInSeconds ?? 300,
    }
  }

  async deleteObject(params: { bucket: string; storageKey: string }): Promise<void> {
    this.ensureConfigured()
    const accountId = process.env.CF_STREAM_ACCOUNT_ID!
    const apiToken = process.env.CF_STREAM_API_TOKEN!
    await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${accountId}/stream/${params.storageKey}`,
      { method: 'DELETE', headers: { Authorization: `Bearer ${apiToken}` } }
    )
  }
}

export function getStorageProvider(
  supabaseClient: SupabaseClient,
  preferred?: StorageProviderKind
): StorageProvider {
  const target =
    preferred ??
    ((process.env.SCOPEOS_STORAGE_PROVIDER || process.env.YETAOS_STORAGE_PROVIDER) as StorageProviderKind | undefined) ??
    'supabase'
  if (target === 'cloudflare_r2') return new CloudflareR2Provider()
  if (target === 'cloudflare_stream') return new CloudflareStreamProvider()
  return new SupabaseStorageProvider(supabaseClient)
}
