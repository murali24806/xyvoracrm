import { redirect } from 'next/navigation'
import { admin, isAdminRole, me } from '../../../lib/sb'
import { isResendConfigured } from '../../../lib/integrations/resend'
import SettingsManager from '../../../components/SettingsManager'

export const dynamic = 'force-dynamic'

export default async function SettingsPage() {
  const user = await me()
  if (!user) redirect('/')
  if (!isAdminRole(user.role)) redirect('/admin')

  const db = admin()
  const [{ data: row }, { data: logs }] = await Promise.all([
    db.from('agency_settings').select('*').eq('id', 1).single(),
    db.from('activities').select('*').order('created_at', { ascending: false }).limit(60),
  ])

  const tpl = (row?.email_templates ?? {}) as Record<string, string>

  return (
    <SettingsManager
      settings={{
        agency_name: row?.agency_name ?? 'XyvorA',
        tagline: row?.tagline === 'Digital & Brand Studio' ? '' : (row?.tagline ?? ''),
        logo_url: row?.logo_url ?? '/logo.png',
        email: row?.email ?? '',
        phone: row?.phone ?? '',
        website: row?.website ?? '',
        gst_number: row?.gst_number ?? '',
        address: row?.address ?? '',
        bank_name: row?.bank_name ?? '',
        bank_account_name: row?.bank_account_name ?? '',
        bank_account_number: row?.bank_account_number ?? '',
        bank_ifsc: row?.bank_ifsc ?? '',
        upi_id: row?.upi_id ?? '',
        invoice_prefix: row?.invoice_prefix ?? 'XYV',
        invoice_terms:
          row?.invoice_terms ??
          'Payment due within 14 days. Thank you for partnering with XyvorA.',
        email_templates: {
          invoice:
            tpl.invoice ??
            'Hi {{name}}, please find invoice {{invoice_number}} for {{amount}} due on {{due_date}}.',
          overdue:
            tpl.overdue ??
            'Hi {{name}}, reminder that invoice {{invoice_number}} ({{amount}}) is overdue since {{due_date}}.',
          renewal:
            tpl.renewal ??
            'Hi {{name}}, your {{category}} ({{service_name}}) renews on {{renewal_date}} ({{cost}}).',
          invite:
            tpl.invite ??
            'Welcome to XyvorA Client Portal! Use your secure link to sign in and track progress.',
        },
      }}
      auditLogs={(logs ?? []).map(l => ({
        id: l.id,
        entity_type: l.entity_type,
        activity_type: l.activity_type,
        title: l.title,
        actor_name: l.actor_name ?? 'System',
        actor_role: l.actor_role ?? 'system',
        created_at: l.created_at ?? '',
      }))}
      integrations={{
        resend: isResendConfigured(),
        upiConfigured: Boolean(row?.upi_id?.trim()),
        cronSecret: Boolean(process.env.CRON_SECRET?.trim()),
      }}
    />
  )
}
