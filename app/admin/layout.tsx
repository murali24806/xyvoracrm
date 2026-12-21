import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { isStaffRole, me } from '../../lib/sb'
import AdminShell from '../../components/AdminShell'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Admin & Team Panel',
  robots: { index: false, follow: false },
}

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await me()
  if (!user) redirect('/')
  if (!isStaffRole(user.role)) redirect('/dashboard')

  return (
    <AdminShell
      userEmail={user.email}
      userName={user.name}
      role={user.role}
      schemaReady
      missingTables={[]}
    >
      {children}
    </AdminShell>
  )
}
