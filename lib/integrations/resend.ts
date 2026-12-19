export type SendEmailResult = {
  sent: boolean
  configured: boolean
  id?: string
  error?: string
}

export function isResendConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim())
}

export function interpolateTemplate(
  template: string,
  vars: Record<string, string | number | null | undefined>
): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => String(vars[key] ?? ''))
}

export async function sendEmail({
  to,
  subject,
  html,
  text,
}: {
  to: string | string[]
  subject: string
  html: string
  text?: string
}): Promise<SendEmailResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim()
  if (!apiKey) {
    return {
      sent: false,
      configured: false,
      error: 'RESEND_API_KEY is not configured in environment variables.',
    }
  }

  const from = process.env.RESEND_FROM?.trim() || 'XyvorA <onboarding@resend.dev>'
  const recipients = Array.isArray(to) ? to.filter(Boolean) : [to].filter(Boolean)
  if (!recipients.length) {
    return { sent: false, configured: true, error: 'No recipient email address provided.' }
  }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: recipients,
        subject,
        html,
        text: text ?? html.replace(/<[^>]+>/g, ''),
      }),
    })

    const data = (await res.json().catch(() => ({}))) as { id?: string; message?: string; error?: { message?: string } }
    if (!res.ok) {
      return {
        sent: false,
        configured: true,
        error: data?.message || data?.error?.message || `Resend returned ${res.status}`,
      }
    }
    return { sent: true, configured: true, id: data.id }
  } catch (err) {
    return {
      sent: false,
      configured: true,
      error: err instanceof Error ? err.message : 'Failed to send email via Resend.',
    }
  }
}
