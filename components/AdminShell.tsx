'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { logout } from '../app/actions'
import { roleLabel, type AppRole } from '../lib/roles'
import type { SearchHit } from '../app/api/search/route'
import BrandLogo from './BrandLogo'

type NavItem = {
  href: string
  label: string
  roles: AppRole[]
}

const NAV_ITEMS: NavItem[] = [
  { href: '/admin', label: 'Dashboard', roles: ['admin', 'manager', 'member'] },
  { href: '/admin/leads', label: 'Leads', roles: ['admin', 'manager'] },
  { href: '/admin/clients', label: 'Clients', roles: ['admin', 'manager'] },
  { href: '/admin/projects', label: 'Projects', roles: ['admin', 'manager', 'member'] },
  { href: '/admin/invoices', label: 'Invoices & Quotes', roles: ['admin'] },
  { href: '/admin/renewals', label: 'Renewals', roles: ['admin', 'manager'] },
  { href: '/admin/team', label: 'Team', roles: ['admin'] },
  { href: '/admin/reports', label: 'Reports', roles: ['admin'] },
  { href: '/admin/settings', label: 'Settings', roles: ['admin'] },
]

export default function AdminShell({
  userEmail,
  userName,
  role,
  schemaReady,
  missingTables,
  children,
}: {
  userEmail: string
  userName?: string
  role: AppRole
  schemaReady: boolean
  missingTables: string[]
  children: React.ReactNode
}) {
  const pathname = usePathname()
  const [pendingHref, setPendingHref] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<SearchHit[]>([])
  const [searching, setSearching] = useState(false)

  useEffect(() => {
    setPendingHref(null)
  }, [pathname])

  useEffect(() => {
    const q = query.trim()
    if (q.length < 2) {
      setHits([])
      return
    }
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      setSearching(true)
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, {
          signal: controller.signal,
        })
        if (res.ok) {
          const data = (await res.json()) as { results?: SearchHit[] }
          setHits(data.results ?? [])
        }
      } catch {
      } finally {
        setSearching(false)
      }
    }, 200)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [query])

  const visibleNav = NAV_ITEMS.filter(item => item.roles.includes(role))

  return (
    <div className="wrap admin-wrap">
      <header className="top-header admin-header">
        <div className="row compact">
          <Link href="/admin" className="brand-link">
            <BrandLogo size="sm" />
          </Link>
          <span className="pill">{roleLabel(role)}</span>
        </div>

        <div className="global-search">
          <input
            type="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search clients, leads, projects, invoices..."
            aria-label="Global search"
          />
          {query.trim().length >= 2 && (
            <div className="search-dropdown">
              {searching ? (
                <div className="search-empty">Searching...</div>
              ) : hits.length === 0 ? (
                <div className="search-empty">No matches for &ldquo;{query}&rdquo;</div>
              ) : (
                hits.map(hit => (
                  <Link
                    key={`${hit.kind}-${hit.id}`}
                    href={hit.href}
                    className="search-hit"
                    onClick={() => setQuery('')}
                  >
                    <span className="tag">{hit.kind}</span>
                    <div>
                      <strong>{hit.title}</strong>
                      <small className="muted">{hit.subtitle}</small>
                    </div>
                  </Link>
                ))
              )}
            </div>
          )}
        </div>

        <div className="row compact">
          <span className="muted hide-sm">{userName || userEmail}</span>
          <form action={logout}>
            <button className="ghost sm">Sign out</button>
          </form>
        </div>
      </header>

      <nav className="admin-nav" aria-label="CRM Navigation">
        {visibleNav.map(item => {
          const isCurrent =
            item.href === '/admin'
              ? pathname === '/admin'
              : pathname === item.href || pathname.startsWith(`${item.href}/`)
          const active = pendingHref ? pendingHref === item.href : isCurrent
          return (
            <Link
              key={item.href}
              href={item.href}
              prefetch
              onClick={() => {
                if (!isCurrent) setPendingHref(item.href)
              }}
              className={active ? 'nav-pill active' : 'nav-pill'}
            >
              {item.label}
            </Link>
          )
        })}
      </nav>

      {!schemaReady && (
        <div className="alert warn-alert">
          <strong>Database migration required:</strong> Some CRM tables ({missingTables.join(', ')}) are not yet in Supabase. Run{' '}
          <code>supabase/schema.sql</code> in your Supabase SQL Editor to activate all features.
        </div>
      )}

      {children}
    </div>
  )
}
