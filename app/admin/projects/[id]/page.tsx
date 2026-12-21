import { notFound, redirect } from 'next/navigation'
import { admin, isAdminRole, isManagerOrAdmin, isStaffRole, me } from '../../../../lib/sb'
import { getTimerStatus, parseSecret } from '../../../../lib/secrets'
import ProjectWorkspace from '../../../../components/ProjectWorkspace'

export const dynamic = 'force-dynamic'

export default async function ProjectDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await me()
  if (!user) redirect('/')
  if (!isStaffRole(user.role)) redirect('/dashboard')

  const { id } = await params
  const db = admin()
  const { data: project } = await db.from('projects').select('*').eq('id', id).single()
  if (!project) notFound()

  const { data: memberRows } = await db
    .from('project_members')
    .select('user_id')
    .eq('project_id', id)
  const assignedIds = (memberRows ?? []).map(m => m.user_id)

  if (user.role === 'member' && !assignedIds.includes(user.id)) {
    redirect('/admin/projects')
  }

  const [
    { data: clientProfile },
    { data: clientDetails },
    { data: secretRow },
    { data: milestones },
    { data: tasks },
    { data: files },
    { data: comments },
    { data: staffRows },
    { data: projectInvoices },
    { data: settings },
  ] = await Promise.all([
    db.from('profiles').select('*').eq('id', project.client_id).single(),
    db.from('client_details').select('phone').eq('client_id', project.client_id).single(),
    db.from('project_secrets').select('prototype_url').eq('project_id', id).single(),
    db.from('milestones').select('*').eq('project_id', id).order('position'),
    db.from('tasks').select('*').eq('project_id', id).order('created_at', { ascending: false }),
    db.from('files').select('*').eq('project_id', id).order('created_at', { ascending: false }),
    db.from('comments').select('*').eq('project_id', id).order('created_at', { ascending: false }),
    db.from('profiles').select('*').in('role', ['admin', 'manager', 'member']),
    isAdminRole(user.role)
      ? db.from('invoices').select('*').eq('project_id', id).order('created_at', { ascending: false })
      : Promise.resolve({ data: [] }),
    db.from('agency_settings').select('upi_id').eq('id', 1).single(),
  ])

  const staffMap = new Map((staffRows ?? []).map(s => [s.id, s.name || 'Member']))
  const sec = parseSecret(secretRow?.prototype_url)
  const timer = getTimerStatus(sec)

  return (
    <ProjectWorkspace
      project={{
        id: project.id,
        client_id: project.client_id,
        title: project.title,
        status: project.status ?? 'Active',
        service_type: project.service_type ?? 'website',
        start_date: project.start_date ?? '',
        deadline: project.deadline ?? '',
        budget: Number(project.budget ?? 0),
        progress: Number(project.progress ?? 0),
        notes: project.notes ?? '',
      }}
      clientName={clientProfile?.name || clientProfile?.email || 'Client'}
      prototypeUrl={sec.url}
      timerEnabled={timer.enabled}
      timerMinutes={timer.minutes}
      timerExpired={timer.expired}
      milestones={(milestones ?? []).map(m => ({
        id: m.id,
        title: m.title,
        description: m.description ?? '',
        due_date: m.due_date ?? '',
        amount: Number(m.amount ?? 0),
        status: m.status,
        client_feedback: m.client_feedback ?? '',
      }))}
      tasks={(isManagerOrAdmin(user.role)
        ? tasks ?? []
        : (tasks ?? []).filter(t => t.assignee_id === user.id)
      ).map(t => ({
        id: t.id,
        title: t.title,
        priority: t.priority,
        status: t.status,
        due_date: t.due_date ?? '',
        assigneeName: t.assignee_id ? staffMap.get(t.assignee_id) ?? '' : '',
      }))}
      files={(files ?? []).map(f => ({
        id: f.id,
        file_name: f.file_name,
        category: f.category ?? 'deliverable',
        size_bytes: Number(f.size_bytes ?? 0),
        created_at: f.created_at ?? '',
      }))}
      comments={(comments ?? []).map(c => ({
        id: c.id,
        author_name: c.author_name ?? 'User',
        author_role: c.author_role ?? 'member',
        body: c.body,
        is_internal: Boolean(c.is_internal),
        created_at: c.created_at ?? '',
      }))}
      staff={(staffRows ?? [])
        .filter(s => s.active !== false)
        .map(s => ({
          id: s.id,
          name: s.name || 'Member',
          role: s.role,
        }))}
      assignedMemberIds={assignedIds}
      canManageProject={isManagerOrAdmin(user.role)}
      isAdmin={isAdminRole(user.role)}
      clientEmail={(clientProfile?.email as string | null) ?? ''}
      clientPhone={(clientDetails?.phone as string | null) ?? (clientProfile?.phone as string | null) ?? ''}
      agencyUpiId={(settings?.upi_id as string | null) ?? ''}
      projectInvoices={(projectInvoices ?? []).map(i => ({
        id: i.id,
        invoice_number: i.invoice_number,
        status: i.status,
        due_date: i.due_date,
        total: Number(i.total ?? 0),
        amount_paid: Number(i.amount_paid ?? 0),
        upi_link: i.upi_link ?? '',
      }))}
    />
  )
}
