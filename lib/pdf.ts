export type InvoicePdfLine = {
  description: string
  quantity: number
  unitPrice: number
  amount: number
}

export type InvoicePdfData = {
  invoiceNumber: string
  status: string
  issueDate: string
  dueDate: string
  agencyName: string
  agencyGst?: string
  agencyAddress?: string
  agencyEmail?: string
  agencyPhone?: string
  bankSummary?: string
  upiId?: string
  clientName: string
  clientCompany?: string
  clientEmail?: string
  clientGst?: string
  clientAddress?: string
  items: InvoicePdfLine[]
  subtotal: number
  discountAmount: number
  gstPercent: number
  gstAmount: number
  total: number
  amountPaid: number
  notes?: string
  terms?: string
}

function pdfEsc(input: string): string {
  // Replace rupee symbol with Rs. for standard Type1 Helvetica WinAnsi compatibility
  const ascii = input
    .replace(/₹/g, 'Rs. ')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
  return ascii
}

function money(val: number): string {
  return `Rs. ${Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

/** Generates a standards-compliant A4 PDF binary for an XyvorA invoice. */
export function buildInvoicePdf(data: InvoicePdfData): Uint8Array {
  const ops: string[] = []
  const text = (x: number, y: number, str: string, size = 10, bold = false, rgb = '0.06 0.09 0.16') => {
    ops.push(`BT /${bold ? 'F2' : 'F1'} ${size} Tf ${rgb} rg 1 0 0 1 ${x} ${y} Tm (${pdfEsc(str)}) Tj ET`)
  }
  const line = (x1: number, y1: number, x2: number, y2: number, w = 0.6, rgb = '0.88 0.91 0.94') => {
    ops.push(`${w} w ${rgb} RG ${x1} ${y1} m ${x2} ${y2} l S`)
  }
  const rect = (x: number, y: number, w: number, h: number, rgb = '0.96 0.97 0.99') => {
    ops.push(`${rgb} rg ${x} ${y} ${w} ${h} re f`)
  }

  // Header bar
  rect(42, 745, 511, 56, '0.12 0.23 0.37')
  text(58, 777, data.agencyName || 'XyvorA', 18, true, '1 1 1')
  text(58, 759, 'TAX INVOICE', 10, false, '0.80 0.88 0.95')
  text(410, 777, data.invoiceNumber, 14, true, '1 1 1')
  text(410, 760, `Status: ${data.status.toUpperCase()}`, 9, false, '0.80 0.88 0.95')

  // Agency & Invoice Meta
  let y = 720
  if (data.agencyGst) {
    text(44, y, `GSTIN: ${data.agencyGst}`, 9, false, '0.35 0.42 0.50')
    y -= 13
  }
  if (data.agencyAddress) {
    text(44, y, data.agencyAddress.slice(0, 68), 9, false, '0.35 0.42 0.50')
    y -= 13
  }
  if (data.agencyEmail || data.agencyPhone) {
    text(44, y, [data.agencyEmail, data.agencyPhone].filter(Boolean).join(' | '), 9, false, '0.35 0.42 0.50')
  }

  text(380, 720, `Issue Date: ${data.issueDate}`, 9.5, false)
  text(380, 706, `Due Date:   ${data.dueDate}`, 9.5, true)

  line(42, 672, 553, 672)

  // Bill To
  text(44, 654, 'BILL TO', 8.5, true, '0.40 0.46 0.54')
  text(44, 639, data.clientCompany || data.clientName, 11, true)
  let cy = 625
  if (data.clientCompany && data.clientName) {
    text(44, cy, `Attn: ${data.clientName}`, 9.5, false)
    cy -= 13
  }
  if (data.clientEmail) {
    text(44, cy, data.clientEmail, 9, false, '0.35 0.42 0.50')
    cy -= 13
  }
  if (data.clientGst) {
    text(44, cy, `Client GSTIN: ${data.clientGst}`, 9, false, '0.35 0.42 0.50')
    cy -= 13
  }
  if (data.clientAddress) {
    text(44, cy, data.clientAddress.slice(0, 72), 9, false, '0.35 0.42 0.50')
  }

  // Table header
  const tableTop = 555
  rect(42, tableTop, 511, 22, '0.94 0.96 0.98')
  text(50, tableTop + 7, 'DESCRIPTION', 8.5, true, '0.35 0.42 0.50')
  text(335, tableTop + 7, 'QTY', 8.5, true, '0.35 0.42 0.50')
  text(395, tableTop + 7, 'RATE', 8.5, true, '0.35 0.42 0.50')
  text(475, tableTop + 7, 'AMOUNT', 8.5, true, '0.35 0.42 0.50')

  let rowY = tableTop - 20
  const maxItems = Math.min(data.items.length, 14)
  for (let i = 0; i < maxItems; i++) {
    const item = data.items[i]
    text(50, rowY, item.description.slice(0, 48), 9.5, false)
    text(335, rowY, String(item.quantity), 9.5, false)
    text(395, rowY, money(item.unitPrice), 9.5, false)
    text(475, rowY, money(item.amount), 9.5, true)
    line(42, rowY - 8, 553, rowY - 8, 0.4)
    rowY -= 24
  }

  // Totals box
  const sumY = Math.max(195, rowY - 18)
  text(365, sumY, 'Subtotal:', 9.5, false)
  text(470, sumY, money(data.subtotal), 9.5, false)

  let curSumY = sumY - 16
  if (data.discountAmount > 0) {
    text(365, curSumY, 'Discount:', 9.5, false)
    text(470, curSumY, `-${money(data.discountAmount)}`, 9.5, false)
    curSumY -= 16
  }

  text(365, curSumY, `GST (${data.gstPercent}%):`, 9.5, false)
  text(470, curSumY, money(data.gstAmount), 9.5, false)
  curSumY -= 18

  rect(358, curSumY - 6, 195, 22, '0.94 0.98 0.97')
  text(365, curSumY, 'Total:', 11, true, '0.06 0.46 0.43')
  text(470, curSumY, money(data.total), 11, true, '0.06 0.46 0.43')
  curSumY -= 22

  if (data.amountPaid > 0) {
    text(365, curSumY, 'Paid:', 9.5, false)
    text(470, curSumY, money(data.amountPaid), 9.5, false)
    curSumY -= 16
    const balance = Math.max(0, data.total - data.amountPaid)
    text(365, curSumY, 'Balance Due:', 9.5, true)
    text(470, curSumY, money(balance), 9.5, true)
  }

  // Payment details & Notes at bottom
  let footY = 145
  line(42, footY + 18, 553, footY + 18)
  if (data.upiId || data.bankSummary) {
    text(44, footY, 'PAYMENT DETAILS', 8.5, true, '0.35 0.42 0.50')
    footY -= 14
    if (data.upiId) {
      text(44, footY, `UPI ID: ${data.upiId}`, 9, false)
      footY -= 13
    }
    if (data.bankSummary) {
      text(44, footY, data.bankSummary.slice(0, 82), 9, false)
      footY -= 13
    }
  }
  if (data.notes) {
    text(44, footY, `Notes: ${data.notes.slice(0, 82)}`, 8.5, false, '0.35 0.42 0.50')
    footY -= 13
  }
  if (data.terms) {
    text(44, 52, data.terms.slice(0, 92), 8, false, '0.45 0.52 0.60')
  }

  const stream = ops.join('\n')
  const objs: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
    `6 0 obj\n<< /Length ${Buffer.byteLength(stream, 'utf8')} >>\nstream\n${stream}\nendstream\nendobj\n`,
  ]

  let pdf = '%PDF-1.4\n'
  const offsets: number[] = [0]
  for (const obj of objs) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'))
    pdf += obj
  }
  const xrefOffset = Buffer.byteLength(pdf, 'utf8')
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`
  for (let i = 1; i <= objs.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`
  }
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`

  return new Uint8Array(Buffer.from(pdf, 'utf8'))
}
