import test from 'node:test'
import assert from 'node:assert/strict'
import { sanitizePlainText, parsePaisa, parseCsvLine, dateSchema } from '../lib/validation.ts'
import { checkRateLimit, resetRateLimitForTest } from '../lib/rate-limit.ts'
import { validateUploadFile } from '../lib/storage/types.ts'

test('Validation: XSS & control character sanitization', () => {
  assert.equal(sanitizePlainText('<script>alert(1)</script>Hello <b>HCC</b>'), 'alert(1)Hello HCC')
  assert.equal(sanitizePlainText('  Normal text\x00\x07  '), 'Normal text')
})

test('Validation: money to paisa integer conversion prevents float drift', () => {
  assert.equal(parsePaisa('1250.50'), 125050)
  assert.equal(parsePaisa('0.01'), 1)
  assert.equal(parsePaisa('0', true), 0)
  assert.equal(parsePaisa('0', false), null)
  assert.equal(parsePaisa('-50'), null)
  assert.equal(parsePaisa('100.123'), null)
  assert.equal(parsePaisa('abc'), null)
})

test('Validation: CSV line parser supports quoted fields', () => {
  const parsed = parseCsvLine('"Aarav, Sharma",HCC-2026-001,BBA,"Hetauda, Nepal"')
  assert.deepEqual(parsed, ['Aarav, Sharma', 'HCC-2026-001', 'BBA', 'Hetauda, Nepal'])
})

test('Validation: calendar date schema rejects invalid dates like Feb 30', () => {
  assert.equal(dateSchema.safeParse('2026-12-10').success, true)
  assert.equal(dateSchema.safeParse('2026-02-30').success, false)
  assert.equal(dateSchema.safeParse('10-12-2026').success, false)
})

test('Rate limiter: blocks requests exceeding sliding window threshold', () => {
  resetRateLimitForTest('test-login:')
  for (let i = 0; i < 3; i++) {
    const res = checkRateLimit('test-login:127.0.0.1', 3, 60_000)
    assert.equal(res.allowed, true)
  }
  const blocked = checkRateLimit('test-login:127.0.0.1', 3, 60_000)
  assert.equal(blocked.allowed, false)
  assert.ok(blocked.retryAfterSeconds >= 1)
})

test('File security: blocks dangerous executable/script uploads and oversized files', () => {
  const exe = validateUploadFile({
    fileName: 'payload.exe',
    mimeType: 'application/octet-stream',
    sizeBytes: 1024,
    entityType: 'submission',
  })
  assert.equal(exe.valid, false)

  const script = validateUploadFile({
    fileName: 'shell.sh',
    mimeType: 'text/plain',
    sizeBytes: 256,
    entityType: 'submission',
  })
  assert.equal(script.valid, false)

  const html = validateUploadFile({
    fileName: 'xss.html',
    mimeType: 'text/html',
    sizeBytes: 500,
    entityType: 'notice',
  })
  assert.equal(html.valid, false)

  const tooBig = validateUploadFile({
    fileName: 'avatar.png',
    mimeType: 'image/png',
    sizeBytes: 20 * 1024 * 1024,
    entityType: 'profile_avatar',
  })
  assert.equal(tooBig.valid, false)

  const validPdf = validateUploadFile({
    fileName: 'practical-report.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 1024 * 500,
    entityType: 'submission',
  })
  assert.equal(validPdf.valid, true)

  const validVideo = validateUploadFile({
    fileName: 'lab-demo.mp4',
    mimeType: 'video/mp4',
    sizeBytes: 10 * 1024 * 1024,
    entityType: 'submission_video',
  })
  assert.equal(validVideo.valid, true)
})
