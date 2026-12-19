'use server'
import { revalidatePath } from 'next/cache'
import { admin, requireAdmin, requireManagerOrAdmin } from '../sb'
import { logActivity } from '../audit'
import {
  computeTotals,
  generateNextInvoiceNumber,
  generateNextProposalNumber,
  type LineItemInput,
} from '../invoices'
import { buildUpiPaymentLink, formatDate, formatINR } from '../format'
import { interpolateTemplate, sendEmail } from '../integrations/resend'
import type { ActionState } from '../../app/actions'

const s = (f: FormData, k: string) => String(f.get(k) ?? '').trim()

function parseItemsJson(raw: string): LineItemInput[] {
  try {
    const arr = JSON.parse(raw)
    if (!Array.isArray(arr)) return []
    return arr.map(x => ({
      description: String(x?.description ?? ''),
      quantity: Number(x?.quantity ?? 1),
      unitPrice: Number(x?.unitPrice ?? 0),
    }))
  } catch {
    return []
  }
}

export async function createProposal(_: ActionState, f: FormData): Promise<ActionState> {
  const actor = await requireAdmin()
  const title = s(f, 'title')
  const clientId = s(f, 'client_id') || null
  const leadId = s(f, 'lead_id') || null
  const validUntil = s(f, 'valid_until') || null
  const discountPercent = Math.max(0, Math.min(100, Number(s(f, 'discount_percent')) || 0))
  const gstPercent = Math.max(0, Number(s(f, 'gst_percent') || 18))
  const notes = s(f, 'notes')
  const items = parseItemsJson(s(f, 'items_json'))

  if (!title || items.length === 0) {
    return { ok: false, error: 'Proposal title and at least one line item are required.' }
  }

  const calc = computeTotals({ items, discountPercent, gstPercent })
  const proposalNumber = await generateNextProposalNumber()

  const { error } = await admin().from('proposals').insert({
    proposal_number: proposalNumber,
    client_id: clientId,
    lead_id: leadId,
    title,
    items: calc.items,
    subtotal: calc.subtotal,
    discount_percent: discountPercent,
    discount_amount: calc.discountAmount,
    gst_percent: calc.gstPercent,
    total: calc.total,
    valid_until: validUntil,
    status: 'sent',
    notes: notes || null,
    created_by: actor.id,
  })
  if (error) return { ok: false, error: error.message }

  await logActivity({
    entityType: 'invoice',
    clientId,
    leadId,
    activityType: 'invoice',
    title: `Created proposal ${proposalNumber}: ${title}`,
    actor,
  })

  revalidatePath('/admin/invoices')
  return { ok: true, message: `Proposal ${proposalNumber} created (${formatINR(calc.total)}).` }
}

export async function convertProposalToInvoice(proposalId: string): Promise<{ ok: boolean; error?: string }> {
  const actor = await requireAdmin()
  const db = admin()
  const { data: prop } = await db.from('proposals').select('*').eq('id', proposalId).single()
  if (!prop) return { ok: false, error: 'Proposal not found.' }
  if (!prop.client_id) return { ok: false, error: 'Link a client to this proposal before invoicing.' }

  const rawItems = Array.isArray(prop.items) ? (prop.items as LineItemInput[]) : []
  const calc = computeTotals({
    items: rawItems,
    discountAmount: Number(prop.discount_amount || 0),
    gstPercent: Number(prop.gst_percent || 18),
  })
  const invoiceNumber = await generateNextInvoiceNumber()

  const { data: settings } = await db
    .from('agency_settings')
    .select('upi_id,agency_name')
    .eq('id', 1)
    .single()

  const upiLink = buildUpiPaymentLink({
    upiId: settings?.upi_id,
    payeeName: settings?.agency_name,
    amount: calc.total,
    invoiceNumber,
  })

  const { data: inv, error } = await db
    .from('invoices')
    .insert({
      invoice_number: invoiceNumber,
      client_id: prop.client_id,
      proposal_id: prop.id,
      status: 'Draft',
      subtotal: calc.subtotal,
      discount_amount: calc.discountAmount,
      gst_percent: calc.gstPercent,
      gst_amount: calc.gstAmount,
      total: calc.total,
      upi_link: upiLink,
      notes: prop.notes || null,
      created_by: actor.id,
    })
    .select('id')
    .single()
  if (error || !inv) return { ok: false, error: error?.message ?? 'Could not convert proposal.' }

  if (calc.items.length > 0) {
    await db.from('invoice_items').insert(
      calc.items.map((item, idx) => ({
        invoice_id: inv.id,
        description: item.description,
        quantity: item.quantity,
        unit_price: item.unitPrice,
        amount: item.amount,
        position: idx + 1,
      }))
    )
  }

  await db.from('proposals').update({ status: 'accepted' }).eq('id', proposalId)
  await logActivity({
    entityType: 'invoice',
    entityId: inv.id,
    clientId: prop.client_id,
    activityType: 'invoice',
    title: `Converted ${prop.proposal_number} to invoice ${invoiceNumber}`,
    actor,
  })

  revalidatePath('/admin/invoices')
  revalidatePath('/admin')
  return { ok: true }
}

