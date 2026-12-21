'use client'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { logout } from '../app/actions'
import { roleLabel, type AppRole } from '../lib/roles'
import { clearDashCache } from '../lib/dash-cache'
import type { SearchHit } from '../app/api/search/route'
import BrandLogo from './BrandLogo'
import NavIcon, { type NavIconName } from './NavIcon'
import NotificationBell from './NotificationBell'

type NavItem = {
  href: string
  label: string
  icon: NavIconName
  keywords: string
  roles: AppRole[]
}

const NAV_ITEMS: NavItem[] = [
  { href: '/admin', label: 'Dashboard', icon: 'dashboard', keywords: 'home overview kpi revenue pending payments charts summary', roles: ['admin', 'manager', 'member'] },
  { href: '/admin/my-tasks', label: 'Tasks & To-Do', icon: 'tasks', keywords: 'my tasks todo kanban board checklist assigned work subtasks', roles: ['admin', 'manager', 'member'] },
  { href: '/admin/leads', label: 'Leads', icon: 'leads', keywords: 'pipeline crm prospects inquiries deals kanban follow up', roles: ['admin', 'manager'] },
  { href: '/admin/clients', label: 'Clients', icon: 'clients', keywords: 'customers accounts companies gst contact profile invite', roles: ['admin', 'manager'] },
  { href: '/admin/projects', label: 'Projects', icon: 'projects', keywords: 'website branding reels seo milestones deliverables prototype value split', roles: ['admin', 'manager', 'member'] },
  { href: '/admin/tickets', label: 'Support Requests', icon: 'tickets', keywords: 'tickets support helpdesk issues bugs requests messages', roles: ['admin', 'manager', 'member'] },
  { href: '/admin/invoices', label: 'Invoices & Quotes', icon: 'invoices', keywords: 'ai quote bills billing payment gst quotation letter quote upi pdf email', roles: ['admin'] },
  { href: '/admin/expenses', label: 'Expenses', icon: 'expenses', keywords: 'costs spending net profit finance margin', roles: ['admin'] },
  { href: '/admin/contracts', label: 'Agreements', icon: 'contracts', keywords: 'contracts agreement proposal e-sign signature legal terms', roles: ['admin', 'manager'] },
  { href: '/admin/time', label: 'Work Hours', icon: 'time', keywords: 'time logs hours timer tracking timesheet billable', roles: ['admin', 'manager', 'member'] },
  { href: '/admin/calendar', label: 'Calendar', icon: 'calendar', keywords: 'schedule dates deadlines events month agenda reminders', roles: ['admin', 'manager', 'member'] },
  { href: '/admin/renewals', label: 'Renewals', icon: 'renewals', keywords: 'domain hosting ssl maintenance retainer expiry', roles: ['admin', 'manager'] },
  { href: '/admin/team', label: 'Team', icon: 'team', keywords: 'staff members roles developer designer invite permissions', roles: ['admin'] },
  { href: '/admin/reports', label: 'Reports', icon: 'reports', keywords: 'analytics export csv excel revenue stats lifetime value', roles: ['admin'] },
  { href: '/admin/settings', label: 'Settings', icon: 'settings', keywords: 'agency profile logo bank upi gst audit log config', roles: ['admin'] },
  { href: '/admin/profile', label: 'My Profile', icon: 'profile', keywords: 'account photo avatar password personal details', roles: ['admin', 'manager', 'member'] },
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
  const router = useRouter()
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
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
    }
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

        <div className="global-search drawer-search">
          <svg
            className="drawer-search-icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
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
            <div className="search-dropdown drawer-search-dropdown">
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
                        setMenuOpen(false)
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

        <span className="portal-sidebar-title">Menu</span>
        <nav className="portal-side-nav ios-nav-group">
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
                className={active ? 'nav-pill side-pill ios-nav-item active' : 'nav-pill side-pill ios-nav-item'}
              >
                <NavIcon name={item.icon} active={active} />
                <span className="ios-nav-label">{item.label}</span>
                {!active && <span className="ios-chevron" aria-hidden="true">›</span>}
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
            {pathname !== '/admin' && (
              <button
                type="button"
                className="ghost sm back-btn"
                onClick={() => {
                  if (typeof window !== 'undefined' && window.history.length > 1) {
                    router.back()
                  } else {
                    router.push('/admin')
                  }
                }}
                aria-label="Go back"
                title="Back"
              >
                ←
              </button>
            )}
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
            <form action={logout} onSubmit={() => clearDashCache()}>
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

      {/* App-like Mobile Bottom Navigation Bar */}
      <nav className="mobile-bottom-nav" aria-label="Quick navigation">
        <Link
          href="/admin"
          className={pathname === '/admin' ? 'mbn-item active' : 'mbn-item'}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 9.5 12 3l9 6.5V20a1 1 0 0 1-1 1h-5.5v-6.5h-5V21H4a1 1 0 0 1-1-1z" />
          </svg>
          <span>Home</span>
        </Link>
        <Link
          href="/admin/my-tasks"
          className={pathname.startsWith('/admin/my-tasks') ? 'mbn-item active' : 'mbn-item'}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 11l3 3L22 4" />
            <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
          </svg>
          <span>Tasks</span>
        </Link>
        <Link
          href="/admin/projects"
          className={pathname.startsWith('/admin/projects') ? 'mbn-item active' : 'mbn-item'}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
          </svg>
          <span>Projects</span>
        </Link>
        {role === 'admin' ? (
          <Link
            href="/admin/invoices"
            className={pathname.startsWith('/admin/invoices') ? 'mbn-item active' : 'mbn-item'}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <path d="M14 2v6h6M8 13h8M8 17h5" />
            </svg>
            <span>Bills</span>
          </Link>
        ) : role === 'manager' ? (
          <Link
            href="/admin/leads"
            className={pathname.startsWith('/admin/leads') ? 'mbn-item active' : 'mbn-item'}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
            <span>Leads</span>
          </Link>
        ) : (
          <Link
            href="/admin/calendar"
            className={pathname.startsWith('/admin/calendar') ? 'mbn-item active' : 'mbn-item'}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="3" y="4" width="18" height="18" rx="2" />
              <path d="M16 2v4M8 2v4M3 10h18" />
            </svg>
            <span>Calendar</span>
          </Link>
        )}
        <button
          type="button"
          className={menuOpen ? 'mbn-item active' : 'mbn-item'}
          onClick={() => setMenuOpen(v => !v)}
          aria-label="Open menu"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M4 6h16M4 12h16M4 18h16" />
          </svg>
          <span>Menu</span>
        </button>
      </nav>
    </div>
  )
}
