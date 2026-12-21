import { NextResponse, type NextRequest } from 'next/server'
import { admin, isAdminRole, isManagerOrAdmin, isStaffRole, me } from '../../../lib/sb'

export const dynamic = 'force-dynamic'

export type SearchHit = {
  kind:
    | 'page'
    | 'client'
    | 'lead'
    | 'project'
    | 'invoice'
    | 'task'
    | 'ticket'
    | 'contract'
    | 'renewal'
    | 'expense'
    | 'team'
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
  if (q.length < 1) return NextResponse.json({ results: [] })

  const safeQ = q.replace(/[%_,]/g, '')
  if (!safeQ) return NextResponse.json({ results: [] })

  const pattern = `%${safeQ}%`
  const ql = safeQ.toLowerCase()
  const db = admin()
  const results: SearchHit[] = []

  const runSafe = async (fn: () => Promise<void>) => {
    try {
      await fn()
    } catch {
      // Skip optional/unmigrated tables cleanly
    }
  }

  if (isManagerOrAdmin(user.role)) {
    await Promise.all([
      runSafe(async () => {
        const { data } = await db
          .from('profiles')
          .select('id,name,email')
          .eq('role', 'client')
          .or(`name.ilike.${pattern},email.ilike.${pattern}`)
          .limit(6)
        for (const c of data ?? []) {
          results.push({
            kind: 'client',
            id: c.id,
            title: c.name || 'Client',
            subtitle: c.email || 'Client profile',
            href: `/admin/clients/${c.id}`,
          })
        }
      }),
      runSafe(async () => {
        const { data } = await db
          .from('leads')
          .select('id,name,company,stage,service,notes')
          .or(`name.ilike.${pattern},company.ilike.${pattern},email.ilike.${pattern},service.ilike.${pattern},stage.ilike.${pattern}`)
          .limit(6)
        for (const l of data ?? []) {
          results.push({
            kind: 'lead',
            id: l.id,
            title: l.name,
            subtitle: `${l.company || 'Lead'} • ${l.stage || 'New'}`,
            href: `/admin/leads`,
          })
        }
      }),
      runSafe(async () => {
        const { data } = await db
          .from('projects')
          .select('id,title,status,service_type')
          .or(`title.ilike.${pattern},status.ilike.${pattern},service_type.ilike.${pattern},notes.ilike.${pattern}`)
          .limit(6)
        for (const p of data ?? []) {
          results.push({
            kind: 'project',
            id: p.id,
            title: p.title,
            subtitle: `${p.service_type || 'Project'} • ${p.status || 'Active'}`,
            href: `/admin/projects/${p.id}`,
          })
        }
      }),
      runSafe(async () => {
        const { data } = await db
          .from('contracts')
          .select('id,contract_number,title,status')
          .or(`contract_number.ilike.${pattern},title.ilike.${pattern},status.ilike.${pattern}`)
          .limit(5)
        for (const c of data ?? []) {
          results.push({
            kind: 'contract',
            id: c.id,
            title: c.title || c.contract_number || 'Contract',
            subtitle: `${c.contract_number || ''} • ${c.status || 'draft'}`.trim(),
            href: `/admin/contracts`,
          })
        }
      }),
      runSafe(async () => {
        const { data } = await db
          .from('renewals')
          .select('id,service_name,category,status')
          .or(`service_name.ilike.${pattern},category.ilike.${pattern},status.ilike.${pattern}`)
          .limit(5)
        for (const r of data ?? []) {
          results.push({
            kind: 'renewal',
            id: r.id,
            title: r.service_name || 'Renewal',
            subtitle: `${r.category || 'Service'} • ${r.status || 'active'}`,
            href: `/admin/renewals`,
          })
        }
      }),
    ])
  } else {
    // Member: only assigned projects
    await runSafe(async () => {
      const { data: memberships } = await db
        .from('project_members')
        .select('project_id,projects(id,title,status,service_type)')
        .eq('user_id', user.id)
      for (const m of memberships ?? []) {
        const p = m.projects as unknown as {
          id: string
          title: string
          status: string
          service_type?: string
        } | null
        if (
          p &&
          (p.title.toLowerCase().includes(ql) ||
            (p.status || '').toLowerCase().includes(ql) ||
            (p.service_type || '').toLowerCase().includes(ql))
        ) {
          results.push({
            kind: 'project',
            id: p.id,
            title: p.title,
            subtitle: `${p.service_type || 'Project'} • ${p.status || 'Active'}`,
            href: `/admin/projects/${p.id}`,
          })
        }
      }
    })
  }

  // Tasks & Tickets (all staff roles)
  await Promise.all([
    runSafe(async () => {
      let taskQuery = db
        .from('tasks')
        .select('id,title,status,priority,project_id')
        .or(`title.ilike.${pattern},status.ilike.${pattern},priority.ilike.${pattern}`)
      if (!isManagerOrAdmin(user.role)) {
        taskQuery = taskQuery.eq('assignee_id', user.id)
      }
      const { data } = await taskQuery.limit(5)
      for (const t of data ?? []) {
        results.push({
          kind: 'task',
          id: t.id,
          title: t.title || 'Task',
          subtitle: `${t.priority || 'normal'} • ${t.status || 'todo'}`,
          href: t.project_id ? `/admin/projects/${t.project_id}` : `/admin/my-tasks`,
        })
      }
    }),
    runSafe(async () => {
      const { data } = await db
        .from('tickets')
        .select('id,subject,status,priority')
        .or(`subject.ilike.${pattern},status.ilike.${pattern},priority.ilike.${pattern}`)
        .limit(5)
      for (const t of data ?? []) {
        results.push({
          kind: 'ticket',
          id: t.id,
          title: t.subject || 'Ticket',
          subtitle: `${t.priority || 'normal'} • ${t.status || 'open'}`,
          href: `/admin/tickets`,
        })
      }
    }),
  ])

  // Admin-only records: Invoices, Expenses, Team
  if (isAdminRole(user.role)) {
    await Promise.all([
      runSafe(async () => {
        const { data } = await db
          .from('invoices')
          .select('id,invoice_number,status,total')
          .or(`invoice_number.ilike.${pattern},status.ilike.${pattern}`)
          .limit(6)
        for (const i of data ?? []) {
          results.push({
            kind: 'invoice',
            id: i.id,
            title: i.invoice_number,
            subtitle: `${i.status} • ₹${Number(i.total || 0).toLocaleString('en-IN')}`,
            href: `/invoice/${i.id}`,
          })
        }
      }),
      runSafe(async () => {
        const { data } = await db
          .from('expenses')
          .select('id,title,category,amount')
          .or(`title.ilike.${pattern},category.ilike.${pattern}`)
          .limit(5)
        for (const e of data ?? []) {
          results.push({
            kind: 'expense',
            id: e.id,
            title: e.title || 'Expense',
            subtitle: `${e.category || 'General'} • ₹${Number(e.amount || 0).toLocaleString('en-IN')}`,
            href: `/admin/expenses`,
          })
        }
      }),
      runSafe(async () => {
        const { data } = await db
          .from('profiles')
          .select('id,name,email,role')
          .neq('role', 'client')
          .or(`name.ilike.${pattern},email.ilike.${pattern},role.ilike.${pattern}`)
          .limit(5)
        for (const u of data ?? []) {
          results.push({
            kind: 'team',
            id: u.id,
            title: u.name || u.email || 'Team member',
            subtitle: `${u.role || 'member'} • ${u.email || ''}`,
            href: `/admin/team`,
          })
        }
      }),
    ])
  }

  return NextResponse.json({ results })
}
