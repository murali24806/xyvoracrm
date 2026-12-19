import { notFound, redirect } from 'next/navigation'
import { admin, me } from '../../../lib/sb'
import { formatDate, formatINR } from '../../../lib/format'
import InvoiceBillActions from '../../../components/InvoiceBillActions'

export const dynamic = 'force-dynamic'

export default async function InvoiceBillPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const user = await me()
  if (!user) redirect('/')

  const { id } = await params
  const db = admin()
  const [{ data: inv }, { data: items }, { data: settings }] = await Promise.all([
    db.from('invoices').select('*').eq('id', id).single(),
    db.from('invoice_items').select('*').eq('invoice_id', id).order('position'),
    db.from('agency_settings').select('*').eq('id', 1).single(),
  ])

  if (!inv) notFound()
  if (user.role !== 'admin' && inv.client_id !== user.id) {
    redirect(user.role === 'client' ? '/dashboard' : '/admin')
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
    .join(' • ')

  const subtotal = Number(inv.subtotal || 0)
  const discountAmount = Number(inv.discount_amount || 0)
  const gstPercent = Number(inv.gst_percent || 18)
  const gstAmount = Number(inv.gst_amount || 0)
  const total = Number(inv.total || 0)
  const amountPaid = Number(inv.amount_paid || 0)
  const balance = Math.max(0, total - amountPaid)

  const lineItems = (items ?? []).map(i => ({
    description: i.description,
    quantity: Number(i.quantity || 1),
    unitPrice: Number(i.unit_price || 0),
    amount: Number(i.amount || 0),
  }))

  const billData = {
    invoiceNumber: inv.invoice_number,
    status: inv.status,
    issueDate: formatDate(inv.issue_date),
    dueDate: formatDate(inv.due_date),
    agencyName: settings?.agency_name || 'XyvorA',
    tagline:
      settings?.tagline && settings.tagline !== 'Digital & Brand Studio'
        ? settings.tagline
        : '',
    agencyGst: settings?.gst_number || '',
    agencyAddress: settings?.address || '',
    agencyEmail: settings?.email || '',
    agencyPhone: settings?.phone || '',
    clientName: clientProfile?.name || 'Client',
    clientCompany: details?.company || '',
    clientEmail: clientProfile?.email || '',
    clientGst: details?.gst_number || '',
    clientAddress: details?.address || '',
    items: lineItems,
    subtotal,
    discountAmount,
    gstPercent,
    gstAmount,
    total,
    amountPaid,
    upiId: settings?.upi_id || '',
    bankSummary,
    terms:
      settings?.invoice_terms ||
      'Payment due within 14 days. Thank you for partnering with XyvorA.',
  }

  return (
    <main className="bill-page">
      <div className="bill-top-wrap no-print">
        <a
          href={user.role === 'admin' ? '/admin/invoices' : '/dashboard'}
          className="ghost sm"
        >
          ← Back
        </a>
        <InvoiceBillActions invoiceId={inv.id} data={billData} />
      </div>

      <article className="bill-sheet">
        <header className="bill-header">
          <div className="bill-brand">
            <div className="bill-logo-box">
              <img src="/logo.png" alt={billData.agencyName} />
            </div>
            <div>
              <h1>{billData.agencyName}</h1>
              {billData.tagline && <p>{billData.tagline}</p>}
            </div>
          </div>

          <div className="bill-meta">
            <span className="bill-doc-label">TAX INVOICE</span>
            <strong>{billData.invoiceNumber}</strong>
          </div>
        </header>

        <section className="bill-parties">
          <div className="bill-party-box">
            <span className="note-label">From</span>
            <strong>{billData.agencyName}</strong>
            {billData.agencyGst && <small>GSTIN: {billData.agencyGst}</small>}
            {billData.agencyAddress && <small>{billData.agencyAddress}</small>}
            {billData.agencyEmail && <small>{billData.agencyEmail}</small>}
            {billData.agencyPhone && <small>{billData.agencyPhone}</small>}
          </div>
          <div className="bill-party-box">
            <span className="note-label">Bill To</span>
            <strong>{billData.clientCompany || billData.clientName}</strong>
            {billData.clientCompany && <small>Attn: {billData.clientName}</small>}
            {billData.clientGst && <small>GSTIN: {billData.clientGst}</small>}
            {billData.clientAddress && <small>{billData.clientAddress}</small>}
            {billData.clientEmail && <small>{billData.clientEmail}</small>}
          </div>
        </section>

        <section className="bill-dates-strip">
          <span>
            Issue Date: <strong>{billData.issueDate}</strong>
          </span>
          <span>
            Due Date: <strong>{billData.dueDate}</strong>
          </span>
          <span>
            Balance Due: <strong>{formatINR(balance)}</strong>
          </span>
        </section>

        <div className="bill-table-wrap">
          <table className="bill-table">
            <thead>
              <tr>
                <th>Description</th>
                <th>Qty</th>
                <th>Rate</th>
                <th className="num">Amount</th>
              </tr>
            </thead>
            <tbody>
              {lineItems.map((item, idx) => (
                <tr key={idx}>
                  <td>{item.description}</td>
                  <td>{item.quantity}</td>
                  <td>{formatINR(item.unitPrice)}</td>
                  <td className="num">
                    <strong>{formatINR(item.amount)}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <section className="bill-footer-grid">
          <div className="bill-pay-box">
            <span className="note-label">Payment Details</span>
            {billData.upiId && (
              <p>
                <strong>UPI ID:</strong> {billData.upiId}
              </p>
            )}
            {billData.bankSummary && (
              <p>
                <strong>Bank:</strong> {billData.bankSummary}
              </p>
            )}
            {inv.notes && (
              <p className="muted" style={{ marginTop: '0.4rem' }}>
                {inv.notes}
              </p>
            )}
            {inv.upi_link && balance > 0 && (
              <a href={inv.upi_link} className="btn sm no-print" style={{ marginTop: '0.5rem' }}>
                Pay via UPI ({formatINR(balance)})
              </a>
            )}
          </div>

          <div className="bill-totals">
            <div className="row">
              <span className="muted">Subtotal</span>
              <strong>{formatINR(subtotal)}</strong>
            </div>
            {discountAmount > 0 && (
              <div className="row">
                <span className="muted">Discount</span>
                <strong>-{formatINR(discountAmount)}</strong>
              </div>
            )}
            <div className="row">
              <span className="muted">GST ({gstPercent}%)</span>
              <strong>{formatINR(gstAmount)}</strong>
            </div>
            <div className="bill-grand-total">
              <span>Grand Total</span>
              <strong>{formatINR(total)}</strong>
            </div>
            {amountPaid > 0 && (
              <>
                <div className="row">
                  <span className="ok-text">Paid</span>
                  <strong className="ok-text">{formatINR(amountPaid)}</strong>
                </div>
                <div className="row">
                  <span>Balance Due</span>
                  <strong className={balance > 0 ? 'err' : 'ok-text'}>{formatINR(balance)}</strong>
                </div>
              </>
            )}
          </div>
        </section>

        <footer className="bill-terms">{billData.terms}</footer>
      </article>
    </main>
  )
}
