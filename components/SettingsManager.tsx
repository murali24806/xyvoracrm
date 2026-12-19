'use client'
import { useActionState, useState } from 'react'
import { triggerDailyAutomationNow, updateAgencySettings } from '../lib/actions/team-settings'
import type { ActionState } from '../app/actions'
import { formatDateTime } from '../lib/format'

export type AgencySettingsData = {
  agency_name: string
  tagline: string
  logo_url: string
  email: string
  phone: string
  website: string
  gst_number: string
  address: string
  bank_name: string
  bank_account_name: string
  bank_account_number: string
  bank_ifsc: string
  upi_id: string
  invoice_prefix: string
  invoice_terms: string
  email_templates: {
    invoice: string
    overdue: string
    renewal: string
    invite: string
  }
}

export default function SettingsManager({
  settings,
  auditLogs,
  integrations,
}: {
  settings: AgencySettingsData
  auditLogs: { id: string; entity_type: string; activity_type: string; title: string; actor_name: string; actor_role: string; created_at: string }[]
  integrations: { resend: boolean; upiConfigured: boolean; cronSecret: boolean }
}) {
  const [state, act, pending] = useActionState<ActionState, FormData>(updateAgencySettings, null)
  const [cronResult, setCronResult] = useState<string | null>(null)
  const [runningCron, setRunningCron] = useState(false)

  async function handleRunAutomation() {
    setRunningCron(true)
    setCronResult(null)
    const res = await triggerDailyAutomationNow()
    setCronResult(res.ok ? res.summary || 'Completed' : res.error || 'Failed')
    setRunningCron(false)
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Settings &amp; Audit Log</h1>
          <p className="muted">Agency profile, GST &amp; bank/UPI details, email templates, and full audit log.</p>
        </div>
        <button
          type="button"
          className="ghost sm"
          disabled={runningCron}
          onClick={handleRunAutomation}
        >
          {runningCron ? 'Running reminders...' : 'Run daily reminders & overdue check'}
        </button>
      </div>

      {cronResult && <p className="ok-text">{cronResult}</p>}

      <div className="card">
        <h2>Integration readiness</h2>
        <div className="row compact wrap-row">
          <span className={integrations.resend ? 'pill ok' : 'pill warn'}>
            Resend Email: {integrations.resend ? 'Configured' : 'Set RESEND_API_KEY'}
          </span>
          <span className={integrations.upiConfigured ? 'pill ok' : 'pill warn'}>
            UPI Payments: {integrations.upiConfigured ? 'Configured' : 'Add UPI ID below'}
          </span>
          <span className="pill ok">Supabase Storage: Private bucket (client-files)</span>
          <span className={integrations.cronSecret ? 'pill ok' : 'pill'}>
            Vercel Cron: {integrations.cronSecret ? 'Protected by CRON_SECRET' : 'Optional CRON_SECRET'}
          </span>
        </div>
      </div>

      <form action={act} className="card">
        <h2>Agency Profile, GST &amp; Bank / UPI Details</h2>
        <div className="grid two tight">
          <label>
            Agency name
            <input name="agency_name" defaultValue={settings.agency_name} required />
          </label>
          <label>
            Tagline
            <input name="tagline" defaultValue={settings.tagline} />
          </label>
          <label>
            Logo URL
            <input name="logo_url" defaultValue={settings.logo_url} />
          </label>
          <label>
            Support / Billing Email
            <input name="email" type="email" defaultValue={settings.email} />
          </label>
          <label>
            Phone
            <input name="phone" defaultValue={settings.phone} />
          </label>
          <label>
            Website
            <input name="website" defaultValue={settings.website} />
          </label>
          <label>
            GST Number (GSTIN)
            <input name="gst_number" defaultValue={settings.gst_number} />
          </label>
          <label>
            Invoice Prefix
            <input name="invoice_prefix" defaultValue={settings.invoice_prefix} />
          </label>
          <label>
            UPI ID (for Pay Now &amp; PDF)
            <input name="upi_id" defaultValue={settings.upi_id} placeholder="xyvora@upi" />
          </label>
          <label>
            Bank Name
            <input name="bank_name" defaultValue={settings.bank_name} />
          </label>
          <label>
            Account Holder Name
            <input name="bank_account_name" defaultValue={settings.bank_account_name} />
          </label>
          <label>
            Account Number
            <input name="bank_account_number" defaultValue={settings.bank_account_number} />
          </label>
          <label>
            IFSC Code
            <input name="bank_ifsc" defaultValue={settings.bank_ifsc} />
          </label>
          <label>
            Address
            <input name="address" defaultValue={settings.address} />
          </label>
        </div>

        <label>
          Invoice Footer / Terms
          <textarea name="invoice_terms" rows={2} defaultValue={settings.invoice_terms} />
        </label>

        <div className="divider" />
        <h3>Email templates</h3>
        <div className="grid two tight">
          <label>
            Invoice template
            <textarea name="tpl_invoice" rows={2} defaultValue={settings.email_templates.invoice} />
          </label>
          <label>
            Overdue reminder template
            <textarea name="tpl_overdue" rows={2} defaultValue={settings.email_templates.overdue} />
          </label>
          <label>
            Renewal notice template
            <textarea name="tpl_renewal" rows={2} defaultValue={settings.email_templates.renewal} />
          </label>
          <label>
            Client invite template
            <textarea name="tpl_invite" rows={2} defaultValue={settings.email_templates.invite} />
          </label>
        </div>

        {state?.error && <p className="err">{state.error}</p>}
        {state?.ok && <p className="ok-text">{state.message}</p>}
        <button className="btn" disabled={pending}>
          {pending ? 'Saving settings...' : 'Save agency settings'}
        </button>
      </form>

      <div className="card table-card">
        <h2>Audit log (who changed what)</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>Actor</th>
                <th>Entity</th>
                <th>Type</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {auditLogs.map(log => (
                <tr key={log.id}>
                  <td>{formatDateTime(log.created_at)}</td>
                  <td>
                    <strong>{log.actor_name}</strong>
                    <div className="muted">{log.actor_role}</div>
                  </td>
                  <td>{log.entity_type}</td>
                  <td>
                    <span className="tag">{log.activity_type}</span>
                  </td>
                  <td>{log.title}</td>
                </tr>
              ))}
              {auditLogs.length === 0 && (
                <tr>
                  <td colSpan={5} className="muted">
                    No audit entries yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