export async function createInvoice(_: ActionState, f: FormData): Promise<ActionState> {
  const actor = await requireAdmin()
  const clientId = s(f, 'client_id')
  const projectId = s(f, 'project_id') || null
  const milestoneId = s(f, 'milestone_id') || null
  const issueDate = s(f, 'issue_date') || new Date().toISOString().slice(0, 10)
  const dueDate = s(f, 'due_date') || new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10)
  const discountAmount = Math.max(0, Number(s(f, 'discount_amount')) || 0)
  const gstPercent = Math.max(0, Number(s(f, 'gst_percent') || 18))
  const status = s(f, 'status') || 'Sent'
  const notes = s(f, 'notes')
  const sendNow = f.get('send_email') === 'on'
  const items = parseItemsJson(s(f, 'items_json'))

  if (!clientId || items.length === 0) {
    return { ok: false, error: 'Please select a client and add at least one line item.' }
  }

  const db = admin()
  const [{ data: client }, { data: settings }] = await Promise.all([
    db.from('profiles').select('name,email').eq('id', clientId).single(),
    db.from('agency_settings').select('*').eq('id', 1).single(),
  ])
  if (!client) return { ok: false, error: 'Client not found.' }

  const calc = computeTotals({ items, discountAmount, gstPercent })
  const invoiceNumber = await generateNextInvoiceNumber()

  const upiLink = buildUpiPaymentLink({
    upiId: settings?.upi_id,
    payeeName: settings?.agency_name,
    amount: calc.total,
    invoiceNumber,
  })

  const { data: inv, error } = await db
    .from('invoices')
    .insert({
      invoice_number: invoiceNumber,
      client_id: clientId,
      project_id: projectId,
      milestone_id: milestoneId,
      status,
      issue_date: issueDate,
      due_date: dueDate,
      subtotal: calc.subtotal,
      discount_amount: calc.discountAmount,
      gst_percent: calc.gstPercent,
      gst_amount: calc.gstAmount,
      total: calc.total,
      upi_link: upiLink,
      notes: notes || null,
      created_by: actor.id,
    })
    .select('id')
    .single()
  if (error || !inv) return { ok: false, error: error?.message ?? 'Could not create invoice.' }

  await db.from('invoice_items').insert(
    calc.items.map((item, idx) => ({
      invoice_id: inv.id,
      description: item.description,
      quantity: item.quantity,
      unit_price: item.unitPrice,
      amount: item.amount,
      position: idx + 1,
    }))
  )

  const paymentLink: string | null = upiLink

  let emailed = false
  if (sendNow && client.email) {
    const templates = (settings?.email_templates ?? {}) as Record<string, string>
    const tpl =
      templates.invoice ||
      'Hi {{name}}, please find invoice {{invoice_number}} for {{amount}} due on {{due_date}}.'
    const bodyText = interpolateTemplate(tpl, {
      name: client.name || 'Client',
      invoice_number: invoiceNumber,
      amount: formatINR(calc.total),
      due_date: formatDate(dueDate),
    })
    const res = await sendEmail({
      to: client.email,
      subject: `Invoice ${invoiceNumber} from ${settings?.agency_name || 'XyvorA'}`,
      html: `<div style="font-family:Segoe UI,Arial,sans-serif;max-width:540px;padding:24px;color:#0f172a">
        <h2 style="margin:0 0 12px;color:#1e3a5f">Invoice ${invoiceNumber}</h2>
        <p style="line-height:1.6">${bodyText}</p>
        ${paymentLink ? `<p><a href="${paymentLink}" style="display:inline-block;background:#0f766e;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600">Pay Now (${formatINR(calc.total)})</a></p>` : ''}
        ${settings?.upi_id ? `<p style="font-size:13px;color:#475569">UPI ID: <strong>${settings.upi_id}</strong></p>` : ''}
      </div>`,
    })
    emailed = res.sent
  }

  await logActivity({
    entityType: 'invoice',
    entityId: inv.id,
    clientId,
    projectId,
    activityType: 'invoice',
    title: `Created invoice ${invoiceNumber} (${formatINR(calc.total)})`,
    actor,
  })

  revalidatePath('/admin')
  revalidatePath('/admin/invoices')
  revalidatePath(`/admin/clients/${clientId}`)
  revalidatePath('/dashboard')
  return {
    ok: true,
    emailed,
    message: `Invoice ${invoiceNumber} created for ${formatINR(calc.total)}${emailed ? ' and emailed.' : '.'}`,
  }
}

