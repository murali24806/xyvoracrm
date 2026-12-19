import { notFound, redirect } from 'next/navigation'
import { admin, isAdminRole, isManagerOrAdmin, me } from '../../../../lib/sb'
import ClientProfileView from '../../../../components/ClientProfileView'
import type { ExtendedClient } from '../../../../components/ClientsManager'

export const dynamic = 'force-dynamic'

export default async function ClientProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await me()
  if (!user) redirect('/')
  if (!isManagerOrAdmin(user.role)) redirect('/admin')

  const { id } = await params
  const isAdmin = isAdminRole(user.role)
  const db = admin()

  const [
    { data: profile },
    { data: det },
    { data: authRes },
    { data: projects },
    { data: invoices },
    { data: files },
    { data: renewals },
    { data: activities },
  ] = await Promise.all([
    db.from('profiles').select('*').eq('id', id).single(),
    db.from('client_details').select('*').eq('client_id', id).single(),
    db.auth.admin.getUserById(id),
    db.from('projects').select('*').eq('client_id', id).order('created_at', { ascending: false }),
    isAdmin
      ? db.from('invoices').select('id,invoice_number,status,total,amount_paid,due_date').eq('client_id', id).order('created_at', { ascending: false })
      : Promise.resolve({ data: [] }),
    db.from('files').select('id,file_name,category,size_bytes,created_at').eq('client_id', id).order('created_at', { ascending: false }),
    db.from('renewals').select('id,category,service_name,renewal_date,cost,status').eq('client_id', id).order('renewal_date'),
    db.from('activities').select('id,activity_type,title,body,actor_name,created_at').eq('client_id', id).order('created_at', { ascending: false }).limit(50),
  ])

  if (!profile) notFound()

  const authUser = authRes?.user
  const meta = (authUser?.user_metadata ?? {}) as Record<string, unknown>
  const bannedUntil = (authUser as { banned_until?: string | null } | undefined)?.banned_until

  const client: ExtendedClient = {
    id: profile.id,
    name: profile.name ?? 'Client',
    email: profile.email ?? authUser?.email ?? '',
    company: det?.company ?? (typeof meta.company === 'string' ? meta.company : ''),
    phone: det?.phone ?? profile.phone ?? (typeof meta.phone === 'string' ? meta.phone : ''),
    gstNumber: det?.gst_number ?? '',
    address: det?.address ?? '',
    website: det?.website ?? '',
    industry: det?.industry ?? '',
    source: det?.source ?? '',
    tags: Array.isArray(det?.tags) ? det.tags : [],
    adminNote: det?.admin_note ?? (typeof meta.admin_note === 'string' ? meta.admin_note : ''),
    projectCount: (projects ?? []).length,
    lastSignInAt: authUser?.last_sign_in_at ?? null,
    createdAt: authUser?.created_at ?? profile.created_at ?? null,
    isBanned: Boolean(bannedUntil && new Date(bannedUntil).getTime() > Date.now()),
  }

  return (
    <ClientProfileView
      client={client}
      projects={(projects ?? []).map(p => ({
        id: p.id,
        title: p.title,
        status: p.status ?? 'Active',
        progress: Number(p.progress ?? 0),
        service_type: p.service_type ?? 'website',
        deadline: p.deadline ?? null,
      }))}
      invoices={(invoices ?? []).map(i => ({
        id: i.id,
        invoice_number: i.invoice_number,
        status: i.status,
        total: Number(i.total ?? 0),
        amount_paid: Number(i.amount_paid ?? 0),
        due_date: i.due_date,
      }))}
      files={(files ?? []).map(f => ({
        id: f.id,
        file_name: f.file_name,
        category: f.category ?? 'deliverable',
        size_bytes: Number(f.size_bytes ?? 0),
        created_at: f.created_at ?? '',
      }))}
      renewals={(renewals ?? []).map(r => ({
        id: r.id,
        category: r.category,
        service_name: r.service_name,
        renewal_date: r.renewal_date,
        cost: Number(r.cost ?? 0),
        status: r.status,
      }))}
      activities={(activities ?? []).map(a => ({
        id: a.id,
        activity_type: a.activity_type,
        title: a.title,
        body: a.body ?? null,
        actor_name: a.actor_name ?? null,
        created_at: a.created_at ?? '',
      }))}
      isAdmin={isAdmin}
    />
  )
}
