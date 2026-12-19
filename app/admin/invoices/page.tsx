import { redirect } from 'next/navigation'
import { admin, isAdminRole, me } from '../../../lib/sb'
import { isResendConfigured } from '../../../lib/integrations/resend'
import InvoicesManager from '../../../components/InvoicesManager'
import AiQuotationPanel from '../../../components/AiQuotationPanel'
import InvoiceExtras from '../../../components/InvoiceExtras'

export const dynamic = 'force-dynamic'

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: Promise<{ new?: string }>
}) {
  const user = await me()
  if (!user) redirect('/')
  if (!isAdminRole(user.role)) redirect('/admin')

  const sp = await searchParams
  const db = admin()

  const [
    { data: invoiceRows },
    { data: proposalRows },
    { data: paymentRows },
    { data: proofRows },
    { data: recurringRows },
    { data: clients },
    { data: projects },
    { data: milestones },
  ] = await Promise.all([
    db.from('invoices').select('*').order('created_at', { ascending: false }),
    db.from('proposals').select('*').order('created_at', { ascending: false }),
    db.from('payments').select('*,invoices(invoice_number)').order('payment_date', { ascending: false }),
    db.from('payment_proofs').select('*,invoices(invoice_number)').order('created_at', { ascending: false }),
    db.from('recurring_invoices').select('*').order('next_run_date'),
    db.from('profiles').select('id,name,email').eq('role', 'client').order('name'),
    db.from('projects').select('id,client_id,title').order('created_at', { ascending: false }),
    db.from('milestones').select('id,project_id,title,amount').order('position'),
  ])

  const clientMap = new Map((clients ?? []).map(c => [c.id, c.name || c.email || 'Client']))
  const clientList = (clients ?? []).map(c => ({
    id: c.id,
    name: c.name || c.email || 'Client',
    email: c.email || '',
  }))

  return (
    <div className="stack">
      <InvoicesManager
        invoices={(invoiceRows ?? []).map(i => ({
          id: i.id,
          invoice_number: i.invoice_number,
          client_id: i.client_id,
          clientName: clientMap.get(i.client_id) ?? 'Client',
          status: i.status,
          issue_date: i.issue_date,
          due_date: i.due_date,
          subtotal: Number(i.subtotal ?? 0),
          discount_amount: Number(i.discount_amount ?? 0),
          gst_percent: Number(i.gst_percent ?? 18),
          gst_amount: Number(i.gst_amount ?? 0),
          total: Number(i.total ?? 0),
          amount_paid: Number(i.amount_paid ?? 0),
          payment_link: i.payment_link ?? '',
          upi_link: i.upi_link ?? '',
        }))}
        proposals={(proposalRows ?? []).map(p => ({
          id: p.id,
          proposal_number: p.proposal_number,
          client_id: p.client_id ?? null,
          clientName: p.client_id ? clientMap.get(p.client_id) ?? 'Client' : 'Unassigned',
          title: p.title,
          total: Number(p.total ?? 0),
          valid_until: p.valid_until ?? '',
          status: p.status,
        }))}
        payments={(paymentRows ?? []).map(p => {
          const inv = p.invoices as unknown as { invoice_number?: string } | null
          return {
            id: p.id,
            invoice_number: inv?.invoice_number ?? '—',
            clientName: clientMap.get(p.client_id) ?? 'Client',
            amount: Number(p.amount ?? 0),
            payment_date: p.payment_date,
            method: p.method,
            reference: p.reference ?? '',
          }
        })}
        clients={clientList}
        projects={(projects ?? []).map(p => ({ id: p.id, client_id: p.client_id, title: p.title }))}
        milestones={(milestones ?? []).map(m => ({
          id: m.id,
          project_id: m.project_id,
          title: m.title,
          amount: Number(m.amount ?? 0),
        }))}
        resendConfigured={isResendConfigured()}
        openNewByDefault={sp.new === '1'}
      />

      <AiQuotationPanel clients={clientList} />

      <InvoiceExtras
        clients={clientList}
        proofs={(proofRows ?? []).map(p => {
          const inv = p.invoices as unknown as { invoice_number?: string } | null
          return {
            id: p.id,
            invoice_number: inv?.invoice_number ?? '—',
            clientName: clientMap.get(p.client_id) ?? 'Client',
            amount: Number(p.amount ?? 0),
            utr_reference: p.utr_reference,
            status: p.status,
            notes: p.notes ?? '',
            created_at: p.created_at ?? '',
          }
        })}
        recurring={(recurringRows ?? []).map(r => ({
          id: r.id,
          clientName: clientMap.get(r.client_id) ?? 'Client',
          title: r.title,
          frequency: r.frequency,
          amount: Number(r.amount ?? 0),
          gst_percent: Number(r.gst_percent ?? 18),
          next_run_date: r.next_run_date,
          active: Boolean(r.active),
        }))}
      />
    </div>
  )
}
