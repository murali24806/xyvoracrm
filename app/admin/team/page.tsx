import { redirect } from 'next/navigation'
import { admin, isAdminRole, me } from '../../../lib/sb'
import TeamManager from '../../../components/TeamManager'

export const dynamic = 'force-dynamic'

export default async function TeamPage() {
  const user = await me()
  if (!user) redirect('/')
  if (!isAdminRole(user.role)) redirect('/admin')

  const { data: rows } = await admin()
    .from('profiles')
    .select('*')
    .in('role', ['admin', 'manager', 'member'])
    .order('name')

  return (
    <TeamManager
      currentUserId={user.id}
      members={(rows ?? []).map(r => ({
        id: r.id,
        name: r.name || 'Team Member',
        email: r.email || '',
        phone: r.phone || '',
        role: r.role,
        active: r.active ?? true,
      }))}
    />
  )
}
