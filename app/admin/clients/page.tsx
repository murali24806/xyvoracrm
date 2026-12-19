import { redirect } from 'next/navigation'
import { admin, isAdminRole, isManagerOrAdmin, me } from '../../../lib/sb'
import ClientsManager, { type ExtendedClient } from '../../../components/ClientsManager'

export const dynamic = 'force-dynamic'

export default async function ClientsPage({
  searchParams,
}: {
  searchParams: Promise<{ new?: string }>
}) {
  const user = await me()
  if (!user) redirect('/')
  if (!isManagerOrAdmin(user.role)) redirect('/admin')

  const sp = await searchParams
  const db = admin()
  const [{ data: profiles }, { data: detailsRows }, { data: projects }, { data: authData }] =
    await Promise.all([
      db.from('profiles').select('*').eq('role', 'client').order('name'),
      db.from('client_details').select('*'),
      db.from('projects').select('id,client_id'),
      db.auth.admin.listUsers({ page: 1, perPage: 1000 }),
    ])

  const detailMap = new Map((detailsRows ?? []).map(d => [d.client_id, d]))
  const authMap = new Map((authData?.users ?? []).map(u => [u.id, u]))
  const projCount = new Map<string, number>()
  for (const p of projects ?? []) {
    projCount.set(p.client_id, (projCount.get(p.client_id) ?? 0) + 1)
  }

  const clients: ExtendedClient[] = (profiles ?? []).map(c => {
    const det = detailMap.get(c.id)
    const authUser = authMap.get(c.id)
    const meta = (authUser?.user_metadata ?? {}) as Record<string, unknown>
    const bannedUntil = (authUser as { banned_until?: string | null } | undefined)?.banned_until
    return {
      id: c.id,
      name: c.name ?? 'Client',
      email: c.email ?? authUser?.email ?? '',
      company: det?.company ?? (typeof meta.company === 'string' ? meta.company : ''),
      phone: det?.phone ?? c.phone ?? (typeof meta.phone === 'string' ? meta.phone : ''),
      gstNumber: det?.gst_number ?? '',
      address: det?.address ?? '',
      website: det?.website ?? '',
      industry: det?.industry ?? '',
      source: det?.source ?? '',
      tags: Array.isArray(det?.tags) ? det.tags : [],
      adminNote: det?.admin_note ?? (typeof meta.admin_note === 'string' ? meta.admin_note : ''),
      projectCount: projCount.get(c.id) ?? 0,
      lastSignInAt: authUser?.last_sign_in_at ?? null,
      createdAt: authUser?.created_at ?? c.created_at ?? null,
      isBanned: Boolean(bannedUntil && new Date(bannedUntil).getTime() > Date.now()),
    }
  })

  return (
    <ClientsManager
      clients={clients}
      isAdmin={isAdminRole(user.role)}
      openNewByDefault={sp.new === '1'}
    />
  )
}
