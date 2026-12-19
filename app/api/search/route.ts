import { NextResponse, type NextRequest } from 'next/server'
import { admin, isAdminRole, isManagerOrAdmin, isStaffRole, me } from '../../../lib/sb'

export const dynamic = 'force-dynamic'

export type SearchHit = {
  kind: 'client' | 'lead' | 'project' | 'invoice'
  id: string
  title: string
  subtitle: string
  href: string
}

export async function GET(req: NextRequest) {
  const user = await me()
  if (!user || !isStaffRole(user.role)) {
    return NextResponse.json({ results: [] })
  }

  const q = (new URL(req.url).searchParams.get('q') ?? '').trim()
  if (q.length < 2) return NextResponse.json({ results: [] })

  const pattern = `%${q}%`
  const db = admin()
  const results: SearchHit[] = []

  if (isManagerOrAdmin(user.role)) {
    const [{ data: clients }, { data: leads }, { data: projects }] = await Promise.all([
      db
        .from('profiles')
        .select('id,name,email')
        .eq('role', 'client')
        .or(`name.ilike.${pattern},email.ilike.${pattern}`)
        .limit(5),
      db
        .from('leads')
        .select('id,name,company,stage')
        .or(`name.ilike.${pattern},company.ilike.${pattern},email.ilike.${pattern}`)
        .limit(5),
      db.from('projects').select('id,title,status').ilike('title', pattern).limit(5),
    ])

    for (const c of clients ?? []) {
      results.push({
        kind: 'client',
        id: c.id,
        title: c.name || 'Client',
        subtitle: c.email || '',
        href: `/admin/clients/${c.id}`,
      })
    }
    for (const l of leads ?? []) {
      results.push({
        kind: 'lead',
        id: l.id,
        title: l.name,
        subtitle: `${l.company || 'Lead'} • ${l.stage}`,
        href: `/admin/leads`,
      })
    }
    for (const p of projects ?? []) {
      results.push({
        kind: 'project',
        id: p.id,
        title: p.title,
        subtitle: p.status || 'Active',
        href: `/admin/projects/${p.id}`,
      })
    }
  } else {
    // Member: only assigned projects
    const { data: memberships } = await db
      .from('project_members')
      .select('project_id,projects(id,title,status)')
      .eq('user_id', user.id)
    for (const m of memberships ?? []) {
      const p = m.projects as unknown as { id: string; title: string; status: string } | null
      if (p && p.title.toLowerCase().includes(q.toLowerCase())) {
        results.push({
          kind: 'project',
          id: p.id,
          title: p.title,
          subtitle: p.status || 'Active',
          href: `/admin/projects/${p.id}`,
        })
      }
    }
  }

  // Only Admin sees invoices
  if (isAdminRole(user.role)) {
    const { data: invoices } = await db
      .from('invoices')
      .select('id,invoice_number,status,total')
      .ilike('invoice_number', pattern)
      .limit(5)
    for (const i of invoices ?? []) {
      results.push({
        kind: 'invoice',
        id: i.id,
        title: i.invoice_number,
        subtitle: `${i.status} • ₹${Number(i.total || 0).toLocaleString('en-IN')}`,
        href: `/admin/invoices`,
      })
    }
  }

  return NextResponse.json({ results })
}
