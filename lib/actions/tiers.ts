'use server'
import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'
import { admin, isStaffRole, requireAdmin, requireManagerOrAdmin, requireStaff, requireUser } from '../sb'
import { logActivity } from '../audit'
import { notifyAdmins, notifyAdminsAndManagers, notifyUsers } from '../notify'
import { computeTotals, generateNextInvoiceNumber } from '../invoices'
import { buildUpiPaymentLink, formatDate, formatINR } from '../format'
import { sendEmail } from '../integrations/resend'
import type { ActionState } from '../../app/actions'

const s = (f: FormData, k: string) => String(f.get(k) ?? '').trim()

// ---------------------------------------------------------------------------
// Expenses (Admin only)
// ---------------------------------------------------------------------------
export async function createExpense(_: ActionState, f: FormData): Promise<ActionState> {
  const actor = await requireAdmin()
  const category = s(f, 'category') || 'Software'
  const vendor = s(f, 'vendor')
  const amount = Math.max(0, Number(s(f, 'amount')) || 0)
  const gstAmount = Math.max(0, Number(s(f, 'gst_amount')) || 0)
  const expenseDate = s(f, 'expense_date') || new Date().toISOString().slice(0, 10)
  const projectId = s(f, 'project_id') || null
  const notes = s(f, 'notes')

  if (amount <= 0) return { ok: false, error: 'Expense amount must be greater than zero.' }

  const { error } = await admin().from('expenses').insert({
    category,
    vendor: vendor || null,
    amount,
    gst_amount: gstAmount,
    expense_date: expenseDate,
    project_id: projectId,
    notes: notes || null,
    created_by: actor.id,
  })
  if (error) return { ok: false, error: error.message }

  await logActivity({
    entityType: 'settings',
    projectId,
    activityType: 'audit',
    title: `Recorded expense: ${category} (${formatINR(amount)})`,
    body: vendor ? `Vendor: ${vendor}` : undefined,
    actor,
  })

  revalidatePath('/admin/expenses')
  revalidatePath('/admin')
  return { ok: true, message: `Expense of ${formatINR(amount)} recorded.` }
}

export async function deleteExpense(id: string): Promise<{ ok: boolean }> {
  await requireAdmin()
  await admin().from('expenses').delete().eq('id', id)
  revalidatePath('/admin/expenses')
  return { ok: true }
}

// ---------------------------------------------------------------------------
// Contracts / Agreements + Client E-Sign
// ---------------------------------------------------------------------------
async function nextContractNumber() {
  const { data } = await admin()
    .from('contracts')
    .select('contract_number')
    .order('created_at', { ascending: false })
    .limit(50)
  let max = 0
  for (const r of data ?? []) {
    const m = String(r.contract_number ?? '').match(/(\d+)$/)
    if (m) max = Math.max(max, Number(m[1]))
  }
  return `CON-${String(max + 1).padStart(4, '0')}`
}

export async function createContract(_: ActionState, f: FormData): Promise<ActionState> {
  const actor = await requireManagerOrAdmin()
  const clientId = s(f, 'client_id')
  const projectId = s(f, 'project_id') || null
  const title = s(f, 'title')
  const body = s(f, 'body')
  const startDate = s(f, 'start_date') || null
  const endDate = s(f, 'end_date') || null
  const status = s(f, 'status') === 'Sent' ? 'Sent' : 'Draft'

  if (!clientId || !title || !body) {
    return { ok: false, error: 'Client, contract title, and terms body are required.' }
  }

  const contractNumber = await nextContractNumber()
  const { error } = await admin().from('contracts').insert({
    contract_number: contractNumber,
    client_id: clientId,
    project_id: projectId,
    title,
    body,
    start_date: startDate,
    end_date: endDate,
    status,
    created_by: actor.id,
  })
  if (error) return { ok: false, error: error.message }

  if (status === 'Sent') {
    await notifyUsers({
      userIds: [clientId],
      title: `New contract ready to sign: ${title}`,
      body: contractNumber,
      link: '/dashboard',
    })
  }

  await logActivity({
    entityType: 'client',
    clientId,
    projectId,
    activityType: 'audit',
    title: `Created contract ${contractNumber}: ${title}`,
    actor,
  })

  revalidatePath('/admin/contracts')
  revalidatePath('/dashboard')
  return { ok: true, message: `Contract ${contractNumber} saved.` }
}

