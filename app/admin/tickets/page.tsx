import { redirect } from 'next/navigation'
import { admin, isStaffRole, me } from '../../../lib/sb'
import TicketsManager from '../../../components/TicketsManager'

export const dynamic = 'force-dynamic'

export default async function TicketsPage() {
  const user = await me()
  if (!user) redirect('/')
  if (!isStaffRole(user.role)) redirect('/dashboard')

  const db = admin()
  const [{ data: ticketRows }, { data: replyRows }, { data: profiles }] = await Promise.all([
    db.from('tickets').select('*').order('updated_at', { ascending: false }),
    db.from('ticket_replies').select('*').order('created_at', { ascending: true }),
    db.from('profiles').select('id,name,email,role'),
  ])

  const nameMap = new Map((profiles ?? []).map(p => [p.id, p.name || p.email || 'User']))
  const staff = (profiles ?? [])
    .filter(p => p.role === 'admin' || p.role === 'manager' || p.role === 'member')
    .map(p => ({ id: p.id, name: p.name || p.email || 'Member' }))

  return (
    <TicketsManager
      staff={staff}
      tickets={(ticketRows ?? []).map(t => ({
        id: t.id,
        ticket_number: t.ticket_number,
        clientName: nameMap.get(t.client_id) ?? 'Client',
        subject: t.subject,
        message: t.message,
        status: t.status,
        priority: t.priority,
        assignee_id: t.assignee_id ?? null,
        created_at: t.created_at ?? '',
        replies: (replyRows ?? [])
          .filter(r => r.ticket_id === t.id)
          .map(r => ({
            id: r.id,
            author_name: r.author_name ?? 'User',
            author_role: r.author_role ?? 'member',
            body: r.body,
            created_at: r.created_at ?? '',
          })),
      }))}
    />
  )
}
