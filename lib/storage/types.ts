export type StorageProviderKind = 'supabase' | 'cloudflare_r2' | 'cloudflare_stream'

export const FILE_ENTITY_TYPES = [
  'profile_avatar',
  'student_photo',
  'institution_logo',
  'assignment_ref',
  'submission',
  'submission_video',
  'expense_doc',
  'receipt',
  'notice',
  'group_avatar',
  'group_message',
] as const

export type FileEntityType = (typeof FILE_ENTITY_TYPES)[number]

export function isFileEntityType(value: string): value is FileEntityType {
  return (FILE_ENTITY_TYPES as readonly string[]).includes(value)
}

export const DANGEROUS_EXTENSIONS = new Set([
  '.exe',
  '.bat',
  '.cmd',
  '.sh',
  '.bash',
  '.zsh',
  '.msi',
  '.com',
  '.scr',
  '.pif',
  '.vbs',
  '.vbe',
  '.js',
  '.jse',
  '.mjs',
  '.cjs',
  '.wsf',
  '.wsh',
  '.ps1',
  '.psm1',
  '.php',
  '.py',
  '.rb',
  '.pl',
  '.jar',
  '.war',
  '.dll',
  '.so',
  '.dylib',
  '.app',
  '.dmg',
  '.pkg',
  '.deb',
  '.rpm',
  '.hta',
  '.html',
  '.htm',
])

export const ALLOWED_MIME_TYPES: Record<FileEntityType, { mimes: string[]; maxBytes: number }> = {
  profile_avatar: { mimes: ['image/jpeg', 'image/png', 'image/webp'], maxBytes: 5 * 1024 * 1024 },
  student_photo: { mimes: ['image/jpeg', 'image/png', 'image/webp'], maxBytes: 5 * 1024 * 1024 },
  institution_logo: { mimes: ['image/jpeg', 'image/png', 'image/webp'], maxBytes: 5 * 1024 * 1024 },
  group_avatar: { mimes: ['image/jpeg', 'image/png', 'image/webp'], maxBytes: 5 * 1024 * 1024 },
  assignment_ref: {
    mimes: [
      'application/pdf',
      'image/jpeg',
      'image/png',
      'image/webp',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'text/plain',
    ],
    maxBytes: 25 * 1024 * 1024,
  },
  submission: {
    mimes: [
      'application/pdf',
      'image/jpeg',
      'image/png',
      'image/webp',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/zip',
      'text/plain',
    ],
    maxBytes: 50 * 1024 * 1024,
  },
  submission_video: {
    mimes: ['video/mp4', 'video/webm', 'video/quicktime'],
    maxBytes: 100 * 1024 * 1024,
  },
  expense_doc: {
    mimes: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'],
    maxBytes: 15 * 1024 * 1024,
  },
  receipt: { mimes: ['application/pdf'], maxBytes: 10 * 1024 * 1024 },
  notice: {
    mimes: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'],
    maxBytes: 15 * 1024 * 1024,
  },
  group_message: {
    mimes: [
      'application/pdf',
      'image/jpeg',
      'image/png',
      'image/webp',
      'video/mp4',
      'video/webm',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'text/plain',
    ],
    maxBytes: 50 * 1024 * 1024,
  },
}

export function validateUploadFile(params: {
  fileName: string
  mimeType: string
  sizeBytes: number
  entityType: FileEntityType
}): { valid: true } | { valid: false; error: string } {
  const cleanName = params.fileName.trim()
  if (!cleanName || cleanName.length > 255) {
    return { valid: false, error: 'Invalid file name.' }
  }
  const lower = cleanName.toLowerCase()
  const dotIdx = lower.lastIndexOf('.')
  const ext = dotIdx >= 0 ? lower.slice(dotIdx) : ''
  if (DANGEROUS_EXTENSIONS.has(ext)) {
    return { valid: false, error: `Executable or script file type (${ext}) is prohibited.` }
  }

  const rule = ALLOWED_MIME_TYPES[params.entityType]
  if (!rule) {
    return { valid: false, error: 'Unsupported upload target.' }
  }
  if (!rule.mimes.includes(params.mimeType)) {
    return { valid: false, error: `File type ${params.mimeType} is not allowed for ${params.entityType}.` }
  }
  if (!Number.isFinite(params.sizeBytes) || params.sizeBytes <= 0 || params.sizeBytes > rule.maxBytes) {
    const mb = Math.round(rule.maxBytes / (1024 * 1024))
    return { valid: false, error: `File size must be between 1 byte and ${mb} MB.` }
  }
  return { valid: true }
}

export function sanitizeStorageKeySegment(name: string): string {
  return name
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/\.{2,}/g, '.')
    .slice(0, 120)
}

export type SignedUploadResult = {
  provider: StorageProviderKind
  bucket: string
  storageKey: string
  uploadUrl: string
  token?: string
  expiresInSeconds: number
}

export type SignedDownloadResult = {
  provider: StorageProviderKind
  downloadUrl: string
  expiresInSeconds: number
}

export type MalwareScanResult = {
  status: 'clean' | 'quarantined' | 'skipped'
  details: string
}

export interface MalwareScanner {
  scanFile(params: {
    fileName: string
    mimeType: string
    sizeBytes: number
    buffer?: Uint8Array
  }): Promise<MalwareScanResult>
}

export interface StorageProvider {
  readonly kind: StorageProviderKind
  createSignedUploadUrl(params: {
    bucket: string
    storageKey: string
    mimeType: string
  }): Promise<SignedUploadResult>
  createSignedDownloadUrl(params: {
    bucket: string
    storageKey: string
    expiresInSeconds?: number
  }): Promise<SignedDownloadResult>
  deleteObject(params: { bucket: string; storageKey: string }): Promise<void>
}
