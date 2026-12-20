import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

const PRIVATE_PREFIXES = ['/admin', '/dashboard', '/api', '/invoice', '/view']

export async function middleware(req: NextRequest) {
  let res = NextResponse.next({ request: req })
  const s = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => req.cookies.getAll(),
        setAll: l => {
          l.forEach(({ name, value }) => req.cookies.set(name, value))
          res = NextResponse.next({ request: req })
          l.forEach(({ name, value, options }) => res.cookies.set(name, value, options))
        },
      },
    }
  )

  // Refresh session cookie locally when possible; authoritative getUser() runs in server me()
  await s.auth.getSession()

  const path = req.nextUrl.pathname
  if (PRIVATE_PREFIXES.some(prefix => path === prefix || path.startsWith(`${prefix}/`))) {
    res.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, private')
    res.headers.set('Pragma', 'no-cache')
    res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive')
  }

  return res
}

export const config = {
  matcher: ['/((?!_next|.well-known|logo.svg|logo.png|icons|favicon.ico|manifest.json|sw.js|offline.html|api/cron|auth/callback).*)'],
}
