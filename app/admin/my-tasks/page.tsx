import { redirect } from 'next/navigation'
import { admin, isManagerOrAdmin, isStaffRole, me } from '../../../lib/sb'
import MyTasksBoard from '../../../components/MyTasksBoard'

export const dynamic = 'force-dynamic'

export default async function MyTasksPage() {
  const user = await me()
  if (!user) redirect('/')
  if (!isStaffRole(user.role)) redirect('/dashboard')

  const db = admin()
  const canManageTasks = isManagerOrAdmin(user.role)
  const [{ data: allTasks }, { data: projects }, { data: staff }, { data: memberships }, { data: allTodos }] = await Promise.all([
    db.from('tasks').select('*').order('due_date', { ascending: true }),
    db.from('projects').select('id,title').order('title'),
    db.from('profiles').select('id,name,role').order('name'),
    user.role === 'member'
      ? db.from('project_members').select('project_id').eq('user_id', user.id)
      : Promise.resolve({ data: [] as { project_id: string }[] }),
    db.from('reminders').select('*').eq('entity_type', 'todo').order('completed').order('due_date', { ascending: true }),
  ])

  const assignedProjectIds = new Set((memberships ?? []).map(m => m.project_id))
  const availableProjects = canManageTasks
    ? projects ?? []
    : (projects ?? []).filter(p => assignedProjectIds.has(p.id))
  const staffOptions = (staff ?? [])
    .filter(s => s.role !== 'client')
    .map(s => ({ id: s.id, name: s.name || 'Member' }))
  const tasks = canManageTasks
    ? allTasks ?? []
    : (allTasks ?? []).filter(
        t => t.assignee_id === user.id || assignedProjectIds.has(t.project_id)
      )
  const todos = canManageTasks
    ? allTodos ?? []
    : (allTodos ?? []).filter(t => t.assigned_to === user.id)

  const projMap = new Map((projects ?? []).map(p => [p.id, p.title]))
  const staffMap = new Map((staff ?? []).map(s => [s.id, s.name || 'Member']))

  return (
    <MyTasksBoard
      currentUserId={user.id}
      canManageTasks={canManageTasks}
      projects={availableProjects}
      staff={staffOptions}
      initialTodos={todos.map(t => ({
        id: t.id,
        title: t.title,
        due_date: t.due_date ?? '',
        completed: Boolean(t.completed),
        assigneeName: t.assigned_to ? staffMap.get(t.assigned_to) ?? '' : '',
      }))}
      initialTasks={(tasks ?? []).map(t => ({
        id: t.id,
        project_id: t.project_id,
        projectTitle: projMap.get(t.project_id) ?? 'Project',
        title: t.title,
        priority: t.priority ?? 'medium',
        status: t.status ?? 'todo',
        due_date: t.due_date ?? '',
        assigneeName: t.assignee_id ? staffMap.get(t.assignee_id) ?? '' : '',
        estimated_hours: Number(t.estimated_hours ?? 0),
        checklist: Array.isArray(t.checklist) ? t.checklist : [],
      }))}
    />
  )
}
