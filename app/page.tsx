import { redirect } from 'next/navigation'
import { me } from '../lib/sb'
import LoginForm from '../components/LoginForm'
export const dynamic = 'force-dynamic'
export default async function Home() {
  const u = await me()
  if (u) redirect(u.role === 'admin' ? '/admin' : '/dashboard')
  return <LoginForm />
}
