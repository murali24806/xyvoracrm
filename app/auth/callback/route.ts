import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { type EmailOtpType } from '@supabase/supabase-js'
import { admin, isStaffRole } from '../../../lib/sb'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const url = new URL(req.url)
  const code = url.searchParams.get('code')
  const tokenHash = url.searchParams.get('token_hash')
  const rawType = (url.searchParams.get('type') || 'magiclink') as EmailOtpType
  const next = url.searchParams.get('next')

  // Capture cookies emitted by Supabase Auth so we attach them directly to the redirect response
  const pendingCookies: {
    name: string
    value: string
    options?: Parameters<NextResponse['cookies']['set']>[2]
  }[] = []

  const sb = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => req.cookies.getAll(),
        setAll: list => {
          list.forEach(({ name, value, options }) => {
            pendingCookies.push({ name, value, options })
          })
        },
      },
    }
  )

  const redirectWithCookies = (destPath: string) => {
    const res = NextResponse.redirect(new URL(destPath, url.origin))
    pendingCookies.forEach(({ name, value, options }) => {
      res.cookies.set(name, value, options)
    })
    return res
  }

  let userId: string | null = null
  let lastError: string | null = null

  if (tokenHash) {
    let { data, error } = await sb.auth.verifyOtp({
      token_hash: tokenHash,
      type: rawType,
    })

    // Some Supabase versions expect 'email' for magiclink/invite hashed tokens
    if (error && rawType !== 'email') {
      const retry = await sb.auth.verifyOtp({
        token_hash: tokenHash,
        type: 'email',
      })
      data = retry.data
      error = retry.error
    }

    if (error) {
      lastError = error.message
    } else {
      userId = data?.user?.id ?? null
    }
  } else if (code) {
    const { data, error } = await sb.auth.exchangeCodeForSession(code)
    if (error) {
      lastError = error.message
    } else {
      userId = data?.user?.id ?? null
    }
  }

  if (userId) {
    const { data: p } = await admin()
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single()

    const dest =
      next && next.startsWith('/')
        ? next
        : isStaffRole(p?.role ?? 'client')
          ? '/admin'
          : '/dashboard'

    return redirectWithCookies(dest)
  }

  const msg =
    lastError || 'Sign-in link is invalid or has expired. Please request a new link.'
  return NextResponse.redirect(new URL(`/?error=${encodeURIComponent(msg)}`, url.origin))
}
