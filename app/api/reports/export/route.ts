import { NextResponse, type NextRequest } from 'next/server'
import { admin, isAdminRole, me } from '../../../../lib/sb'
import { toCsv, toExcelXml } from '../../../../lib/format'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const user = await me()
  if (!user || !isAdminRole(user.role)) {
    return NextResponse.json({ error: 'Admin access required' }, { status: 403 })
  }

  const url = new URL(req.url)
  const report = url.searchParams.get('type') || 'revenue'
  const format = url.searchParams.get('format') === 'excel' ? 'excel' : 'csv'
  const db = admin()

  let headers: string[] = []
  let rows: (string | number)[][] = []
  let sheetName = 'Report'

  if (report === 'leads') {
    sheetName = 'Lead Sources'
    const { data } = await db.from('leads').select('source,stage,expected_value')
    const map = new Map<string, { total: number; won: number; value: number }>()
    for (const l of data ?? []) {
      const src = l.source || 'other'
      const cur = map.get(src) ?? { total: 0, won: 0, value: 0 }
      cur.total += 1
      if (l.stage === 'won') cur.won += 1
      cur.value += Number(l.expected_value || 0)
      map.set(src, cur)
    }
    headers = ['Source', 'Total Leads', 'Won Leads', 'Conversion %', 'Pipeline Value (INR)']
    rows = Array.from(map.entries()).map(([src, s]) => [
      src,
      s.total,
      s.won,
      s.total ? Math.round((s.won / s.total) * 100) : 0,
      s.value,
    ])
  } else if (report === 'clv') {
    sheetName = 'Client Lifetime Value'
    const [{ data: clients }, { data: invoices }] = await Promise.all([
      db.from('profiles').select('id,name,email').eq('role', 'client'),
      db.from('invoices').select('client_id,total,amount_paid,status'),
    ])
    const agg = new Map<string, { invoiced: number; paid: number; count: number }>()
    for (const inv of invoices ?? []) {
      const cur = agg.get(inv.client_id) ?? { invoiced: 0, paid: 0, count: 0 }
      cur.invoiced += Number(inv.total || 0)
      cur.paid += Number(inv.amount_paid || 0)
      cur.count += 1
      agg.set(inv.client_id, cur)
    }
    headers = ['Client Name', 'Email', 'Invoices', 'Total Invoiced (INR)', 'Total Paid (INR)', 'Outstanding (INR)']
    rows = (clients ?? []).map(c => {
      const s = agg.get(c.id) ?? { invoiced: 0, paid: 0, count: 0 }
      return [
        c.name || 'Client',
        c.email || '',
        s.count,
        s.invoiced,
        s.paid,
        Math.max(0, s.invoiced - s.paid),
      ]
    })
  } else {
    sheetName = 'Revenue Invoices'
    const { data } = await db
      .from('invoices')
      .select('invoice_number,issue_date,due_date,status,subtotal,gst_amount,total,amount_paid,profiles!client_id(name,email)')
      .order('issue_date', { ascending: false })
    headers = ['Invoice #', 'Client', 'Issue Date', 'Due Date', 'Status', 'Subtotal', 'GST', 'Total (INR)', 'Paid (INR)']
    rows = (data ?? []).map(inv => {
      const c = inv.profiles as unknown as { name?: string; email?: string } | null
      return [
        inv.invoice_number,
        c?.name || c?.email || 'Client',
        inv.issue_date,
        inv.due_date,
        inv.status,
        Number(inv.subtotal || 0),
        Number(inv.gst_amount || 0),
        Number(inv.total || 0),
        Number(inv.amount_paid || 0),
      ]
    })
  }

  const content = format === 'excel' ? toExcelXml(sheetName, headers, rows) : toCsv(headers, rows)
  const ext = format === 'excel' ? 'xls' : 'csv'
  const mime =
    format === 'excel' ? 'application/vnd.ms-excel; charset=utf-8' : 'text/csv; charset=utf-8'

  return new NextResponse(content, {
    status: 200,
    headers: {
      'Content-Type': mime,
      'Content-Disposition': `attachment; filename="xyvora-${report}-${new Date().toISOString().slice(0, 10)}.${ext}"`,
    },
  })
}
