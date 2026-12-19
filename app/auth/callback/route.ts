import { NextResponse, type NextRequest } from 'next/server'
import { admin, isStaffRole, server } from '../../../lib/sb'

export async function GET(req: NextRequest) {
  const url = new URL(req.url)
  const code = url.searchParams.get('code')
  const next = url.searchParams.get('next')

  if (code) {
    const sb = await server()
    const { data } = await sb.auth.exchangeCodeForSession(code)
    if (data?.user) {
      const { data: p } = await admin()
        .from('profiles')
        .select('role')
        .eq('id', data.user.id)
        .single()
      const dest = next || (isStaffRole(p?.role ?? 'client') ? '/admin' : '/dashboard')
      return NextResponse.redirect(new URL(dest, url.origin))
    }
  }

  return NextResponse.redirect(new URL('/', url.origin))
}
