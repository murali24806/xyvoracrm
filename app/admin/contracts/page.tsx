import { redirect } from 'next/navigation'
import { admin, isManagerOrAdmin, me } from '../../../lib/sb'
import ContractsManager from '../../../components/ContractsManager'

export const dynamic = 'force-dynamic'

export default async function ContractsPage() {
  const user = await me()
  if (!user) redirect('/')
  if (!isManagerOrAdmin(user.role)) redirect('/admin')

  const db = admin()
  const [{ data: rows }, { data: clients }, { data: projects }] = await Promise.all([
    db.from('contracts').select('*').order('created_at', { ascending: false }),
    db.from('profiles').select('id,name,email').eq('role', 'client').order('name'),
    db.from('projects').select('id,title').order('created_at', { ascending: false }),
  ])

  const cMap = new Map((clients ?? []).map(c => [c.id, c.name || c.email || 'Client']))

  return (
    <ContractsManager
      clients={(clients ?? []).map(c => ({ id: c.id, name: c.name || c.email || 'Client' }))}
      projects={(projects ?? []).map(p => ({ id: p.id, title: p.title }))}
      contracts={(rows ?? []).map(r => ({
        id: r.id,
        contract_number: r.contract_number,
        clientName: cMap.get(r.client_id) ?? 'Client',
        title: r.title,
        status: r.status,
        start_date: r.start_date ?? '',
        end_date: r.end_date ?? '',
        signed_name: r.signed_name ?? '',
        signed_at: r.signed_at ?? '',
      }))}
    />
  )
}
