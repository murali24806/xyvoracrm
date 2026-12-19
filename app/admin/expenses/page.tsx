import { redirect } from 'next/navigation'
import { admin, isAdminRole, me } from '../../../lib/sb'
import ExpensesManager from '../../../components/ExpensesManager'

export const dynamic = 'force-dynamic'

export default async function ExpensesPage() {
  const user = await me()
  if (!user) redirect('/')
  if (!isAdminRole(user.role)) redirect('/admin')

  const db = admin()
  const [{ data: expenseRows }, { data: projects }, { data: payments }] = await Promise.all([
    db.from('expenses').select('*').order('expense_date', { ascending: false }),
    db.from('projects').select('id,title'),
    db.from('payments').select('amount'),
  ])

  const projMap = new Map((projects ?? []).map(p => [p.id, p.title]))
  const totalRevenue = (payments ?? []).reduce((s, p) => s + Number(p.amount || 0), 0)
  const totalExpenses = (expenseRows ?? []).reduce((s, e) => s + Number(e.amount || 0), 0)

  return (
    <ExpensesManager
      totalRevenue={totalRevenue}
      totalExpenses={totalExpenses}
      projects={(projects ?? []).map(p => ({ id: p.id, title: p.title }))}
      expenses={(expenseRows ?? []).map(e => ({
        id: e.id,
        category: e.category,
        vendor: e.vendor ?? '',
        amount: Number(e.amount ?? 0),
        gst_amount: Number(e.gst_amount ?? 0),
        expense_date: e.expense_date,
        projectTitle: e.project_id ? projMap.get(e.project_id) ?? '' : '',
        notes: e.notes ?? '',
      }))}
    />
  )
}
