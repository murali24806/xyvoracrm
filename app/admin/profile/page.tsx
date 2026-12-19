import { redirect } from 'next/navigation'
import { admin, isStaffRole, me } from '../../../lib/sb'
import TeamProfileEditor from '../../../components/TeamProfileEditor'

export const dynamic = 'force-dynamic'

export default async function TeamProfilePage() {
  const user = await me()
  if (!user) redirect('/')
  if (!isStaffRole(user.role)) redirect('/dashboard')

  const { data } = await admin().auth.admin.getUserById(user.id)
  const meta = (data?.user?.user_metadata ?? {}) as Record<string, unknown>
  const avatarPath = typeof meta.avatar_path === 'string' ? meta.avatar_path : ''

  return (
    <TeamProfileEditor
      profile={{
        name: user.name ?? '',
        email: user.email,
        role: user.role,
        phone: typeof meta.phone === 'string' ? meta.phone : '',
        skills: typeof meta.skills === 'string' ? meta.skills : '',
        availability: typeof meta.availability === 'string' ? meta.availability : 'Available',
        avatarUrl: avatarPath
          ? `/api/profile/avatar?uid=${encodeURIComponent(user.id)}&t=${String(meta.avatar_updated_at ?? '')}`
          : '',
      }}
    />
  )
}
