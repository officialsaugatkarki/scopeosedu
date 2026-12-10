'use client'

import { useState } from 'react'
import { CheckCircle2, FileUp, Loader2 } from 'lucide-react'
import type { FileEntityType } from '@/lib/storage/types'

export function PrivateFileUpload({
  institutionId,
  entityType,
  entityId,
  accept,
  label = 'Attach private file',
  onUploaded,
}: {
  institutionId: string
  entityType: FileEntityType
  entityId?: string | null
  accept?: string
  label?: string
  onUploaded: (file: { fileId: string; fileName: string }) => void
}) {
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState('')
  const [uploadedName, setUploadedName] = useState('')

  async function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    setProgress(10)
    setError('')
    setUploadedName('')

    try {
      const urlRes = await fetch('/api/files/upload-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          institutionId,
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          sizeBytes: file.size,
          entityType,
          entityId: entityId ?? null,
        }),
      })
      const urlJson = (await urlRes.json()) as {
        error?: string
        fileId?: string
        uploadUrl?: string
      }

      if (!urlRes.ok || !urlJson.uploadUrl || !urlJson.fileId) {
        setError(urlJson.error || 'Could not authorize file upload.')
        setUploading(false)
        return
      }

      setProgress(45)

      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest()
        xhr.open('PUT', urlJson.uploadUrl!)
        xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream')
        xhr.upload.onprogress = ev => {
          if (ev.lengthComputable) {
            setProgress(45 + Math.round((ev.loaded / ev.total) * 50))
          }
        }
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) resolve()
          else reject(new Error(`Upload failed (${xhr.status})`))
        }
        xhr.onerror = () => reject(new Error('Network error during file upload'))
        xhr.send(file)
      })

      setProgress(100)
      setUploadedName(file.name)
      onUploaded({ fileId: urlJson.fileId, fileName: file.name })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed. Please retry.')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <label
        className="outline-button"
        style={{ display: 'inline-flex', alignItems: 'center', gap: 8, width: 'fit-content', cursor: uploading ? 'wait' : 'pointer' }}
      >
        {uploading ? <Loader2 size={14} className="animate-spin" /> : <FileUp size={14} />}
        <span>{uploading ? `Uploading (${progress}%)…` : label}</span>
        <input
          type="file"
          accept={accept}
          disabled={uploading}
          onChange={handleChange}
          style={{ display: 'none' }}
        />
      </label>
      {uploadedName && (
        <small style={{ color: 'var(--success)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <CheckCircle2 size={13} /> {uploadedName} uploaded securely
        </small>
      )}
      {error && (
        <small style={{ color: 'var(--danger)' }} role="alert">
          {error}
        </small>
      )}
    </div>
  )
}

export async function openPrivateFile(fileId: string): Promise<{ error?: string }> {
  try {
    const res = await fetch(`/api/files/${encodeURIComponent(fileId)}/download`)
    const json = (await res.json()) as { downloadUrl?: string; error?: string }
    if (!res.ok || !json.downloadUrl) {
      return { error: json.error || 'Could not obtain signed download link.' }
    }
    window.open(json.downloadUrl, '_blank', 'noopener,noreferrer')
    return {}
  } catch {
    return { error: 'Download request failed.' }
  }
}
