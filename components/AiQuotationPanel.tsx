'use client'
import { useState } from 'react'
import { buildMailtoLink, formatINR } from '../lib/format'

type QuoteItem = {
  description: string
  quantity: number
  unitPrice: number
}

export default function AiQuotationPanel({
  clients,
}: {
  clients: { id: string; name: string; email?: string }[]
}) {
  const [clientName, setClientName] = useState('')
  const [clientCompany, setClientCompany] = useState('')
  const [clientEmail, setClientEmail] = useState('')
  const [projectTitle, setProjectTitle] = useState('')
  const [serviceType, setServiceType] = useState('Website Design & Development')
  const [scopeSummary, setScopeSummary] = useState('')
  const [timeline, setTimeline] = useState('3–4 weeks from kickoff')
  const [paymentTerms, setPaymentTerms] = useState('50% advance to start, 50% upon final approval')
  const [validUntil, setValidUntil] = useState(
    new Date(Date.now() + 15 * 86_400_000).toISOString().slice(0, 10)
  )
  const [tone, setTone] = useState<'Warm & Modern' | 'Formal' | 'Concise'>('Warm & Modern')
  const [discountPercent, setDiscountPercent] = useState(0)
  const [gstPercent, setGstPercent] = useState(18)
  const [items, setItems] = useState<QuoteItem[]>([
    { description: 'Custom UI/UX Design & Responsive Development', quantity: 1, unitPrice: 35000 },
  ])
  const [letter, setLetter] = useState('')
  const [provider, setProvider] = useState('')
  const [loading, setLoading] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const subtotal = items.reduce((s, i) => s + i.quantity * i.unitPrice, 0)
  const disc = Math.round(subtotal * (discountPercent / 100) * 100) / 100
  const gst = Math.round(Math.max(0, subtotal - disc) * (gstPercent / 100) * 100) / 100
  const total = Math.max(0, subtotal - disc) + gst

  function handlePickClient(clientId: string) {
    const c = clients.find(x => x.id === clientId)
    if (c) {
      setClientName(c.name)
      setClientEmail(c.email || '')
    }
  }

  async function generateLetter(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/ai/quotation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientName,
          clientCompany,
          projectTitle,
          serviceType,
          scopeSummary,
          timeline,
          paymentTerms,
          validUntil,
          tone,
          discountPercent,
          gstPercent,
          items,
        }),
      })
      const data = (await res.json()) as {
        ok?: boolean
        letter?: string
        provider?: string
        error?: string
      }
      if (!res.ok || !data.letter) {
        setError(data.error || 'Could not generate quotation letter.')
      } else {
        setLetter(data.letter)
        setProvider(data.provider || '')
      }
    } catch {
      setError('Request failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  async function copyLetter() {
    if (!letter) return
    await navigator.clipboard.writeText(letter)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const mailHref =
    letter && clientEmail
      ? buildMailtoLink(clientEmail, `Quotation: ${projectTitle || serviceType} — XyvorA`, letter)
      : null

  return (
    <div className="card">
      <div className="row wrap-row">
        <div>
          <h2>AI Quotation Letter Generator</h2>
          <p className="muted">
            Automatically craft a client-ready quotation letter from the fields below (uses Gemini/OpenAI when configured, or built-in smart template instantly).
          </p>
        </div>
        {provider && <span className="pill ok">Generated via {provider}</span>}
      </div>

      <form onSubmit={generateLetter} className="stack-form">
        <div className="grid two tight">
          <label>
            Pick existing client (optional)
            <select defaultValue="" onChange={e => handlePickClient(e.target.value)}>
              <option value="">Type manually...</option>
              {clients.map(c => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Client name *
            <input
              value={clientName}
              onChange={e => setClientName(e.target.value)}
              placeholder="Aarav Mehta"
              required
            />
          </label>
          <label>
            Company
            <input
              value={clientCompany}
              onChange={e => setClientCompany(e.target.value)}
              placeholder="Mehta Studio"
            />
          </label>
          <label>
            Client email (for quick send)
            <input
              type="email"
              value={clientEmail}
              onChange={e => setClientEmail(e.target.value)}
              placeholder="aarav@company.com"
            />
          </label>
          <label>
            Project title *
            <input
              value={projectTitle}
              onChange={e => setProjectTitle(e.target.value)}
              placeholder="Corporate Website Redesign"
              required
            />
          </label>
          <label>
            Service type
            <select value={serviceType} onChange={e => setServiceType(e.target.value)}>
              <option value="Website Design & Development">Website Design &amp; Development</option>
              <option value="Branding & Identity">Branding &amp; Identity</option>
              <option value="Reels & Video Editing">Reels &amp; Video Editing</option>
              <option value="SEO & Performance Marketing">SEO &amp; Performance Marketing</option>
              <option value="Full-Stack Web Application">Full-Stack Web Application</option>
            </select>
          </label>
          <label>
            Timeline
            <input value={timeline} onChange={e => setTimeline(e.target.value)} />
          </label>
          <label>
            Valid until
            <input type="date" value={validUntil} onChange={e => setValidUntil(e.target.value)} />
          </label>
          <label>
            Discount %
            <input
              type="number"
              min="0"
              max="100"
              value={discountPercent}
              onChange={e => setDiscountPercent(Number(e.target.value) || 0)}
            />
          </label>
          <label>
            GST %
            <input
              type="number"
              min="0"
              max="28"
              value={gstPercent}
              onChange={e => setGstPercent(Number(e.target.value) || 0)}
            />
          </label>
          <label>
            Tone
            <select
              value={tone}
              onChange={e => setTone(e.target.value as 'Warm & Modern' | 'Formal' | 'Concise')}
            >
              <option value="Warm & Modern">Warm &amp; Modern</option>
              <option value="Formal">Formal</option>
              <option value="Concise">Concise</option>
            </select>
          </label>
          <label>
            Payment terms
            <input value={paymentTerms} onChange={e => setPaymentTerms(e.target.value)} />
          </label>
        </div>

        <label>
          Scope &amp; key deliverables
          <textarea
            rows={2}
            value={scopeSummary}
            onChange={e => setScopeSummary(e.target.value)}
            placeholder="5 responsive pages, CMS setup, mobile optimization, SEO metadata, launch support..."
          />
        </label>

        <div className="line-items">
          <div className="row">
            <strong>Line items (Total: {formatINR(total)})</strong>
            <button
              type="button"
              className="ghost xs"
              onClick={() => setItems(p => [...p, { description: '', quantity: 1, unitPrice: 0 }])}
            >
              + Add item
            </button>
          </div>
          {items.map((item, idx) => (
            <div key={idx} className="line-row">
              <input
                placeholder="Deliverable description"
                value={item.description}
                onChange={e =>
                  setItems(prev =>
                    prev.map((x, i) => (i === idx ? { ...x, description: e.target.value } : x))
                  )
                }
                required
              />
              <input
                type="number"
                min="1"
                value={item.quantity}
                onChange={e =>
                  setItems(prev =>
                    prev.map((x, i) =>
                      i === idx ? { ...x, quantity: Number(e.target.value) || 1 } : x
                    )
                  )
                }
              />
              <input
                type="number"
                min="0"
                step="500"
                value={item.unitPrice}
                onChange={e =>
                  setItems(prev =>
                    prev.map((x, i) =>
                      i === idx ? { ...x, unitPrice: Number(e.target.value) || 0 } : x
                    )
                  )
                }
              />
              <span className="muted">{formatINR(item.quantity * item.unitPrice)}</span>
              {items.length > 1 && (
                <button
                  type="button"
                  className="ghost xs danger-text"
                  onClick={() => setItems(prev => prev.filter((_, i) => i !== idx))}
                >
                  ✕
                </button>
              )}
            </div>
          ))}
        </div>

        {error && <p className="err">{error}</p>}
        <button className="btn" disabled={loading}>
          {loading ? 'Generating quotation letter...' : 'Generate AI Quotation Letter'}
        </button>
      </form>

      {letter && (
        <div className="stack-form" style={{ marginTop: '0.5rem' }}>
          <div className="divider" />
          <div className="row wrap-row">
            <h3>Generated Quotation Letter (editable)</h3>
            <div className="row compact wrap-row">
              <button type="button" className="btn sm" onClick={copyLetter}>
                {copied ? 'Copied!' : 'Copy letter'}
              </button>
              {mailHref && (
                <a href={mailHref} className="ghost sm">
                  Send via Email
                </a>
              )}
            </div>
          </div>
          <textarea
            rows={16}
            value={letter}
            onChange={e => setLetter(e.target.value)}
            style={{ fontFamily: 'ui-monospace, Consolas, monospace', fontSize: '0.86rem' }}
          />
        </div>
      )}
    </div>
  )
}
