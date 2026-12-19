import { NextResponse, type NextRequest } from 'next/server'
import { admin, isAdminRole, me } from '../../../../lib/sb'
import { formatDate, formatINR } from '../../../../lib/format'

type QuotationItem = {
  description: string
  quantity: number
  unitPrice: number
}

type QuotationRequest = {
  clientName?: string
  clientCompany?: string
  projectTitle?: string
  serviceType?: string
  scopeSummary?: string
  timeline?: string
  validUntil?: string
  discountPercent?: number
  gstPercent?: number
  tone?: 'Formal' | 'Warm & Modern' | 'Concise'
  paymentTerms?: string
  items?: QuotationItem[]
}

function buildSmartLetter({
  agencyName,
  agencyTagline,
  agencyEmail,
  agencyPhone,
  agencyGst,
  upiId,
  req,
  subtotal,
  discountAmt,
  gstAmt,
  total,
}: {
  agencyName: string
  agencyTagline: string
  agencyEmail: string
  agencyPhone: string
  agencyGst: string
  upiId: string
  req: QuotationRequest
  subtotal: number
  discountAmt: number
  gstAmt: number
  total: number
}): string {
  const today = formatDate(new Date().toISOString())
  const valid = req.validUntil ? formatDate(req.validUntil) : '15 days from date of issue'
  const client = req.clientName?.trim() || 'Valued Client'
  const company = req.clientCompany?.trim()
  const greetingName = client
  const title = req.projectTitle?.trim() || `${req.serviceType || 'Digital'} Project`
  const tone = req.tone || 'Warm & Modern'

  const intro =
    tone === 'Formal'
      ? `We appreciate the opportunity to submit this formal quotation for "${title}". Based on our requirements discussion, ${agencyName} proposes the following scope, deliverables, and commercial terms.`
      : tone === 'Concise'
        ? `Thank you for reaching out to ${agencyName}. Below is your tailored quotation for "${title}" including scope, pricing, and timeline.`
        : `Thank you for connecting with ${agencyName}! We're excited about the opportunity to bring "${title}" to life for ${company || client}. Here is a clear breakdown of what we'll deliver, our timeline, and the investment required.`

  const itemsList = (req.items ?? [])
    .filter(i => i.description?.trim())
    .map(
      (i, idx) =>
        `  ${idx + 1}. ${i.description.trim()} — ${i.quantity} × ${formatINR(i.unitPrice)} = ${formatINR(i.quantity * i.unitPrice)}`
    )
    .join('\n')

  const scopeBlock = req.scopeSummary?.trim()
    ? `\nScope & Key Deliverables:\n${req.scopeSummary.trim()}\n`
    : ''

  const contactLine = [agencyEmail, agencyPhone].filter(Boolean).join(' | ')
  const gstLine = agencyGst ? `\nGSTIN: ${agencyGst}` : ''
  const upiLine = upiId ? `UPI ID: ${upiId}\n` : ''

  return [
    `${agencyName.toUpperCase()}${agencyTagline ? ` — ${agencyTagline}` : ''}`,
    `QUOTATION LETTER`,
    `Date: ${today} | Valid Until: ${valid}${gstLine}`,
    contactLine ? `Contact: ${contactLine}` : '',
    ``,
    `To: ${client}${company ? `, ${company}` : ''}`,
    `Subject: Quotation for ${title} (${req.serviceType || 'Services'})`,
    ``,
    `Dear ${greetingName},`,
    ``,
    intro,
    scopeBlock,
    `Commercial Breakdown (INR):`,
    itemsList || `  1. ${title} — ${formatINR(subtotal)}`,
    ``,
    `  Subtotal: ${formatINR(subtotal)}`,
    discountAmt > 0 ? `  Discount (${req.discountPercent}%): -${formatINR(discountAmt)}` : '',
    `  GST (${req.gstPercent ?? 18}%): ${formatINR(gstAmt)}`,
    `  GRAND TOTAL: ${formatINR(total)}`,
    ``,
    `Estimated Timeline: ${req.timeline?.trim() || '3–4 weeks from kickoff & advance payment'}`,
    `Payment Terms: ${req.paymentTerms?.trim() || '50% advance to initiate work, 50% upon final delivery & sign-off.'}`,
    upiLine ? `\n${upiLine.trim()}` : '',
    ``,
    `Next Steps:`,
    `To confirm this quotation and lock in our production schedule, please reply to this email or approve the proposal inside your ${agencyName} Client Portal.`,
    ``,
    tone === 'Formal' ? 'Sincerely,' : 'Warm regards,',
    `Team ${agencyName}`,
  ]
    .filter(line => line !== null)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export async function POST(req: NextRequest) {
  const user = await me()
  if (!user || !isAdminRole(user.role)) {
    return NextResponse.json({ error: 'Admin access required' }, { status: 403 })
  }

  const body = (await req.json().catch(() => ({}))) as QuotationRequest
  const items = Array.isArray(body.items) ? body.items : []
  const subtotal = items.reduce(
    (sum, i) => sum + Math.max(0, Number(i.quantity) || 0) * Math.max(0, Number(i.unitPrice) || 0),
    0
  )
  const discPct = Math.max(0, Math.min(100, Number(body.discountPercent) || 0))
  const discountAmt = Math.round(subtotal * (discPct / 100) * 100) / 100
  const gstPct = Math.max(0, Math.min(28, Number(body.gstPercent ?? 18)))
  const gstAmt = Math.round(Math.max(0, subtotal - discountAmt) * (gstPct / 100) * 100) / 100
  const total = Math.round((Math.max(0, subtotal - discountAmt) + gstAmt) * 100) / 100

  const { data: settings } = await admin().from('agency_settings').select('*').eq('id', 1).single()
  const agencyName = settings?.agency_name || 'XyvorA'
  const agencyTagline =
    settings?.tagline && settings.tagline !== 'Digital & Brand Studio'
      ? settings.tagline
      : ''
  const agencyEmail = settings?.email || ''
  const agencyPhone = settings?.phone || ''
  const agencyGst = settings?.gst_number || ''
  const upiId = settings?.upi_id || ''

  const prompt = `Write a polished, client-ready quotation letter in plain text (no markdown asterisks) for an Indian creative/tech agency named "${agencyName}".
Client: ${body.clientName || 'Valued Client'}${body.clientCompany ? ` (${body.clientCompany})` : ''}
Project: ${body.projectTitle || 'Digital Project'}
Service Type: ${body.serviceType || 'website'}
Tone: ${body.tone || 'Warm & Modern'}
Scope/Deliverables: ${body.scopeSummary || 'Full end-to-end delivery as discussed'}
Line Items: ${JSON.stringify(items)}
Subtotal: ${formatINR(subtotal)}, Discount: ${discPct}% (-${formatINR(discountAmt)}), GST (${gstPct}%): ${formatINR(gstAmt)}, Grand Total: ${formatINR(total)}
Timeline: ${body.timeline || '3-4 weeks'}
Payment Terms: ${body.paymentTerms || '50% advance, 50% on final delivery'}
Valid Until: ${body.validUntil || '15 days'}
Agency Contact: ${agencyEmail} ${agencyPhone} ${agencyGst ? `GSTIN: ${agencyGst}` : ''} ${upiId ? `UPI: ${upiId}` : ''}`

  // 1. Try Gemini if configured
  const geminiKey = process.env.GEMINI_API_KEY?.trim()
  if (geminiKey) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
          }),
        }
      )
      const data = (await res.json().catch(() => ({}))) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[]
      }
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim()
      if (res.ok && text) {
        return NextResponse.json({ ok: true, letter: text, provider: 'gemini', total })
      }
    } catch {}
  }

  // 2. Try OpenAI if configured
  const openAiKey = process.env.OPENAI_API_KEY?.trim()
  if (openAiKey) {
    try {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${openAiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          messages: [{ role: 'user', content: prompt }],
          temperature: 0.5,
        }),
      })
      const data = (await res.json().catch(() => ({}))) as {
        choices?: { message?: { content?: string } }[]
      }
      const text = data.choices?.[0]?.message?.content?.trim()
      if (res.ok && text) {
        return NextResponse.json({ ok: true, letter: text, provider: 'openai', total })
      }
    } catch {}
  }

  // 3. Smart built-in template generator fallback (works immediately with zero API key)
  const letter = buildSmartLetter({
    agencyName,
    agencyTagline,
    agencyEmail,
    agencyPhone,
    agencyGst,
    upiId,
    req: body,
    subtotal,
    discountAmt,
    gstAmt,
    total,
  })
  return NextResponse.json({ ok: true, letter, provider: 'smart-template', total })
}
