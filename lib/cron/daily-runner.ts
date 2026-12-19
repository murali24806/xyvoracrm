import { admin } from '../sb'
import { daysBetween, formatDate, formatINR } from '../format'
import { interpolateTemplate, sendEmail } from '../integrations/resend'
import { logActivity } from '../audit'

export async function runDailyAutomation() {
  const db = admin()
  const todayStr = new Date().toISOString().slice(0, 10)
  const { data: settings } = await db.from('agency_settings').select('*').eq('id', 1).single()
  const templates = (settings?.email_templates ?? {}) as Record<string, string>

  let markedOverdue = 0
  let overdueEmailsSent = 0
  let renewalEmailsSent = 0
  let digestEmailsSent = 0

  // 1. Overdue invoice check & reminders
  const { data: openInvoices } = await db
    .from('invoices')
    .select('id,invoice_number,client_id,total,amount_paid,due_date,status,last_reminder_at,payment_link,profiles(name,email)')
    .in('status', ['Sent', 'Partial', 'Overdue'])

  for (const inv of openInvoices ?? []) {
    if (inv.due_date && inv.due_date < todayStr) {
      if (inv.status !== 'Overdue') {
        await db.from('invoices').update({ status: 'Overdue' }).eq('id', inv.id)
        markedOverdue++
      }
      const lastMs = inv.last_reminder_at ? new Date(inv.last_reminder_at).getTime() : 0
      const hoursSince = (Date.now() - lastMs) / 3_600_000
      const client = inv.profiles as unknown as { name?: string; email?: string } | null
      if (hoursSince >= 72 && client?.email) {
        const balance = Math.max(0, Number(inv.total) - Number(inv.amount_paid || 0))
        const body = interpolateTemplate(
          templates.overdue ||
            'Hi {{name}}, reminder that invoice {{invoice_number}} ({{amount}}) is overdue since {{due_date}}.',
          {
            name: client.name || 'Client',
            invoice_number: inv.invoice_number,
            amount: formatINR(balance),
            due_date: formatDate(inv.due_date),
          }
        )
        const res = await sendEmail({
          to: client.email,
          subject: `Overdue Payment Reminder: ${inv.invoice_number}`,
          html: `<p>${body}</p>`,
        })
        if (res.sent) {
          overdueEmailsSent++
          await db
            .from('invoices')
            .update({ last_reminder_at: new Date().toISOString() })
            .eq('id', inv.id)
          await logActivity({
            entityType: 'invoice',
            entityId: inv.id,
            clientId: inv.client_id,
            activityType: 'email',
            title: `Auto-sent overdue reminder for ${inv.invoice_number}`,
          })
        }
      }
    }
  }

  // 2. Renewal reminders at 30, 7, and 1 day(s)
  const { data: renewals } = await db
    .from('renewals')
    .select('*,profiles(name,email)')
    .eq('auto_remind', true)
    .in('status', ['active', 'invoiced'])

  for (const ren of renewals ?? []) {
    const left = daysBetween(ren.renewal_date)
    if (left === null) continue
    const milestoneDay = left <= 1 ? 1 : left <= 7 ? 7 : left <= 30 ? 30 : null
    if (milestoneDay === null) continue
    if (ren.last_reminded_days !== null && ren.last_reminded_days <= milestoneDay) continue

    const client = ren.profiles as unknown as { name?: string; email?: string } | null
    if (client?.email) {
      const body = interpolateTemplate(
        templates.renewal ||
          'Hi {{name}}, your {{category}} ({{service_name}}) renews on {{renewal_date}} ({{cost}}).',
        {
          name: client.name || 'Client',
          category: ren.category,
          service_name: ren.service_name,
          renewal_date: formatDate(ren.renewal_date),
          cost: formatINR(ren.cost),
        }
      )
      const res = await sendEmail({
        to: client.email,
        subject: `Renewal Notice (${milestoneDay}d): ${ren.service_name}`,
        html: `<p>${body}</p>`,
      })
      if (res.sent) {
        renewalEmailsSent++
        await db.from('renewals').update({ last_reminded_days: milestoneDay }).eq('id', ren.id)
        await logActivity({
          entityType: 'renewal',
          entityId: ren.id,
          clientId: ren.client_id,
          activityType: 'email',
          title: `Sent ${milestoneDay}-day renewal reminder for ${ren.service_name}`,
        })
      }
    }
  }

  // 3. Daily follow-up digest email to team
  const [{ data: dueReminders }, { data: dueLeads }, { data: staff }] = await Promise.all([
    db.from('reminders').select('*').eq('completed', false).lte('due_date', todayStr),
    db
      .from('leads')
      .select('id,name,company,next_follow_up,stage')
      .not('stage', 'in', '("won","lost")')
      .lte('next_follow_up', todayStr),
    db
      .from('profiles')
      .select('email,name,role')
      .in('role', ['admin', 'manager', 'member'])
      .eq('active', true),
  ])

  const staffEmails = (staff ?? []).map(u => u.email).filter(Boolean) as string[]
  if (staffEmails.length > 0 && ((dueReminders?.length ?? 0) > 0 || (dueLeads?.length ?? 0) > 0)) {
    const remList = (dueReminders ?? [])
      .map(r => `<li><strong>${r.title}</strong> (due ${formatDate(r.due_date)})</li>`)
      .join('')
    const leadList = (dueLeads ?? [])
      .map(
        l =>
          `<li>Lead: <strong>${l.name}</strong>${l.company ? ` (${l.company})` : ''} — follow-up ${formatDate(l.next_follow_up)}</li>`
      )
      .join('')

    const res = await sendEmail({
      to: staffEmails,
      subject: `XyvorA Daily Follow-up Digest (${formatDate(todayStr)})`,
      html: `<div style="font-family:Segoe UI,Arial,sans-serif;max-width:560px;padding:20px;color:#0f172a">
        <h2 style="margin:0 0 12px;color:#1e3a5f">Daily Follow-up Digest</h2>
        ${remList ? `<h3>Tasks &amp; Reminders</h3><ul>${remList}</ul>` : ''}
        ${leadList ? `<h3>Lead Follow-ups Due</h3><ul>${leadList}</ul>` : ''}
      </div>`,
    })
    if (res.sent) {
      digestEmailsSent++
      const ids = (dueReminders ?? []).map(r => r.id)
      if (ids.length > 0) {
        await db.from('reminders').update({ digest_sent_at: new Date().toISOString() }).in('id', ids)
      }
    }
  }

  return { markedOverdue, overdueEmailsSent, renewalEmailsSent, digestEmailsSent }
}
