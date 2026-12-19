import { cache } from 'react'
import { createServerClient } from '@supabase/ssr'
import { createClient } from '@supabase/supabase-js'
import { cookies } from 'next/headers'
import {
  isAdminRole,
  isManagerOrAdmin,
  isStaffRole,
  roleLabel,
  type AppRole,
} from './roles'

export { isAdminRole, isManagerOrAdmin, isStaffRole, roleLabel, type AppRole }

export type CurrentUser = {
  id: string
  email: string
  name?: string
  role: AppRole
  active: boolean
  company?: string
}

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

export const me = cache(async (): Promise<CurrentUser | null> => {
  const {
    data: { user },
  } = await (await server()).auth.getUser()
  if (!user) return null
  const bannedUntil = (user as { banned_until?: string | null }).banned_until
  if (bannedUntil && new Date(bannedUntil).getTime() > Date.now()) return null

  const { data: p } = await admin()
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single()

  if (p && p.active === false) return null

  const meta = (user.user_metadata ?? {}) as Record<string, unknown>
  const rawRole = (p?.role ?? 'client') as string
  const role: AppRole =
    rawRole === 'admin' || rawRole === 'manager' || rawRole === 'member' ? rawRole : 'client'

  return {
    id: user.id,
    email: user.email ?? '',
    name: p?.name as string | undefined,
    role,
    active: p?.active ?? true,
    company: typeof meta.company === 'string' ? meta.company : undefined,
  }
})

export async function requireUser(): Promise<CurrentUser> {
  const u = await me()
  if (!u) throw new Error('Authentication required')
  return u
}

export async function requireStaff(): Promise<CurrentUser> {
  const u = await requireUser()
  if (!isStaffRole(u.role)) throw new Error('Staff access required')
  return u
}

export async function requireManagerOrAdmin(): Promise<CurrentUser> {
  const u = await requireUser()
  if (!isManagerOrAdmin(u.role)) throw new Error('Manager or Admin access required')
  return u
}

export async function requireAdmin(): Promise<CurrentUser> {
  const u = await requireUser()
  if (!isAdminRole(u.role)) throw new Error('Admin access required')
  return u
}

let schemaCache: { ready: boolean; missing: string[]; checkedAt: number } | null = null

/** Checks whether the Phase 1-4 CRM tables have been created in Supabase (cached). */
export async function checkSchemaReady(): Promise<{ ready: boolean; missing: string[] }> {
  if (schemaCache?.ready) return { ready: true, missing: [] }
  if (schemaCache && Date.now() - schemaCache.checkedAt < 60_000) {
    return { ready: schemaCache.ready, missing: schemaCache.missing }
  }

  const db = admin()
  const probes = ['leads', 'client_details', 'milestones', 'invoices', 'renewals', 'agency_settings']
  const missing: string[] = []
  await Promise.all(
    probes.map(async table => {
      const { error } = await db.from(table).select('*', { head: true, count: 'exact' })
      if (error && (error.code === '42P01' || error.message.toLowerCase().includes('does not exist'))) {
        missing.push(table)
      }
    })
  )
  schemaCache = { ready: missing.length === 0, missing, checkedAt: Date.now() }
  return { ready: schemaCache.ready, missing: schemaCache.missing }
}
