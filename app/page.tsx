import { redirect } from 'next/navigation'
import { isStaffRole, me } from '../lib/sb'
import LoginForm from '../components/LoginForm'
export const dynamic = 'force-dynamic'
export default async function Home() {
  const u = await me()
  if (u) redirect(isStaffRole(u.role) ? '/admin' : '/dashboard')
  return <LoginForm />
}