export async function recordPayment(_: ActionState, f: FormData): Promise<ActionState> {
  const actor = await requireAdmin()
  const invoiceId = s(f, 'invoice_id')
  const amount = Math.max(0, Number(s(f, 'amount')) || 0)
  const paymentDate = s(f, 'payment_date') || new Date().toISOString().slice(0, 10)
  const method = s(f, 'method') || 'UPI'
  const reference = s(f, 'reference')
  const notes = s(f, 'notes')

  if (!invoiceId || amount <= 0) {
    return { ok: false, error: 'Invoice and valid payment amount are required.' }
  }

  const db = admin()
  const { data: inv } = await db
    .from('invoices')
    .select('id,invoice_number,client_id,project_id,total,amount_paid')
    .eq('id', invoiceId)
    .single()
  if (!inv) return { ok: false, error: 'Invoice not found.' }

  const { error } = await db.from('payments').insert({
    invoice_id: invoiceId,
    client_id: inv.client_id,
    amount,
    payment_date: paymentDate,
    method,
    reference: reference || null,
    notes: notes || null,
    recorded_by: actor.id,
  })
  if (error) return { ok: false, error: error.message }

  const newPaid = Math.round((Number(inv.amount_paid || 0) + amount) * 100) / 100
  const nextStatus = newPaid >= Number(inv.total) ? 'Paid' : 'Partial'

  await db
    .from('invoices')
    .update({
      amount_paid: newPaid,
      status: nextStatus,
      updated_at: new Date().toISOString(),
    })
    .eq('id', invoiceId)

  await logActivity({
    entityType: 'invoice',
    entityId: invoiceId,
    clientId: inv.client_id,
    projectId: inv.project_id,
    activityType: 'payment',
    title: `Recorded ${method} payment of ${formatINR(amount)} on ${inv.invoice_number}`,
    body: reference ? `Ref: ${reference}` : undefined,
    actor,
  })

  revalidatePath('/admin')
  revalidatePath('/admin/invoices')
  revalidatePath(`/admin/clients/${inv.client_id}`)
  revalidatePath('/dashboard')
  return {
    ok: true,
    message: `Recorded ${formatINR(amount)} (${nextStatus}).`,
  }
}