export async function sendContract(id: string): Promise<{ ok: boolean }> {
  const actor = await requireManagerOrAdmin()
  const db = admin()
  const { data: con } = await db.from('contracts').select('*').eq('id', id).single()
  if (!con) return { ok: false }

  await db.from('contracts').update({ status: 'Sent' }).eq('id', id)
  const { data: client } = await db
    .from('profiles')
    .select('email,name')
    .eq('id', con.client_id)
    .single()
  if (client?.email) {
    await sendEmail({
      to: client.email,
      subject: `Contract ready to sign: ${con.title} (${con.contract_number})`,
      html: `<p>Hi ${client.name || 'there'},</p><p>Your agreement <strong>${con.title}</strong> is ready to review and sign inside your XyvorA Client Portal.</p>`,
    })
  }

  await notifyUsers({
    userIds: [con.client_id],
    title: `Contract ready to sign: ${con.title}`,
    link: '/dashboard',
  })

  await logActivity({
    entityType: 'client',
    clientId: con.client_id,
    activityType: 'email',
    title: `Sent contract ${con.contract_number} to client`,
    actor,
  })

  revalidatePath('/admin/contracts')
  revalidatePath('/dashboard')
  return { ok: true }
}

export async function clientSignContract(_: ActionState, f: FormData): Promise<ActionState> {
  const user = await requireUser()
  const contractId = s(f, 'contract_id')
  const signedName = s(f, 'signed_name')
  if (!contractId || signedName.length < 2) {
    return { ok: false, error: 'Please type your full legal name to sign.' }
  }

  const db = admin()
  const { data: con } = await db.from('contracts').select('*').eq('id', contractId).single()
  if (!con || (con.client_id !== user.id && !isStaffRole(user.role))) {
    return { ok: false, error: 'Contract not found.' }
  }

  const hdrs = await headers()
  const ip = hdrs.get('x-forwarded-for')?.split(',')[0]?.trim() || hdrs.get('x-real-ip') || 'unknown'

  const { error } = await db
    .from('contracts')
    .update({
      status: 'Signed',
      signed_name: signedName,
      signed_at: new Date().toISOString(),
      signed_ip: ip,
    })
    .eq('id', contractId)
  if (error) return { ok: false, error: error.message }

  await logActivity({
    entityType: 'client',
    clientId: con.client_id,
    projectId: con.project_id,
    activityType: 'approval',
    title: `Contract signed: ${con.contract_number} by ${signedName}`,
    body: `IP: ${ip}`,
    actor: user,
  })

  await notifyAdminsAndManagers({
    title: `Contract signed: ${con.title}`,
    body: `Signed by ${signedName}`,
    link: '/admin/contracts',
  })

  revalidatePath('/dashboard')
  revalidatePath('/admin/contracts')
  return { ok: true, message: `Contract ${con.contract_number} signed successfully.` }
}

export async function deleteContract(id: string): Promise<{ ok: boolean }> {
  await requireManagerOrAdmin()
  await admin().from('contracts').delete().eq('id', id)
  revalidatePath('/admin/contracts')
  return { ok: true }
}

