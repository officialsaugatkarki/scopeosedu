'use client'

import { useState } from 'react'
import { CheckCircle2, Send } from 'lucide-react'
import { submitDataDeletionRequest } from '@/app/public-actions'
import { useToast } from '@/components/ui/toast-system'

export function DataRequestForm() {
  const { showToast } = useToast()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [refCode, setRefCode] = useState<string | null>(null)

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const form = new FormData(e.currentTarget)
    try {
      const res = await submitDataDeletionRequest(form)
      if (!res.ok) {
        setError(res.message)
        showToast(res.message, 'error')
      } else {
        setRefCode(res.referenceCode ?? 'RECEIVED')
        showToast('Data request submitted successfully.', 'success')
      }
    } catch {
      const msg = 'Unable to reach the server. Please try again.'
      setError(msg)
      showToast(msg, 'error')
    } finally {
      setBusy(false)
    }
  }

  if (refCode) {
    return (
      <div className="rounded-xl border border-[#CDE0D4] bg-[#EFF5F1] p-5 text-[#23533C]">
        <div className="flex items-start gap-3">
          <CheckCircle2 size={20} className="mt-0.5 shrink-0" />
          <div>
            <p className="text-[14.5px] font-bold">Request received</p>
            <p className="mt-1 text-[13.5px]">
              Your reference code is <strong className="font-mono">{refCode}</strong>. Because
              educational records may be controlled by your institution and subject to legal
              retention obligations, identity verification is required before any deletion or export
              is completed.
            </p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4 rounded-xl border border-[#D9D7DC] bg-[#F7F6F4] p-6">
      <input type="text" name="website_url" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="dr-type" className="mb-1 block text-[12.5px] font-semibold text-[#17171A]">
            Request type *
          </label>
          <select
            id="dr-type"
            name="request_type"
            defaultValue="deletion"
            className="w-full rounded-xl border border-[#D9D7DC] bg-white px-3 py-2 text-[13.5px] text-[#17171A]"
          >
            <option value="deletion">Account / personal data deletion</option>
            <option value="correction">Data correction</option>
            <option value="access">Data access inquiry</option>
            <option value="export">Data export request</option>
          </select>
        </div>
        <div>
          <label htmlFor="dr-role" className="mb-1 block text-[12.5px] font-semibold text-[#17171A]">
            Your role (optional)
          </label>
          <input
            id="dr-role"
            name="role_description"
            maxLength={120}
            placeholder="e.g. Former student, Parent, Staff"
            className="w-full rounded-xl border border-[#D9D7DC] bg-white px-3 py-2 text-[13.5px] text-[#17171A]"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="dr-name" className="mb-1 block text-[12.5px] font-semibold text-[#17171A]">
            Full name *
          </label>
          <input
            id="dr-name"
            name="full_name"
            required
            maxLength={120}
            className="w-full rounded-xl border border-[#D9D7DC] bg-white px-3 py-2 text-[13.5px] text-[#17171A]"
          />
        </div>
        <div>
          <label htmlFor="dr-email" className="mb-1 block text-[12.5px] font-semibold text-[#17171A]">
            Email address *
          </label>
          <input
            id="dr-email"
            name="email"
            type="email"
            required
            maxLength={254}
            className="w-full rounded-xl border border-[#D9D7DC] bg-white px-3 py-2 text-[13.5px] text-[#17171A]"
          />
        </div>
      </div>

      <div>
        <label htmlFor="dr-inst" className="mb-1 block text-[12.5px] font-semibold text-[#17171A]">
          Institution name (if applicable)
        </label>
        <input
          id="dr-inst"
          name="institution_name"
          maxLength={160}
          placeholder="School, college, or academy name"
          className="w-full rounded-xl border border-[#D9D7DC] bg-white px-3 py-2 text-[13.5px] text-[#17171A]"
        />
      </div>

      <div>
        <label htmlFor="dr-details" className="mb-1 block text-[12.5px] font-semibold text-[#17171A]">
          Request details *
        </label>
        <textarea
          id="dr-details"
          name="details"
          required
          minLength={10}
          maxLength={3000}
          rows={4}
          placeholder="Explain which records you are requesting to access, correct, export, or delete…"
          className="w-full rounded-xl border border-[#D9D7DC] bg-white px-3 py-2 text-[13.5px] text-[#17171A]"
        />
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-[#E8CDCD] bg-[#F9EFEF] px-3 py-2 text-[12.5px] text-[#7D2C2C]">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={busy}
        className="inline-flex items-center gap-2 rounded-lg bg-[#17171A] px-5 py-2.5 text-[13px] font-medium text-white transition hover:bg-[#29292D] disabled:opacity-60"
      >
        <Send size={14} /> {busy ? 'Submitting…' : 'Submit request'}
      </button>
    </form>
  )
}
