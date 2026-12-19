import { redirect } from 'next/navigation'
import { admin, isAdminRole, isManagerOrAdmin, isStaffRole, me } from '../../../lib/sb'
import CalendarBoard, { type CalEvent } from '../../../components/CalendarBoard'

export const dynamic = 'force-dynamic'

export default async function CalendarPage() {
  const user = await me()
  if (!user) redirect('/')
  if (!isStaffRole(user.role)) redirect('/dashboard')

  const db = admin()
  const isMgr = isManagerOrAdmin(user.role)
  const isAdm = isAdminRole(user.role)

  const [
    { data: projects },
    { data: milestones },
    { data: tasks },
    { data: reminders },
    { data: renewals },
    { data: invoices },
    { data: leads },
  ] = await Promise.all([
    db.from('projects').select('id,title,deadline,status').not('deadline', 'is', null),
    db.from('milestones').select('id,project_id,title,due_date,status').not('due_date', 'is', null),
    isMgr
      ? db.from('tasks').select('id,project_id,title,due_date,status').not('due_date', 'is', null)
      : db.from('tasks').select('id,project_id,title,due_date,status').eq('assignee_id', user.id).not('due_date', 'is', null),
    db.from('reminders').select('id,title,due_date,completed').eq('completed', false),
    isMgr
      ? db.from('renewals').select('id,service_name,category,renewal_date').eq('status', 'active')
      : Promise.resolve({ data: [] }),
    isAdm
      ? db.from('invoices').select('id,invoice_number,due_date,status').neq('status', 'Paid')
      : Promise.resolve({ data: [] }),
    isMgr
      ? db.from('leads').select('id,name,company,next_follow_up,stage').not('next_follow_up', 'is', null)
      : Promise.resolve({ data: [] }),
  ])

  const events: CalEvent[] = []
  for (const p of projects ?? []) {
    if (p.deadline && p.status !== 'Completed') {
      events.push({ date: p.deadline, kind: 'Project', title: p.title, href: `/admin/projects/${p.id}` })
    }
  }
  for (const m of milestones ?? []) {
    if (m.due_date && m.status !== 'completed' && m.status !== 'approved') {
      events.push({ date: m.due_date, kind: 'Milestone', title: m.title, href: `/admin/projects/${m.project_id}` })
    }
  }
  for (const t of tasks ?? []) {
    if (t.due_date && t.status !== 'done') {
      events.push({ date: t.due_date, kind: 'Task', title: t.title, href: `/admin/my-tasks` })
    }
  }
  for (const inv of invoices ?? []) {
    if (inv.due_date) {
      events.push({
        date: inv.due_date,
        kind: 'Invoice',
        title: `Due: ${inv.invoice_number}`,
        href: `/invoice/${inv.id}`,
      })
    }
  }
  for (const l of leads ?? []) {
    if (l.next_follow_up && l.stage !== 'won' && l.stage !== 'lost') {
      events.push({
        date: l.next_follow_up,
        kind: 'Lead',
        title: `${l.name}${l.company ? ` (${l.company})` : ''}`,
        href: `/admin/leads`,
      })
    }
  }
  for (const r of reminders ?? []) {
    if (r.due_date) {
      events.push({ date: r.due_date, kind: 'Follow-up', title: r.title, href: `/admin` })
    }
  }
  for (const ren of renewals ?? []) {
    if (ren.renewal_date) {
      events.push({
        date: ren.renewal_date,
        kind: 'Renewal',
        title: `${ren.category}: ${ren.service_name}`,
        href: `/admin/renewals`,
      })
    }
  }

  events.sort((a, b) => a.date.localeCompare(b.date))
  return <CalendarBoard events={events} canManage={isMgr} />
}
