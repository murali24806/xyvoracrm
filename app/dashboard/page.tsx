import { redirect } from 'next/navigation'
import { admin, isStaffRole, me, server } from '../../lib/sb'
import { getTimerStatus, parseSecret } from '../../lib/secrets'
import ClientPortal, { type ClientProject } from '../../components/ClientPortal'

export const dynamic = 'force-dynamic'

export default async function Dashboard() {
  const u = await me()
  if (!u) redirect('/')
  if (isStaffRole(u.role)) redirect('/admin')

  const db = admin()
  const { data: projectRows } = await (await server())
    .from('projects')
    .select('*')
    .order('created_at', { ascending: false })

  const ids = (projectRows ?? []).map(p => p.id)

  const [
    { data: secRows },
    { data: milestoneRows },
    { data: commentRows },
    { data: fileRows },
    { data: invoiceRows },
    { data: renewalRows },
    { data: activityRows },
    { data: settings },
    { data: authRes },
    { data: details },
    { data: contractRows },
    { data: ticketRows },
    { data: ticketReplyRows },
  ] = await Promise.all([
    ids.length
      ? db.from('project_secrets').select('project_id,prototype_url').in('project_id', ids)
      : Promise.resolve({ data: [] as { project_id: string; prototype_url: string | null }[] }),
    ids.length
      ? db.from('milestones').select('*').in('project_id', ids).order('position')
      : Promise.resolve({ data: [] }),
    ids.length
      ? db
          .from('comments')
          .select('id,project_id,author_name,author_role,body,created_at')
          .in('project_id', ids)
          .eq('is_internal', false)
          .order('created_at', { ascending: false })
      : Promise.resolve({ data: [] }),
    db.from('files').select('*').eq('client_id', u.id).order('created_at', { ascending: false }),
    db.from('invoices').select('*').eq('client_id', u.id).order('issue_date', { ascending: false }),
    db.from('renewals').select('*').eq('client_id', u.id).order('renewal_date'),
    db
      .from('activities')
      .select('id,entity_type,entity_id,activity_type,title,body,created_at')
      .eq('client_id', u.id)
      .neq('activity_type', 'audit')
      .order('created_at', { ascending: false })
      .limit(40),
    db.from('agency_settings').select('agency_name,upi_id,bank_name,bank_account_number,bank_ifsc').eq('id', 1).single(),
    db.auth.admin.getUserById(u.id),
    db.from('client_details').select('*').eq('client_id', u.id).single(),
    db.from('contracts').select('*').eq('client_id', u.id).neq('status', 'Draft').order('created_at', { ascending: false }),
    db.from('tickets').select('*').eq('client_id', u.id).order('updated_at', { ascending: false }),
    db.from('ticket_replies').select('*').order('created_at', { ascending: true }),
  ])

  const meta = (authRes?.user?.user_metadata ?? {}) as Record<string, unknown>
  const avatarPath = typeof meta.avatar_path === 'string' ? meta.avatar_path : ''
  const profileData = {
    name: u.name ?? '',
    email: u.email,
    company: (details?.company as string | null) ?? (typeof meta.company === 'string' ? meta.company : ''),
    phone: (details?.phone as string | null) ?? (typeof meta.phone === 'string' ? meta.phone : ''),
    gstNumber: (details?.gst_number as string | null) ?? (typeof meta.gst_number === 'string' ? meta.gst_number : ''),
    website: (details?.website as string | null) ?? (typeof meta.website === 'string' ? meta.website : ''),
    industry: (details?.industry as string | null) ?? (typeof meta.industry === 'string' ? meta.industry : ''),
    address: (details?.address as string | null) ?? (typeof meta.address === 'string' ? meta.address : ''),
    avatarUrl: avatarPath
      ? `/api/profile/avatar?uid=${encodeURIComponent(u.id)}&t=${String(meta.avatar_updated_at ?? '')}`
      : '',
  }

  const secretMap = new Map(
    (secRows ?? []).map(x => [x.project_id, parseSecret(x.prototype_url)])
  )

  const activeInvoiceIds = new Set((invoiceRows ?? []).map(i => i.id))
  const visibleTimeline = (activityRows ?? [])
    .filter(a => {
      if (a.activity_type === 'invoice' || a.entity_type === 'invoice') {
        return Boolean(a.entity_id && activeInvoiceIds.has(a.entity_id))
      }
      return true
    })
    .slice(0, 20)

  const rank: Record<string, number> = {
    Active: 0,
    'In review': 1,
    'On hold': 2,
    Completed: 3,
  }

  const now = Date.now()
  const projects: ClientProject[] = (projectRows ?? [])
    .map(p => {
      const sec = secretMap.get(p.id) ?? parseSecret(null)
      const timer = getTimerStatus(sec, now)
      return {
        id: p.id,
        title: p.title,
        status: p.status ?? 'Active',
        service_type: p.service_type ?? 'website',
        start_date: p.start_date ?? null,
        deadline: p.deadline ?? null,
        progress: Number(p.progress ?? 0),
        notes: p.notes ?? '',
        hasPrototype: Boolean(sec.url),
        timerEnabled: timer.enabled,
        timerMinutes: timer.minutes,
        timerExpiresAt: timer.expiresAt,
        timerExpired: timer.expired,
        created_at: p.created_at ?? '',
      }
    })
    .sort((a, b) => (rank[a.status] ?? 9) - (rank[b.status] ?? 9))

  return (
    <ClientPortal
      name={u.name}
      email={u.email}
      company={u.company}
      projects={projects}
      milestones={(milestoneRows ?? []).map(m => ({
        id: m.id,
        project_id: m.project_id,
        title: m.title,
        description: m.description ?? '',
        due_date: m.due_date ?? '',
        status: m.status,
        client_feedback: m.client_feedback ?? '',
      }))}
      comments={(commentRows ?? []).map(c => ({
        id: c.id,
        project_id: c.project_id,
        author_name: c.author_name ?? 'XyvorA',
        author_role: c.author_role ?? 'team',
        body: c.body,
        created_at: c.created_at ?? '',
      }))}
      files={(fileRows ?? []).map(f => ({
        id: f.id,
        project_id: f.project_id ?? null,
        file_name: f.file_name,
        category: f.category ?? 'deliverable',
        size_bytes: Number(f.size_bytes ?? 0),
        created_at: f.created_at ?? '',
      }))}
      invoices={(invoiceRows ?? []).map(i => ({
        id: i.id,
        invoice_number: i.invoice_number,
        status: i.status,
        issue_date: i.issue_date,
        due_date: i.due_date,
        total: Number(i.total ?? 0),
        amount_paid: Number(i.amount_paid ?? 0),
        payment_link: i.payment_link ?? '',
        upi_link: i.upi_link ?? '',
      }))}
      renewals={(renewalRows ?? []).map(r => ({
        id: r.id,
        category: r.category,
        service_name: r.service_name,
        renewal_date: r.renewal_date,
        cost: Number(r.cost ?? 0),
        billing_cycle: r.billing_cycle,
        status: r.status,
      }))}
      timeline={visibleTimeline.map(a => ({
        id: a.id,
        activity_type: a.activity_type,
        title: a.title,
        body: a.body ?? '',
        created_at: a.created_at ?? '',
      }))}
      agencyUpiId={settings?.upi_id ?? ''}
      profile={profileData}
      contracts={(contractRows ?? []).map(c => ({
        id: c.id,
        contract_number: c.contract_number,
        title: c.title,
        body: c.body,
        status: c.status,
        start_date: c.start_date ?? '',
        end_date: c.end_date ?? '',
        signed_name: c.signed_name ?? '',
        signed_at: c.signed_at ?? '',
      }))}
      tickets={(ticketRows ?? []).map(t => ({
        id: t.id,
        ticket_number: t.ticket_number,
        subject: t.subject,
        message: t.message,
        status: t.status,
        priority: t.priority,
        created_at: t.created_at ?? '',
        replies: (ticketReplyRows ?? [])
          .filter(r => r.ticket_id === t.id)
          .map(r => ({
            id: r.id,
            author_name: r.author_name ?? 'Team',
            author_role: r.author_role ?? 'member',
            body: r.body,
            created_at: r.created_at ?? '',
          })),
      }))}
    />
  )
}