// ---------------------------------------------------------------------------
// Time Tracking & Billable Hours
// ---------------------------------------------------------------------------
export async function addTimeLog(_: ActionState, f: FormData): Promise<ActionState> {
  const actor = await requireStaff()
  const projectId = s(f, 'project_id')
  const taskId = s(f, 'task_id') || null
  const logDate = s(f, 'log_date') || new Date().toISOString().slice(0, 10)
  const hours = Math.max(0.1, Number(s(f, 'hours')) || 0)
  const billable = f.get('billable') !== 'off'
  const hourlyRate = Math.max(0, Number(s(f, 'hourly_rate')) || 0)
  const notes = s(f, 'notes')

  if (!projectId || hours <= 0) {
    return { ok: false, error: 'Project and valid hours are required.' }
  }

  const { error } = await admin().from('time_logs').insert({
    project_id: projectId,
    task_id: taskId,
    user_id: actor.id,
    log_date: logDate,
    hours,
    billable,
    hourly_rate: hourlyRate,
    notes: notes || null,
  })
  if (error) return { ok: false, error: error.message }

  revalidatePath('/admin/time')
  revalidatePath('/admin/my-tasks')
  return { ok: true, message: `Logged ${hours}h.` }
}

export async function deleteTimeLog(id: string): Promise<{ ok: boolean }> {
  const actor = await requireStaff()
  const db = admin()
  const { data: log } = await db.from('time_logs').select('user_id').eq('id', id).single()
  if (!log) return { ok: false }
  if (actor.role === 'member' && log.user_id !== actor.id) return { ok: false }
  await db.from('time_logs').delete().eq('id', id)
  revalidatePath('/admin/time')
  return { ok: true }
}

export async function invoiceBillableHours(projectId: string): Promise<{ ok: boolean; invoiceNumber?: string; error?: string }> {
  const actor = await requireAdmin()
  const db = admin()
  const [{ data: proj }, { data: logs }, { data: settings }] = await Promise.all([
    db.from('projects').select('id,client_id,title').eq('id', projectId).single(),
    db.from('time_logs').select('*').eq('project_id', projectId).eq('billable', true).eq('invoiced', false),
    db.from('agency_settings').select('agency_name,upi_id').eq('id', 1).single(),
  ])

  if (!proj) return { ok: false, error: 'Project not found.' }
  if (!logs || logs.length === 0) return { ok: false, error: 'No unbilled hours found for this project.' }

  const items = logs.map(l => ({
    description: `Time Log (${formatDate(l.log_date)}): ${l.notes || proj.title}`,
    quantity: Number(l.hours || 0),
    unitPrice: Number(l.hourly_rate || 0),
  }))

  const calc = computeTotals({ items, gstPercent: 18 })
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
      client_id: proj.client_id,
      project_id: proj.id,
      status: 'Draft',
      subtotal: calc.subtotal,
      gst_percent: calc.gstPercent,
      gst_amount: calc.gstAmount,
      total: calc.total,
      upi_link: upiLink,
      notes: `Generated from ${logs.length} billable time log(s).`,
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

  await db
    .from('time_logs')
    .update({ invoiced: true })
    .in('id', logs.map(l => l.id))

  revalidatePath('/admin/time')
  revalidatePath('/admin/invoices')
  return { ok: true, invoiceNumber }
}

// ---------------------------------------------------------------------------
// Support Tickets & Replies
// ---------------------------------------------------------------------------
async function nextTicketNumber() {
  const { data } = await admin()
    .from('tickets')
    .select('ticket_number')
    .order('created_at', { ascending: false })
    .limit(50)
  let max = 0
  for (const r of data ?? []) {
    const m = String(r.ticket_number ?? '').match(/(\d+)$/)
    if (m) max = Math.max(max, Number(m[1]))
  }
  return `TKT-${String(max + 1).padStart(4, '0')}`
}

export async function createSupportTicket(_: ActionState, f: FormData): Promise<ActionState> {
  const user = await requireUser()
  const subject = s(f, 'subject')
  const message = s(f, 'message')
  const priority = s(f, 'priority') || 'Medium'
  const projectId = s(f, 'project_id') || null
  const clientId = isStaffRole(user.role) && s(f, 'client_id') ? s(f, 'client_id') : user.id

  if (!subject || !message) {
    return { ok: false, error: 'Subject and message are required.' }
  }

  const ticketNumber = await nextTicketNumber()
  const { error } = await admin().from('tickets').insert({
    ticket_number: ticketNumber,
    client_id: clientId,
    project_id: projectId,
    subject,
    message,
    priority,
    status: 'Open',
  })
  if (error) return { ok: false, error: error.message }

  await notifyAdminsAndManagers({
    title: `New Ticket ${ticketNumber}: ${subject}`,
    body: `From ${user.name || user.email} (${priority})`,
    link: '/admin/tickets',
  })

  revalidatePath('/dashboard')
  revalidatePath('/admin/tickets')
  return { ok: true, message: `Ticket ${ticketNumber} submitted.` }
}

