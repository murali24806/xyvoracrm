import { redirect } from 'next/navigation'
import { admin, me, server } from '../../lib/sb'
import { getTimerStatus, parseSecret } from '../../lib/secrets'
import ClientPortal, { type ClientProject } from '../../components/ClientPortal'

export const dynamic = 'force-dynamic'

export default async function Dashboard() {
  const u = await me()
  if (!u) redirect('/')
  if (u.role === 'admin') redirect('/admin')

  const { data: projectRows } = await (await server())
    .from('projects')
    .select('id,title,status,progress,notes,created_at')
    .order('created_at', { ascending: false })

  const ids = (projectRows ?? []).map(p => p.id)
  const { data: secRows } = ids.length
    ? await admin().from('project_secrets').select('project_id,prototype_url').in('project_id', ids)
    : { data: [] as { project_id: string; prototype_url: string | null }[] }

  const secretMap = new Map(
    (secRows ?? []).map(x => [x.project_id, parseSecret(x.prototype_url)])
  )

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

  return <ClientPortal name={u.name} email={u.email} company={u.company} projects={projects} />
}
