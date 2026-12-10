/**
 * Pure TypeScript PDF 1.4 generator for institutional receipts, marksheets, and financial reports.
 * Produces valid binary PDF documents without external dependencies or browser print dialogs.
 */

function escapePdfText(text: string): string {
  return text
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
}

export type PdfLine = {
  text: string
  bold?: boolean
  size?: number
  yStep?: number
  color?: [number, number, number]
}

export function buildInstitutionalPdf(params: {
  title: string
  subtitle?: string
  lines: PdfLine[]
  footer?: string
}): Uint8Array {
  const pageHeight = 842 // A4 portrait
  const pageWidth = 595
  const marginX = 46

  const ops: string[] = []

  // Deep navy header bar (#0f213a)
  ops.push('0.059 0.129 0.227 rg')
  ops.push(`0 ${pageHeight - 86} ${pageWidth} 86 re f`)

  ops.push('1 1 1 rg')
  ops.push('BT')
  ops.push('/F2 17 Tf')
  ops.push(`${marginX} ${pageHeight - 38} Td`)
  ops.push(`(${escapePdfText(params.title)}) Tj`)
  ops.push('ET')

  if (params.subtitle) {
    ops.push('0.82 0.87 0.94 rg')
    ops.push('BT')
    ops.push('/F1 9.5 Tf')
    ops.push(`${marginX} ${pageHeight - 58} Td`)
    ops.push(`(${escapePdfText(params.subtitle)}) Tj`)
    ops.push('ET')
  }

  let cursorY = pageHeight - 118
  for (const line of params.lines) {
    const size = line.size ?? 10
    const step = line.yStep ?? size + 7
    if (cursorY < 60) break
    const [r, g, b] = line.color ?? [0.06, 0.13, 0.23]
    ops.push(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg`)
    ops.push('BT')
    ops.push(`${line.bold ? '/F2' : '/F1'} ${size} Tf`)
    ops.push(`${marginX} ${cursorY} Td`)
    ops.push(`(${escapePdfText(line.text)}) Tj`)
    ops.push('ET')
    cursorY -= step
  }

  // Footer rule & text
  ops.push('0.88 0.90 0.94 RG')
  ops.push('0.8 w')
  ops.push(`${marginX} 44 m ${pageWidth - marginX} 44 l S`)
  ops.push('0.45 0.52 0.60 rg')
  ops.push('BT')
  ops.push('/F1 8.5 Tf')
  ops.push(`${marginX} 28 Td`)
  ops.push(
    `(${escapePdfText(
      params.footer || 'YetaOS Institutional System · Hetauda City College · Asia/Kathmandu'
    )}) Tj`
  )
  ops.push('ET')

  const streamContent = ops.join('\n')
  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n`,
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
    `6 0 obj\n<< /Length ${Buffer.byteLength(streamContent, 'utf8')} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
  ]

  let pdf = '%PDF-1.4\n'
  const offsets: number[] = [0]
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'))
    pdf += obj
  }

  const xrefOffset = Buffer.byteLength(pdf, 'utf8')
  pdf += `xref\n0 ${objects.length + 1}\n`
  pdf += '0000000000 65535 f \n'
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`

  return Buffer.from(pdf, 'utf8')
}
