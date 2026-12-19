'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { logout } from '../app/actions'
import { roleLabel, type AppRole } from '../lib/roles'
import type { SearchHit } from '../app/api/search/route'
import BrandLogo from './BrandLogo'
import NotificationBell from './NotificationBell'

type NavItem = {
  href: string
  label: string
  keywords: string
  roles: AppRole[]
}

const NAV_ITEMS: NavItem[] = [
  { href: '/admin', label: 'Dashboard', keywords: 'home overview kpi revenue pending payments charts summary', roles: ['admin', 'manager', 'member'] },
  { href: '/admin/my-tasks', label: 'My Tasks', keywords: 'todo kanban board checklist assigned work subtasks', roles: ['admin', 'manager', 'member'] },
  { href: '/admin/leads', label: 'Leads', keywords: 'pipeline crm prospects inquiries deals kanban follow up', roles: ['admin', 'manager'] },
  { href: '/admin/clients', label: 'Clients', keywords: 'customers accounts companies gst contact profile invite', roles: ['admin', 'manager'] },
  { href: '/admin/projects', label: 'Projects', keywords: 'website branding reels seo milestones deliverables prototype value split', roles: ['admin', 'manager', 'member'] },
  { href: '/admin/tickets', label: 'Tickets', keywords: 'support helpdesk issues bugs requests messages', roles: ['admin', 'manager', 'member'] },
  { href: '/admin/invoices', label: 'Invoices & AI Quote', keywords: 'bills billing payment gst quotation letter quote upi pdf email', roles: ['admin'] },
  { href: '/admin/expenses', label: 'Expenses & Profit', keywords: 'costs spending net profit finance margin', roles: ['admin'] },
  { href: '/admin/contracts', label: 'Contracts', keywords: 'agreement proposal e-sign signature legal terms', roles: ['admin', 'manager'] },
  { href: '/admin/time', label: 'Time Logs', keywords: 'hours timer tracking timesheet billable', roles: ['admin', 'manager', 'member'] },
  { href: '/admin/calendar', label: 'Calendar', keywords: 'schedule dates deadlines events month agenda reminders', roles: ['admin', 'manager', 'member'] },
  { href: '/admin/renewals', label: 'Renewals', keywords: 'domain hosting ssl maintenance retainer expiry', roles: ['admin', 'manager'] },
  { href: '/admin/team', label: 'Team', keywords: 'staff members roles developer designer invite permissions', roles: ['admin'] },
  { href: '/admin/reports', label: 'Reports', keywords: 'analytics export csv excel revenue stats lifetime value', roles: ['admin'] },
  { href: '/admin/settings', label: 'Settings', keywords: 'agency profile logo bank upi gst audit log config', roles: ['admin'] },
  { href: '/admin/profile', label: 'My Profile', keywords: 'account photo avatar password personal details', roles: ['admin', 'manager', 'member'] },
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
  const [menuOpen, setMenuOpen] = useState(false)
  const [pendingHref, setPendingHref] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<SearchHit[]>([])
  const [searching, setSearching] = useState(false)
  const [searchFocused, setSearchFocused] = useState(false)

  useEffect(() => {
    setPendingHref(null)
    setMenuOpen(false)
    setSearchFocused(false)
  }, [pathname])

  useEffect(() => {
    const q = query.trim()
    if (q.length < 1) {
      setHits([])
      setSearching(false)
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
    }, 120)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [query])

  const visibleNav = NAV_ITEMS.filter(item => item.roles.includes(role))
  const trimmedQ = query.trim().toLowerCase()
  const pageHits: SearchHit[] = trimmedQ.length >= 1
    ? visibleNav
        .filter(
          item =>
            item.label.toLowerCase().includes(trimmedQ) ||
            item.keywords.toLowerCase().includes(trimmedQ)
        )
        .map(item => ({
          kind: 'page',
          id: item.href,
          title: item.label,
          subtitle: `Open ${item.label} page`,
          href: item.href,
        }))
    : []
  const combinedHits = [...pageHits, ...hits]
  const displayName = userName || userEmail || 'Team'
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0]?.toUpperCase() || '')
    .join('') || 'U'

  return (
    <div className="portal-drawer-shell">
      {menuOpen && (
        <div
          className="drawer-backdrop"
          onClick={() => setMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={menuOpen ? 'portal-left-sidebar drawer open' : 'portal-left-sidebar drawer'}
        aria-label="CRM Navigation"
      >
        <div className="sidebar-top-profile">
          <Link
            href="/admin/profile"
            className="sidebar-user-card top"
            style={{ textDecoration: 'none' }}
            onClick={() => setMenuOpen(false)}
          >
            <span className="avatar-sm avatar-fallback">{initials}</span>
            <span className="sidebar-user-meta">
              <strong>{displayName}</strong>
              <small className="muted">{roleLabel(role)}</small>
            </span>
          </Link>
          <button
            type="button"
            className="x"
            onClick={() => setMenuOpen(false)}
            aria-label="Close menu"
          >
            ✕
          </button>
        </div>

        <span className="portal-sidebar-title">Menu</span>
        <nav className="portal-side-nav">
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
                  setMenuOpen(false)
                }}
                className={active ? 'nav-pill side-pill active' : 'nav-pill side-pill'}
              >
                {item.label}
              </Link>
            )
          })}
        </nav>

        <div className="sidebar-bottom-brand">
          <Link href="/admin" className="brand-link" onClick={() => setMenuOpen(false)}>
            <BrandLogo size="sm" />
          </Link>
          {role !== 'member' && <span className="pill">{roleLabel(role)}</span>}
        </div>
      </aside>

      <div className="portal-body full admin-portal-body">
        <header className="top-header admin-header">
          <div className="row compact header-left">
            <button
              type="button"
              className="ghost sm menu-trigger"
              onClick={() => setMenuOpen(v => !v)}
              aria-label="Toggle menu"
            >
              <span aria-hidden="true">☰</span>
              <span className="menu-label"> Menu</span>
            </button>
            <button
              type="button"
              className="logo-trigger"
              onClick={() => setMenuOpen(v => !v)}
              aria-label="Open menu"
            >
              <BrandLogo size="sm" />
            </button>
            <span className="pill hide-sm">{roleLabel(role)}</span>
          </div>

          <div className="global-search">
            <input
              type="search"
              value={query}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
              onKeyDown={e => {
                if (e.key === 'Escape') {
                  setQuery('')
                  setSearchFocused(false)
                }
              }}
              onChange={e => {
                setQuery(e.target.value)
                setSearchFocused(true)
              }}
              placeholder="Search pages & content..."
              aria-label="Global search"
            />
            {searchFocused && trimmedQ.length >= 1 && (
              <div className="search-dropdown">
                {combinedHits.length === 0 ? (
                  <div className="search-empty">
                    {searching ? 'Searching...' : `No matches for "${query}"`}
                  </div>
                ) : (
                  <>
                    {combinedHits.map(hit => (
                      <Link
                        key={`${hit.kind}-${hit.id}`}
                        href={hit.href}
                        className="search-hit"
                        onMouseDown={e => e.preventDefault()}
                        onClick={() => {
                          setQuery('')
                          setSearchFocused(false)
                        }}
                      >
                        <span className="tag">{hit.kind}</span>
                        <div>
                          <strong>{hit.title}</strong>
                          <small className="muted">{hit.subtitle}</small>
                        </div>
                      </Link>
                    ))}
                    {searching && (
                      <div className="search-empty">Checking page content...</div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          <div className="row compact header-actions">
            <NotificationBell />
            <button
              type="button"
              className="header-avatar-btn"
              onClick={() => setMenuOpen(v => !v)}
              aria-label="Open profile menu"
            >
              <span className="avatar-sm avatar-fallback">{initials}</span>
            </button>
            <form action={logout}>
              <button className="ghost sm header-signout">Sign out</button>
            </form>
          </div>
        </header>

        {!schemaReady && (
          <div className="alert warn-alert">
            <strong>Database migration required:</strong> Some CRM tables ({missingTables.join(', ')}) are not yet in Supabase. Run{' '}
            <code>supabase/schema.sql</code> in your Supabase SQL Editor to activate all features.
          </div>
        )}

        {children}
      </div>
    </div>
  )
}
