import { redirect } from 'next/navigation'
import { admin, isAdminRole, isManagerOrAdmin, isStaffRole, me } from '../../../lib/sb'
import { getTimerStatus, parseSecret } from '../../../lib/secrets'
import ProjectsManager, { type ProjectSummary } from '../../../components/ProjectsManager'

export const dynamic = 'force-dynamic'

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ new?: string }>
}) {
  const user = await me()
  if (!user) redirect('/')
  if (!isStaffRole(user.role)) redirect('/dashboard')

  const sp = await searchParams
  const canCreate = isManagerOrAdmin(user.role)
  const db = admin()

  const [{ data: projRows }, { data: secRows }, { data: clientProfiles }, { data: detailRows }, { data: staffRows }, { data: memberships }, { data: invRows }] =
    await Promise.all([
      db.from('projects').select('*').order('created_at', { ascending: false }),
      db.from('project_secrets').select('project_id,prototype_url'),
      db.from('profiles').select('id,name,email').eq('role', 'client').order('name'),
      db.from('client_details').select('client_id,company'),
      db.from('profiles').select('*').in('role', ['admin', 'manager', 'member']),
      user.role === 'member'
        ? db.from('project_members').select('project_id').eq('user_id', user.id)
        : Promise.resolve({ data: [] as { project_id: string }[] }),
      isAdminRole(user.role)
        ? db.from('invoices').select('project_id,total,amount_paid')
        : Promise.resolve({ data: [] }),
    ])

  const paidByProject = new Map<string, number>()
  const invoicedByProject = new Map<string, number>()
  for (const inv of invRows ?? []) {
    if (!inv.project_id) continue
    paidByProject.set(inv.project_id, (paidByProject.get(inv.project_id) ?? 0) + Number(inv.amount_paid || 0))
    invoicedByProject.set(inv.project_id, (invoicedByProject.get(inv.project_id) ?? 0) + Number(inv.total || 0))
  }

  const assignedSet = new Set((memberships ?? []).map(m => m.project_id))
  const visibleRows =
    user.role === 'member'
      ? (projRows ?? []).filter(p => assignedSet.has(p.id))
      : projRows ?? []

  const clientMap = new Map((clientProfiles ?? []).map(c => [c.id, c.name || c.email || 'Client']))
  const compMap = new Map((detailRows ?? []).map(d => [d.client_id, d.company || '']))
  const secMap = new Map(
    (secRows ?? []).map(s => [s.project_id, parseSecret(s.prototype_url)])
  )

  const projects: ProjectSummary[] = visibleRows.map(p => {
    const sec = secMap.get(p.id) ?? parseSecret(null)
    const timer = getTimerStatus(sec)
    return {
      id: p.id,
      client_id: p.client_id,
      clientName: clientMap.get(p.client_id) ?? 'Client',
      title: p.title,
      status: p.status ?? 'Active',
      service_type: p.service_type ?? 'website',
      start_date: p.start_date ?? null,
      deadline: p.deadline ?? null,
      budget: Number(p.budget ?? 0),
      amountPaid: paidByProject.get(p.id) ?? 0,
      amountInvoiced: invoicedByProject.get(p.id) ?? 0,
      progress: Number(p.progress ?? 0),
      notes: p.notes ?? '',
      hasPrototype: Boolean(sec.url),
      timerEnabled: timer.enabled,
      timerMinutes: timer.minutes,
      timerExpired: timer.expired,
    }
  })

  return (
    <ProjectsManager
      projects={projects}
      clients={(clientProfiles ?? []).map(c => ({
        id: c.id,
        name: c.name || c.email || 'Client',
        company: compMap.get(c.id) ?? '',
      }))}
      staff={(staffRows ?? [])
        .filter(s => s.active !== false)
        .map(s => ({
          id: s.id,
          name: s.name || 'Member',
          role: s.role,
        }))}
      canCreate={canCreate}
      showBudget={isAdminRole(user.role)}
      openNewByDefault={sp.new === '1'}
    />
  )
}
