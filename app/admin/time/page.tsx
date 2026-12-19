import { redirect } from 'next/navigation'
import { admin, isAdminRole, isManagerOrAdmin, isStaffRole, me } from '../../../lib/sb'
import TimeTracker from '../../../components/TimeTracker'

export const dynamic = 'force-dynamic'

export default async function TimePage() {
  const user = await me()
  if (!user) redirect('/')
  if (!isStaffRole(user.role)) redirect('/dashboard')

  const db = admin()
  const [{ data: logs }, { data: projects }, { data: profiles }, { data: memberships }] = await Promise.all([
    isManagerOrAdmin(user.role)
      ? db.from('time_logs').select('*').order('log_date', { ascending: false })
      : db.from('time_logs').select('*').eq('user_id', user.id).order('log_date', { ascending: false }),
    db.from('projects').select('id,title'),
    db.from('profiles').select('id,name,email'),
    user.role === 'member'
      ? db.from('project_members').select('project_id').eq('user_id', user.id)
      : Promise.resolve({ data: [] as { project_id: string }[] }),
  ])

  const assignedIds = new Set((memberships ?? []).map(m => m.project_id))
  const visibleProjects = isManagerOrAdmin(user.role)
    ? projects ?? []
    : (projects ?? []).filter(p => assignedIds.has(p.id))

  const projMap = new Map((projects ?? []).map(p => [p.id, p.title]))
  const userMap = new Map((profiles ?? []).map(p => [p.id, p.name || p.email || 'Member']))

  return (
    <TimeTracker
      isAdmin={isAdminRole(user.role)}
      projects={visibleProjects.map(p => ({ id: p.id, title: p.title }))}
      logs={(logs ?? []).map(l => ({
        id: l.id,
        project_id: l.project_id,
        projectTitle: projMap.get(l.project_id) ?? 'Project',
        userName: userMap.get(l.user_id) ?? 'Member',
        log_date: l.log_date,
        hours: Number(l.hours || 0),
        billable: Boolean(l.billable),
        hourly_rate: Number(l.hourly_rate || 0),
        notes: l.notes ?? '',
        invoiced: Boolean(l.invoiced),
      }))}
    />
  )
}
