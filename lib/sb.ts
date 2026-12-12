import { createServerClient } from '@supabase/ssr'
import { createClient } from '@supabase/supabase-js'
import { cookies } from 'next/headers'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!

export async function server() {
  const c = await cookies()
  return createServerClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => c.getAll(),
      setAll: l => {
        try {
          l.forEach(({ name, value, options }) => c.set(name, value, options))
        } catch {}
      },
    },
  })
}

export const admin = () =>
  createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  })

export async function me() {
  const {
    data: { user },
  } = await (await server()).auth.getUser()
  if (!user) return null
  const bannedUntil = (user as { banned_until?: string | null }).banned_until
  if (bannedUntil && new Date(bannedUntil).getTime() > Date.now()) return null
  const { data: p } = await admin()
    .from('profiles')
    .select('role,name')
    .eq('id', user.id)
    .single()
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>
  return {
    id: user.id,
    email: user.email ?? '',
    name: p?.name as string | undefined,
    role: (p?.role ?? 'client') as string,
    company: typeof meta.company === 'string' ? meta.company : undefined,
  }
}
