export function formatINR(amount: number | string | null | undefined): string {
  const num = Number(amount ?? 0)
  const safe = Number.isFinite(num) ? num : 0
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(safe)
}

export function formatDate(iso: string | null | undefined, fallback = '—'): string {
  if (!iso) return fallback
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return fallback
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(d)
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d)
}

export function daysBetween(targetIso: string | null | undefined, now = new Date()): number | null {
  if (!targetIso) return null
  const target = new Date(targetIso)
  if (Number.isNaN(target.getTime())) return null
  const a = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  const b = Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), target.getUTCDate())
  return Math.round((b - a) / 86_400_000)
}

export function sanitizePhoneForWhatsApp(phone: string | null | undefined): string {
  const digits = String(phone ?? '').replace(/\D/g, '')
  if (!digits) return ''
  if (digits.length === 10) return `91${digits}`
  return digits
}

export function buildWhatsAppLink(phone: string | null | undefined, text: string): string | null {
  const num = sanitizePhoneForWhatsApp(phone)
  if (!num) return null
  return `https://wa.me/${num}?text=${encodeURIComponent(text)}`
}

export function buildMailtoLink(
  email: string | null | undefined,
  subject: string,
  body: string
): string | null {
  const addr = String(email ?? '').trim()
  if (!addr) return null
  return `mailto:${encodeURIComponent(addr)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}

export function buildUpiPaymentLink({
  upiId,
  payeeName,
  amount,
  invoiceNumber,
}: {
  upiId?: string | null
  payeeName?: string | null
  amount: number
  invoiceNumber: string
}): string | null {
  const pa = (upiId ?? '').trim()
  if (!pa) return null
  const pn = encodeURIComponent((payeeName ?? 'XyvorA').trim() || 'XyvorA')
  const am = Math.max(1, amount).toFixed(2)
  const tn = encodeURIComponent(`Invoice ${invoiceNumber}`)
  return `upi://pay?pa=${encodeURIComponent(pa)}&pn=${pn}&am=${am}&cu=INR&tn=${tn}`
}

export function toCsv(headers: string[], rows: (string | number | null | undefined)[][]): string {
  const esc = (v: string | number | null | undefined) => {
    const str = String(v ?? '')
    if (/[",\n\r]/.test(str)) return `"${str.replace(/"/g, '""')}"`
    return str
  }
  return '\uFEFF' + [headers.map(esc).join(','), ...rows.map(r => r.map(esc).join(','))].join('\r\n')
}

export function toExcelXml(
  sheetName: string,
  headers: string[],
  rows: (string | number | null | undefined)[][]
): string {
  const esc = (v: string | number | null | undefined) =>
    String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')

  const headerXml = `<Row>${headers.map(h => `<Cell><Data ss:Type="String">${esc(h)}</Data></Cell>`).join('')}</Row>`
  const bodyXml = rows
    .map(
      row =>
        `<Row>${row
          .map(cell => {
            const isNum = typeof cell === 'number' && Number.isFinite(cell)
            return `<Cell><Data ss:Type="${isNum ? 'Number' : 'String'}">${esc(cell)}</Data></Cell>`
          })
          .join('')}</Row>`
    )
    .join('')

  return `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Worksheet ss:Name="${esc(sheetName)}">
  <Table>${headerXml}${bodyXml}</Table>
 </Worksheet>
</Workbook>`
}