export async function replyToTicket(_: ActionState, f: FormData): Promise<ActionState> {
  const user = await requireUser()
  const ticketId = s(f, 'ticket_id')
  const body = s(f, 'body')
  if (!ticketId || !body) return { ok: false, error: 'Reply text is required.' }

  const db = admin()
  const { data: ticket } = await db.from('tickets').select('*').eq('id', ticketId).single()
  if (!ticket) return { ok: false, error: 'Ticket not found.' }
  if (!isStaffRole(user.role) && ticket.client_id !== user.id) {
    return { ok: false, error: 'Forbidden.' }
  }

  const { error } = await db.from('ticket_replies').insert({
    ticket_id: ticketId,
    author_id: user.id,
    author_name: user.name || user.email,
    author_role: user.role,
    body,
  })
  if (error) return { ok: false, error: error.message }

  await db
    .from('tickets')
    .update({
      updated_at: new Date().toISOString(),
      status: isStaffRole(user.role) ? 'Waiting on Client' : 'Open',
    })
    .eq('id', ticketId)

  if (isStaffRole(user.role)) {
    await notifyUsers({
      userIds: [ticket.client_id],
      title: `Reply on ticket ${ticket.ticket_number}`,
      body: body.slice(0, 120),
      link: '/dashboard',
    })
  } else {
    await notifyAdminsAndManagers({
      title: `Client reply on ${ticket.ticket_number}`,
      body: body.slice(0, 120),
      link: '/admin/tickets',
    })
  }

  revalidatePath('/dashboard')
  revalidatePath('/admin/tickets')
  return { ok: true, message: 'Reply posted.' }
}

export async function updateTicketStatus(ticketId: string, status: string, assigneeId?: string): Promise<{ ok: boolean }> {
  await requireStaff()
  const patch: Record<string, unknown> = { status, updated_at: new Date().toISOString() }
  if (assigneeId !== undefined) patch.assignee_id = assigneeId || null
  await admin().from('tickets').update(patch).eq('id', ticketId)
  revalidatePath('/admin/tickets')
  revalidatePath('/dashboard')
  return { ok: true }
}

// ---------------------------------------------------------------------------
// Payment Proofs Review (Admin only)
// ---------------------------------------------------------------------------
export async function reviewPaymentProof(proofId: string, decision: 'Approved' | 'Rejected'): Promise<{ ok: boolean; error?: string }> {
  const actor = await requireAdmin()
  const db = admin()
  const { data: proof } = await db
    .from('payment_proofs')
    .select('*,invoices(id,invoice_number,total,amount_paid,client_id)')
    .eq('id', proofId)
    .single()
  if (!proof) return { ok: false, error: 'Proof not found.' }

  await db
    .from('payment_proofs')
    .update({
      status: decision,
      reviewed_by: actor.id,
      reviewed_at: new Date().toISOString(),
    })
    .eq('id', proofId)

  const inv = proof.invoices as unknown as {
    id: string
    invoice_number: string
    total: number
    amount_paid: number
    client_id: string
  } | null

  if (decision === 'Approved' && inv) {
    await db.from('payments').insert({
      invoice_id: inv.id,
      client_id: inv.client_id,
      amount: proof.amount,
      payment_date: new Date().toISOString().slice(0, 10),
      method: 'UPI',
      reference: proof.utr_reference,
      notes: 'Approved from client payment proof',
      recorded_by: actor.id,
    })

    const newPaid = Math.round((Number(inv.amount_paid || 0) + Number(proof.amount || 0)) * 100) / 100
    await db
      .from('invoices')
      .update({
        amount_paid: newPaid,
        status: newPaid >= Number(inv.total) ? 'Paid' : 'Partial',
        updated_at: new Date().toISOString(),
      })
      .eq('id', inv.id)

    await notifyUsers({
      userIds: [inv.client_id],
      title: `Payment approved for ${inv.invoice_number}`,
      body: `Amount: ${formatINR(proof.amount)}`,
      link: '/dashboard',
    })
  } else if (inv) {
    await notifyUsers({
      userIds: [inv.client_id],
      title: `Payment proof rejected for ${inv.invoice_number}`,
      body: 'Please verify your UTR reference and resubmit.',
      link: '/dashboard',
    })
  }

  revalidatePath('/admin/invoices')
  revalidatePath('/admin')
  revalidatePath('/dashboard')
  return { ok: true }
}

