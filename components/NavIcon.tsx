'use client'

export type NavIconName =
  | 'dashboard'
  | 'tasks'
  | 'leads'
  | 'clients'
  | 'projects'
  | 'tickets'
  | 'invoices'
  | 'expenses'
  | 'contracts'
  | 'time'
  | 'calendar'
  | 'renewals'
  | 'team'
  | 'reports'
  | 'settings'
  | 'profile'
  | 'files'
  | 'timeline'
  | 'support'

const ICON_GRADIENTS: Record<NavIconName, string> = {
  dashboard: 'linear-gradient(135deg, #1e3a5f, #3b82f6)',
  tasks: 'linear-gradient(135deg, #0f766e, #14b8a6)',
  leads: 'linear-gradient(135deg, #c2410c, #f59e0b)',
  clients: 'linear-gradient(135deg, #1d4ed8, #38bdf8)',
  projects: 'linear-gradient(135deg, #305e8c, #6366f1)',
  tickets: 'linear-gradient(135deg, #be185d, #f43f5e)',
  invoices: 'linear-gradient(135deg, #047857, #10b981)',
  expenses: 'linear-gradient(135deg, #b91c1c, #f97316)',
  contracts: 'linear-gradient(135deg, #4338ca, #818cf8)',
  time: 'linear-gradient(135deg, #0369a1, #22d3ee)',
  calendar: 'linear-gradient(135deg, #dc2626, #fb7185)',
  renewals: 'linear-gradient(135deg, #0284c7, #38bdf8)',
  team: 'linear-gradient(135deg, #6d28d9, #a855f7)',
  reports: 'linear-gradient(135deg, #1e40af, #3b82f6)',
  settings: 'linear-gradient(135deg, #334155, #64748b)',
  profile: 'linear-gradient(135deg, #1e3a5f, #466e97)',
  files: 'linear-gradient(135deg, #0284c7, #60a5fa)',
  timeline: 'linear-gradient(135deg, #7c3aed, #a78bfa)',
  support: 'linear-gradient(135deg, #0f766e, #2dd4bf)',
}

function IconSvg({ name }: { name: NavIconName }) {
  switch (name) {
    case 'dashboard':
      return (
        <>
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
        </>
      )
    case 'tasks':
      return (
        <>
          <path d="M9 11l3 3L22 4" />
          <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
        </>
      )
    case 'leads':
      return (
        <>
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M19 8v6M22 11h-6" />
        </>
      )
    case 'clients':
      return (
        <>
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
        </>
      )
    case 'projects':
      return <path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    case 'tickets':
    case 'support':
      return (
        <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
      )
    case 'invoices':
      return (
        <>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <path d="M14 2v6h6M8 13h8M8 17h5" />
        </>
      )
    case 'expenses':
      return (
        <>
          <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
        </>
      )
    case 'contracts':
      return (
        <>
          <path d="M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
        </>
      )
    case 'time':
    case 'timeline':
      return (
        <>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </>
      )
    case 'calendar':
      return (
        <>
          <rect x="3" y="4" width="18" height="18" rx="2" />
          <path d="M16 2v4M8 2v4M3 10h18" />
        </>
      )
    case 'renewals':
      return (
        <>
          <path d="M21 12a9 9 0 1 1-2.64-6.36" />
          <path d="M21 3v6h-6" />
        </>
      )
    case 'team':
      return (
        <>
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        </>
      )
    case 'reports':
      return (
        <>
          <path d="M18 20V10M12 20V4M6 20v-6" />
        </>
      )
    case 'settings':
      return (
        <>
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </>
      )
    case 'files':
      return (
        <>
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="7 10 12 15 17 10" />
          <line x1="12" y1="15" x2="12" y2="3" />
        </>
      )
    case 'profile':
    default:
      return (
        <>
          <circle cx="12" cy="8" r="4" />
          <path d="M4 20c0-4 3.6-6 8-6s8 2 8 6" />
        </>
      )
  }
}

export default function NavIcon({
  name,
  active = false,
}: {
  name: NavIconName
  active?: boolean
}) {
  return (
    <span
      className={active ? 'ios-icon-badge active' : 'ios-icon-badge'}
      style={active ? undefined : { background: ICON_GRADIENTS[name] }}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <IconSvg name={name} />
      </svg>
    </span>
  )
}
