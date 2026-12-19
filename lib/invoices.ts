import { admin } from './sb'

export type LineItemInput = {
  description: string
  quantity: number
  unitPrice: number
}

export function computeTotals({
  items,
  discountAmount = 0,
  discountPercent = 0,
  gstPercent = 18,
}: {
  items: LineItemInput[]
  discountAmount?: number
  discountPercent?: number
  gstPercent?: number
}) {
  const normalized = items
    .map(i => ({
      description: i.description.trim(),
      quantity: Math.max(0, Number(i.quantity) || 0),
      unitPrice: Math.max(0, Number(i.unitPrice) || 0),
    }))
    .filter(i => i.description && i.quantity > 0)
    .map(i => ({
      ...i,
      amount: Math.round(i.quantity * i.unitPrice * 100) / 100,
    }))

  const subtotal = normalized.reduce((sum, i) => sum + i.amount, 0)
  const disc =
    discountAmount > 0
      ? Math.min(subtotal, discountAmount)
      : Math.min(subtotal, Math.round(subtotal * (Math.max(0, discountPercent) / 100) * 100) / 100)
  const taxable = Math.max(0, subtotal - disc)
  const gst = Math.round(taxable * (Math.max(0, gstPercent) / 100) * 100) / 100
  const total = Math.round((taxable + gst) * 100) / 100

  return {
    items: normalized,
    subtotal,
    discountAmount: disc,
    gstPercent: Math.max(0, gstPercent),
    gstAmount: gst,
    total,
  }
}

export async function generateNextInvoiceNumber(): Promise<string> {
  const db = admin()
  const [{ data: settings }, { data: latest }] = await Promise.all([
    db.from('agency_settings').select('invoice_prefix').eq('id', 1).single(),
    db.from('invoices').select('invoice_number').order('created_at', { ascending: false }).limit(50),
  ])

  const prefix = (settings?.invoice_prefix || 'XYV').replace(/[^A-Z0-9]/gi, '').toUpperCase() || 'XYV'
  let maxNum = 0
  for (const row of latest ?? []) {
    const match = String(row.invoice_number ?? '').match(/(\d+)$/)
    if (match) {
      const n = Number(match[1])
      if (Number.isFinite(n) && n > maxNum) maxNum = n
    }
  }
  return `${prefix}-${String(maxNum + 1).padStart(4, '0')}`
}

export async function generateNextProposalNumber(): Promise<string> {
  const { data: latest } = await admin()
    .from('proposals')
    .select('proposal_number')
    .order('created_at', { ascending: false })
    .limit(50)

  let maxNum = 0
  for (const row of latest ?? []) {
    const match = String(row.proposal_number ?? '').match(/(\d+)$/)
    if (match) {
      const n = Number(match[1])
      if (Number.isFinite(n) && n > maxNum) maxNum = n
    }
  }
  return `PROP-${String(maxNum + 1).padStart(4, '0')}`
}

export async function recalculateProjectProgressFromMilestones(projectId: string) {
  const db = admin()
  const { data: rows } = await db
    .from('milestones')
    .select('status')
    .eq('project_id', projectId)

  if (!rows || rows.length === 0) return
  const completedCount = rows.filter(
    r => r.status === 'approved' || r.status === 'completed'
  ).length
  const progress = Math.round((completedCount / rows.length) * 100)
  await db.from('projects').update({ progress }).eq('id', projectId)
}
