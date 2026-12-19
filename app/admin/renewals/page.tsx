import { redirect } from 'next/navigation'
import { admin, isAdminRole, isManagerOrAdmin, me } from '../../../lib/sb'
import RenewalsManager from '../../../components/RenewalsManager'

export const dynamic = 'force-dynamic'

export default async function RenewalsPage() {
  const user = await me()
  if (!user) redirect('/')
  if (!isManagerOrAdmin(user.role)) redirect('/admin')

  const db = admin()
  const [{ data: rows }, { data: clients }] = await Promise.all([
    db.from('renewals').select('*').order('renewal_date'),
    db.from('profiles').select('id,name,email').eq('role', 'client').order('name'),
  ])

  const clientMap = new Map((clients ?? []).map(c => [c.id, c.name || c.email || 'Client']))

  return (
    <RenewalsManager
      renewals={(rows ?? []).map(r => ({
        id: r.id,
        client_id: r.client_id,
        clientName: clientMap.get(r.client_id) ?? 'Client',
        category: r.category,
        service_name: r.service_name,
        provider: r.provider ?? '',
        renewal_date: r.renewal_date,
        cost: Number(r.cost ?? 0),
        billing_cycle: r.billing_cycle,
        auto_remind: Boolean(r.auto_remind),
        status: r.status,
      }))}
      clients={(clients ?? []).map(c => ({ id: c.id, name: c.name || c.email || 'Client' }))}
      isAdmin={isAdminRole(user.role)}
    />
  )
}
