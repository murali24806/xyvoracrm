import { NextResponse, type NextRequest } from 'next/server'
import { admin, me } from '../../../../../lib/sb'
import { formatDate } from '../../../../../lib/format'
import { buildInvoicePdf } from '../../../../../lib/pdf'

export const dynamic = 'force-dynamic'

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await me()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const db = admin()
  const [{ data: inv }, { data: items }, { data: settings }] = await Promise.all([
    db.from('invoices').select('*').eq('id', id).single(),
    db.from('invoice_items').select('*').eq('invoice_id', id).order('position'),
    db.from('agency_settings').select('*').eq('id', 1).single(),
  ])

  if (!inv) return NextResponse.json({ error: 'Invoice not found' }, { status: 404 })
  if (user.role !== 'admin' && inv.client_id !== user.id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const [{ data: clientProfile }, { data: details }] = await Promise.all([
    db.from('profiles').select('name,email').eq('id', inv.client_id).single(),
    db
      .from('client_details')
      .select('company,gst_number,address')
      .eq('client_id', inv.client_id)
      .single(),
  ])
  const bankSummary = [
    settings?.bank_name,
    settings?.bank_account_number ? `A/C: ${settings.bank_account_number}` : null,
    settings?.bank_ifsc ? `IFSC: ${settings.bank_ifsc}` : null,
  ]
    .filter(Boolean)
    .join(' | ')

  const pdfBytes = buildInvoicePdf({
    invoiceNumber: inv.invoice_number,
    status: inv.status,
    issueDate: formatDate(inv.issue_date),
    dueDate: formatDate(inv.due_date),
    agencyName: settings?.agency_name || 'XyvorA',
    agencyGst: settings?.gst_number || undefined,
    agencyAddress: settings?.address || undefined,
    agencyEmail: settings?.email || undefined,
    agencyPhone: settings?.phone || undefined,
    bankSummary: bankSummary || undefined,
    upiId: settings?.upi_id || undefined,
    clientName: clientProfile?.name || 'Client',
    clientCompany: details?.company || undefined,
    clientEmail: clientProfile?.email || undefined,
    clientGst: details?.gst_number || undefined,
    clientAddress: details?.address || undefined,
    items: (items ?? []).map(i => ({
      description: i.description,
      quantity: Number(i.quantity || 1),
      unitPrice: Number(i.unit_price || 0),
      amount: Number(i.amount || 0),
    })),
    subtotal: Number(inv.subtotal || 0),
    discountAmount: Number(inv.discount_amount || 0),
    gstPercent: Number(inv.gst_percent || 18),
    gstAmount: Number(inv.gst_amount || 0),
    total: Number(inv.total || 0),
    amountPaid: Number(inv.amount_paid || 0),
    notes: inv.notes || undefined,
    terms: settings?.invoice_terms || undefined,
  })

  return new NextResponse(Buffer.from(pdfBytes), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${inv.invoice_number}.pdf"`,
      'Cache-Control': 'no-store',
    },
  })
}
