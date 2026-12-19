import { redirect } from 'next/navigation'
import { checkSchemaReady, isStaffRole, me } from '../../lib/sb'
import AdminShell from '../../components/AdminShell'

export const dynamic = 'force-dynamic'

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await me()
  if (!user) redirect('/')
  if (!isStaffRole(user.role)) redirect('/dashboard')

  const schema = await checkSchemaReady()

  return (
    <AdminShell
      userEmail={user.email}
      userName={user.name}
      role={user.role}
      schemaReady={schema.ready}
      missingTables={schema.missing}
    >
      {children}
    </AdminShell>
  )
}
