import { NextResponse, type NextRequest } from 'next/server'
import { admin, me } from '../../../../lib/sb'
import { uploadPrivateFile } from '../../../../lib/integrations/storage'
import { logActivity } from '../../../../lib/audit'
import { notifyAdmins } from '../../../../lib/notify'
import { formatINR } from '../../../../lib/format'

export async function POST(req: NextRequest) {
  const user = await me()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const form = await req.formData()
  const invoiceId = String(form.get('invoice_id') ?? '').trim()
  const amount = Math.max(0, Number(form.get('amount') ?? 0))
  const utrReference = String(form.get('utr_reference') ?? '').trim()
  const notes = String(form.get('notes') ?? '').trim()
  const screenshot = form.get('screenshot') as File | null

  if (!invoiceId || amount <= 0 || !utrReference) {
    return NextResponse.json(
      { error: 'Invoice, valid amount, and UTR / reference number are required.' },
      { status: 400 }
    )
  }

  const db = admin()
  const { data: inv } = await db
    .from('invoices')
    .select('id,invoice_number,client_id,total,amount_paid')
    .eq('id', invoiceId)
    .single()
  if (!inv || inv.client_id !== user.id) {
    return NextResponse.json({ error: 'Invoice not found.' }, { status: 404 })
  }

  let proofPath: string | null = null
  if (screenshot && screenshot.size > 0) {
    if (screenshot.size > 10 * 1024 * 1024) {
      return NextResponse.json({ error: 'Screenshot exceeds 10 MB limit.' }, { status: 400 })
    }
    const buf = Buffer.from(await screenshot.arrayBuffer())
    const up = await uploadPrivateFile({
      clientId: user.id,
      projectId: 'payment-proofs',
      fileName: screenshot.name,
      buffer: buf,
      contentType: screenshot.type || 'image/png',
    })
    if (!up.error) proofPath = up.path
  }

  const { error } = await db.from('payment_proofs').insert({
    invoice_id: invoiceId,
    client_id: user.id,
    amount,
    utr_reference: utrReference,
    proof_path: proofPath,
    notes: notes || null,
    status: 'Pending',
  })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  await logActivity({
    entityType: 'invoice',
    entityId: invoiceId,
    clientId: user.id,
    activityType: 'payment',
    title: `Client submitted payment proof (${formatINR(amount)}) for ${inv.invoice_number}`,
    body: `UTR: ${utrReference}`,
    actor: user,
  })

  await notifyAdmins({
    title: `Payment proof submitted: ${inv.invoice_number}`,
    body: `${user.name || user.email} reported ${formatINR(amount)} (UTR: ${utrReference})`,
    link: '/admin/invoices',
  })

  return NextResponse.json({ ok: true })
}