// ---------------------------------------------------------------------------
// Recurring Invoices (Admin only)
// ---------------------------------------------------------------------------
export async function createRecurringInvoice(_: ActionState, f: FormData): Promise<ActionState> {
  const actor = await requireAdmin()
  const clientId = s(f, 'client_id')
  const projectId = s(f, 'project_id') || null
  const title = s(f, 'title')
  const frequency = s(f, 'frequency') || 'monthly'
  const amount = Math.max(0, Number(s(f, 'amount')) || 0)
  const gstPercent = Math.max(0, Number(s(f, 'gst_percent') || 18))
  const nextRunDate = s(f, 'next_run_date') || new Date().toISOString().slice(0, 10)
  const notes = s(f, 'notes')

  if (!clientId || !title || amount <= 0) {
    return { ok: false, error: 'Client, retainer title, and amount are required.' }
  }

  const { error } = await admin().from('recurring_invoices').insert({
    client_id: clientId,
    project_id: projectId,
    title,
    frequency,
    amount,
    gst_percent: gstPercent,
    next_run_date: nextRunDate,
    notes: notes || null,
    active: true,
    created_by: actor.id,
  })
  if (error) return { ok: false, error: error.message }

  revalidatePath('/admin/invoices')
  return { ok: true, message: `Recurring invoice "${title}" created.` }
}

export async function toggleRecurringInvoice(id: string, active: boolean): Promise<{ ok: boolean }> {
  await requireAdmin()
  await admin().from('recurring_invoices').update({ active }).eq('id', id)
  revalidatePath('/admin/invoices')
  return { ok: true }
}

export async function deleteRecurringInvoice(id: string): Promise<{ ok: boolean }> {
  await requireAdmin()
  await admin().from('recurring_invoices').delete().eq('id', id)
  revalidatePath('/admin/invoices')
  return { ok: true }
}

// ---------------------------------------------------------------------------
// Team Member Own Profile & Extended Task Details
// ---------------------------------------------------------------------------
export async function updateTeamOwnProfile(_: ActionState, f: FormData): Promise<ActionState> {
  const user = await requireStaff()
  const name = s(f, 'name')
  const phone = s(f, 'phone')
  const skills = s(f, 'skills')
  const availability = s(f, 'availability') || 'Available'

  if (!name) return { ok: false, error: 'Name is required.' }

  const db = admin()
  await db.from('profiles').update({ name }).eq('id', user.id)
  const { data: existing } = await db.auth.admin.getUserById(user.id)
  const prevMeta = (existing?.user?.user_metadata ?? {}) as Record<string, unknown>

  const { error } = await db.auth.admin.updateUserById(user.id, {
    user_metadata: {
      ...prevMeta,
      name,
      phone,
      skills,
      availability,
    },
  })
  if (error) return { ok: false, error: error.message }

  revalidatePath('/admin/profile')
  revalidatePath('/admin')
  return { ok: true, message: 'Team profile updated.' }
}

export async function updateTaskChecklist(
  taskId: string,
  checklist: { text: string; done: boolean }[]
): Promise<{ ok: boolean }> {
  await requireStaff()
  await admin().from('tasks').update({ checklist }).eq('id', taskId)
  revalidatePath('/admin/my-tasks')
  return { ok: true }
}