export async function sendOverdueReminder(invoiceId: string): Promise<{ ok: boolean; error?: string; sent?: boolean }> {
  const actor = await requireAdmin()
  const db = admin()
  const [{ data: inv }, { data: settings }] = await Promise.all([
    db.from('invoices').select('*,profiles(name,email)').eq('id', invoiceId).single(),
    db.from('agency_settings').select('agency_name,upi_id,email_templates').eq('id', 1).single(),
  ])
  if (!inv) return { ok: false, error: 'Invoice not found.' }
  const client = inv.profiles as unknown as { name?: string; email?: string } | null
  if (!client?.email) return { ok: false, error: 'Client email not available.' }

  const balance = Math.max(0, Number(inv.total) - Number(inv.amount_paid || 0))
  const templates = (settings?.email_templates ?? {}) as Record<string, string>
  const tpl =
    templates.overdue ||
    'Hi {{name}}, reminder that invoice {{invoice_number}} ({{amount}}) is overdue since {{due_date}}.'
  const bodyText = interpolateTemplate(tpl, {
    name: client.name || 'Client',
    invoice_number: inv.invoice_number,
    amount: formatINR(balance),
    due_date: formatDate(inv.due_date),
  })

  const res = await sendEmail({
    to: client.email,
    subject: `Payment Reminder: Invoice ${inv.invoice_number} (${formatINR(balance)})`,
    html: `<div style="font-family:Segoe UI,Arial,sans-serif;max-width:540px;padding:24px;color:#0f172a">
      <h2 style="margin:0 0 12px;color:#dc2626">Payment Reminder — ${inv.invoice_number}</h2>
      <p style="line-height:1.6">${bodyText}</p>
      ${inv.payment_link ? `<p><a href="${inv.payment_link}" style="display:inline-block;background:#0f766e;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600">Pay Now</a></p>` : ''}
      ${settings?.upi_id ? `<p style="font-size:13px;color:#475569">UPI ID: <strong>${settings.upi_id}</strong></p>` : ''}
    </div>`,
  })

  if (res.sent) {
    await db
      .from('invoices')
      .update({ last_reminder_at: new Date().toISOString() })
      .eq('id', invoiceId)
  }

  await logActivity({
    entityType: 'invoice',
    entityId: invoiceId,
    clientId: inv.client_id,
    activityType: 'email',
    title: res.sent
      ? `Sent overdue reminder for ${inv.invoice_number}`
      : `Attempted overdue reminder for ${inv.invoice_number} (Resend not configured)`,
    actor,
  })

  revalidatePath('/admin/invoices')
  return { ok: true, sent: res.sent, error: res.sent ? undefined : res.error }
}

export async function updateInvoiceStatus(invoiceId: string, status: string): Promise<{ ok: boolean }> {
  const actor = await requireAdmin()
  await admin()
    .from('invoices')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', invoiceId)
  await logActivity({
    entityType: 'invoice',
    entityId: invoiceId,
    activityType: 'status_change',
    title: `Invoice status updated to ${status}`,
    actor,
  })
  revalidatePath('/admin/invoices')
  revalidatePath('/admin')
  revalidatePath('/dashboard')
  return { ok: true }
}

export async function createRenewal(_: ActionState, f: FormData): Promise<ActionState> {
  const actor = await requireManagerOrAdmin()
  const clientId = s(f, 'client_id')
  const projectId = s(f, 'project_id') || null
  const category = s(f, 'category') || 'Domain'
  const serviceName = s(f, 'service_name')
  const provider = s(f, 'provider')
  const renewalDate = s(f, 'renewal_date')
  const cost = Math.max(0, Number(s(f, 'cost')) || 0)
  const billingCycle = s(f, 'billing_cycle') || 'yearly'
  const autoRemind = f.get('auto_remind') !== 'off'
  const notes = s(f, 'notes')

  if (!clientId || !serviceName || !renewalDate) {
    return { ok: false, error: 'Client, service name, and renewal date are required.' }
  }

  const { error } = await admin().from('renewals').insert({
    client_id: clientId,
    project_id: projectId,
    category,
    service_name: serviceName,
    provider: provider || null,
    renewal_date: renewalDate,
    cost,
    billing_cycle: billingCycle,
    auto_remind: autoRemind,
    status: 'active',
    notes: notes || null,
  })
  if (error) return { ok: false, error: error.message }

  await logActivity({
    entityType: 'renewal',
    clientId,
    projectId,
    activityType: 'audit',
    title: `Added ${category} renewal: ${serviceName}`,
    body: `Due ${renewalDate} (${formatINR(cost)})`,
    actor,
  })

  revalidatePath('/admin')
  revalidatePath('/admin/renewals')
  revalidatePath(`/admin/clients/${clientId}`)
  revalidatePath('/dashboard')
  return { ok: true, message: `Renewal "${serviceName}" added.` }
}

export async function sendRenewalInvoice(renewalId: string): Promise<{ ok: boolean; invoiceNumber?: string; error?: string }> {
  const actor = await requireAdmin()
  const db = admin()
  const [{ data: ren }, { data: settings }] = await Promise.all([
    db.from('renewals').select('*,profiles(name,email)').eq('id', renewalId).single(),
    db.from('agency_settings').select('agency_name,upi_id').eq('id', 1).single(),
  ])
  if (!ren) return { ok: false, error: 'Renewal not found.' }

  const amount = Math.max(0, Number(ren.cost || 0))
  const calc = computeTotals({
    items: [{ description: `${ren.category} Renewal: ${ren.service_name} (${ren.billing_cycle})`, quantity: 1, unitPrice: amount }],
    gstPercent: 18,
  })
  const invoiceNumber = await generateNextInvoiceNumber()
  const upiLink = buildUpiPaymentLink({
    upiId: settings?.upi_id,
    payeeName: settings?.agency_name,
    amount: calc.total,
    invoiceNumber,
  })

  const { data: inv, error } = await db
    .from('invoices')
    .insert({
      invoice_number: invoiceNumber,
      client_id: ren.client_id,
      project_id: ren.project_id,
      status: 'Sent',
      issue_date: new Date().toISOString().slice(0, 10),
      due_date: ren.renewal_date,
      subtotal: calc.subtotal,
      discount_amount: 0,
      gst_percent: calc.gstPercent,
      gst_amount: calc.gstAmount,
      total: calc.total,
      upi_link: upiLink,
      notes: `Renewal invoice for ${ren.service_name}`,
      created_by: actor.id,
    })
    .select('id')
    .single()
  if (error || !inv) return { ok: false, error: error?.message ?? 'Could not create renewal invoice.' }

  await db.from('invoice_items').insert({
    invoice_id: inv.id,
    description: `${ren.category} Renewal: ${ren.service_name} (${ren.billing_cycle})`,
    quantity: 1,
    unit_price: amount,
    amount,
    position: 1,
  })

  await db.from('renewals').update({ status: 'invoiced' }).eq('id', renewalId)

  const client = ren.profiles as unknown as { name?: string; email?: string } | null
  if (client?.email) {
    await sendEmail({
      to: client.email,
      subject: `Renewal Invoice ${invoiceNumber} — ${ren.service_name}`,
      html: `<p>Hi ${client.name || 'there'},</p><p>Your renewal invoice <strong>${invoiceNumber}</strong> for <strong>${ren.service_name}</strong> (${formatINR(calc.total)}) is ready and due on ${formatDate(ren.renewal_date)}.</p>`,
    })
  }

  await logActivity({
    entityType: 'renewal',
    entityId: renewalId,
    clientId: ren.client_id,
    activityType: 'invoice',
    title: `Sent renewal invoice ${invoiceNumber} for ${ren.service_name}`,
    actor,
  })

  revalidatePath('/admin/renewals')
  revalidatePath('/admin/invoices')
  revalidatePath('/admin')
  revalidatePath('/dashboard')
  return { ok: true, invoiceNumber }
}

export async function markRenewalRenewed(renewalId: string): Promise<{ ok: boolean }> {
  const actor = await requireManagerOrAdmin()
  const db = admin()
  const { data: ren } = await db.from('renewals').select('*').eq('id', renewalId).single()
  if (!ren) return { ok: false }

  const cur = new Date(ren.renewal_date)
  if (ren.billing_cycle === 'monthly') cur.setMonth(cur.getMonth() + 1)
  else if (ren.billing_cycle === 'quarterly') cur.setMonth(cur.getMonth() + 3)
  else cur.setFullYear(cur.getFullYear() + 1)

  await db
    .from('renewals')
    .update({
      renewal_date: cur.toISOString().slice(0, 10),
      status: 'active',
      last_reminded_days: null,
    })
    .eq('id', renewalId)

  await logActivity({
    entityType: 'renewal',
    entityId: renewalId,
    clientId: ren.client_id,
    activityType: 'status_change',
    title: `Marked "${ren.service_name}" renewed until ${cur.toISOString().slice(0, 10)}`,
    actor,
  })

  revalidatePath('/admin/renewals')
  revalidatePath('/admin')
  revalidatePath('/dashboard')
  return { ok: true }
}

export async function deleteRenewal(renewalId: string): Promise<{ ok: boolean }> {
  await requireManagerOrAdmin()
  await admin().from('renewals').delete().eq('id', renewalId)
  revalidatePath('/admin/renewals')
  revalidatePath('/admin')
  return { ok: true }
}
