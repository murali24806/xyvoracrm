'use client'
import { useState } from 'react'
import { formatINR } from '../lib/format'

type BillCanvasData = {
  invoiceNumber: string
  status: string
  issueDate: string
  dueDate: string
  agencyName: string
  tagline: string
  agencyGst: string
  agencyAddress: string
  agencyEmail: string
  agencyPhone: string
  clientName: string
  clientCompany: string
  clientEmail: string
  clientGst: string
  clientAddress: string
  items: { description: string; quantity: number; unitPrice: number; amount: number }[]
  subtotal: number
  discountAmount: number
  gstPercent: number
  gstAmount: number
  total: number
  amountPaid: number
  upiId: string
  bankSummary: string
  terms: string
}

export default function InvoiceBillActions({
  invoiceId,
  data,
}: {
  invoiceId: string
  data: BillCanvasData
}) {
  const [downloading, setDownloading] = useState(false)

  async function downloadPng() {
    setDownloading(true)
    try {
      const W = 1240
      const rowH = 56
      const H = Math.max(1500, 1080 + data.items.length * rowH)
      const canvas = document.createElement('canvas')
      canvas.width = W
      canvas.height = H
      const ctx = canvas.getContext('2d')
      if (!ctx) return

      // Background
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, W, H)

      // Top branded header gradient (XyvorA logo navy -> steel blue)
      const grad = ctx.createLinearGradient(0, 0, W, 220)
      grad.addColorStop(0, '#1e3a5f')
      grad.addColorStop(0.65, '#305e8c')
      grad.addColorStop(1, '#466e97')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, W, 210)

      // Load and draw logo.png if available
      try {
        const img = new Image()
        img.crossOrigin = 'anonymous'
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve()
          img.onerror = () => reject()
          img.src = '/logo.png'
        })
        ctx.save()
        ctx.fillStyle = 'rgba(255,255,255,0.95)'
        ctx.beginPath()
        ctx.roundRect(70, 52, 92, 106, 16)
        ctx.fill()
        ctx.drawImage(img, 84, 62, 64, 86)
        ctx.restore()
      } catch {}

      // Agency Name & optional Tagline
      ctx.fillStyle = '#ffffff'
      ctx.font = 'bold 46px "Segoe UI", Arial, sans-serif'
      if (data.tagline) {
        ctx.fillText(data.agencyName || 'XyvorA', 186, 104)
        ctx.fillStyle = 'rgba(255,255,255,0.85)'
        ctx.font = '22px "Segoe UI", Arial, sans-serif'
        ctx.fillText(data.tagline, 186, 140)
      } else {
        ctx.fillText(data.agencyName || 'XyvorA', 186, 120)
      }

      // Right header Invoice meta
      ctx.textAlign = 'right'
      ctx.fillStyle = 'rgba(255,255,255,0.8)'
      ctx.font = 'bold 18px "Segoe UI", Arial, sans-serif'
      ctx.fillText('TAX INVOICE', W - 70, 74)
      ctx.fillStyle = '#ffffff'
      ctx.font = 'bold 38px "Segoe UI", Arial, sans-serif'
      ctx.fillText(data.invoiceNumber, W - 70, 128)

      // FROM & BILL TO boxes
      ctx.textAlign = 'left'
      ctx.fillStyle = '#f1f5fa'
      ctx.beginPath()
      ctx.roundRect(70, 250, 520, 210, 16)
      ctx.roundRect(650, 250, 520, 210, 16)
      ctx.fill()

      ctx.fillStyle = '#516b89'
      ctx.font = 'bold 16px "Segoe UI", Arial, sans-serif'
      ctx.fillText('FROM', 98, 290)
      ctx.fillText('BILL TO', 678, 290)

      ctx.fillStyle = '#0f2137'
      ctx.font = 'bold 26px "Segoe UI", Arial, sans-serif'
      ctx.fillText(data.agencyName, 98, 328)
      ctx.fillText(data.clientCompany || data.clientName, 678, 328)

      ctx.fillStyle = '#334e6e'
      ctx.font = '19px "Segoe UI", Arial, sans-serif'
      let ly = 362
      if (data.agencyGst) { ctx.fillText(`GSTIN: ${data.agencyGst}`, 98, ly); ly += 28 }
      if (data.agencyAddress) { ctx.fillText(data.agencyAddress.slice(0, 42), 98, ly); ly += 28 }
      if (data.agencyEmail) { ctx.fillText(data.agencyEmail, 98, ly); ly += 28 }
      if (data.agencyPhone) { ctx.fillText(data.agencyPhone, 98, ly) }

      let ry = 362
      if (data.clientCompany && data.clientName) { ctx.fillText(`Attn: ${data.clientName}`, 678, ry); ry += 28 }
      if (data.clientGst) { ctx.fillText(`GSTIN: ${data.clientGst}`, 678, ry); ry += 28 }
      if (data.clientAddress) { ctx.fillText(data.clientAddress.slice(0, 42), 678, ry); ry += 28 }
      if (data.clientEmail) { ctx.fillText(data.clientEmail, 678, ry) }

      // Dates strip
      ctx.fillStyle = '#eaf2fa'
      ctx.beginPath()
      ctx.roundRect(70, 490, W - 140, 68, 12)
      ctx.fill()
      ctx.fillStyle = '#1e3a5f'
      ctx.font = 'bold 20px "Segoe UI", Arial, sans-serif'
      ctx.fillText(`Issue Date: ${data.issueDate}`, 100, 532)
      ctx.fillText(`Due Date: ${data.dueDate}`, 470, 532)
      ctx.textAlign = 'right'
      const balance = Math.max(0, data.total - data.amountPaid)
      ctx.fillText(`Balance Due: ${formatINR(balance)}`, W - 100, 532)

      // Table Header
      const tTop = 595
      ctx.textAlign = 'left'
      ctx.fillStyle = '#1e3a5f'
      ctx.beginPath()
      ctx.roundRect(70, tTop, W - 140, 54, 10)
      ctx.fill()
      ctx.fillStyle = '#ffffff'
      ctx.font = 'bold 18px "Segoe UI", Arial, sans-serif'
      ctx.fillText('DESCRIPTION', 100, tTop + 34)
      ctx.fillText('QTY', 730, tTop + 34)
      ctx.fillText('RATE', 850, tTop + 34)
      ctx.textAlign = 'right'
      ctx.fillText('AMOUNT', W - 100, tTop + 34)

      // Table rows
      let curY = tTop + 54
      data.items.forEach((item, idx) => {
        if (idx % 2 === 1) {
          ctx.fillStyle = '#f8fbff'
          ctx.fillRect(70, curY, W - 140, rowH)
        }
        ctx.textAlign = 'left'
        ctx.fillStyle = '#0f2137'
        ctx.font = '21px "Segoe UI", Arial, sans-serif'
        ctx.fillText(item.description.slice(0, 48), 100, curY + 36)
        ctx.fillText(String(item.quantity), 730, curY + 36)
        ctx.fillText(formatINR(item.unitPrice), 850, curY + 36)
        ctx.textAlign = 'right'
        ctx.font = 'bold 21px "Segoe UI", Arial, sans-serif'
        ctx.fillText(formatINR(item.amount), W - 100, curY + 36)

        ctx.strokeStyle = '#d7e2ef'
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.moveTo(70, curY + rowH)
        ctx.lineTo(W - 70, curY + rowH)
        ctx.stroke()
        curY += rowH
      })

      // Totals card
      const sumTop = curY + 40
      ctx.fillStyle = '#f1f5fa'
      ctx.beginPath()
      ctx.roundRect(700, sumTop, 470, 260, 16)
      ctx.fill()

      const putSumRow = (y: number, label: string, val: string, bold = false, color = '#0f2137') => {
        ctx.textAlign = 'left'
        ctx.fillStyle = bold ? color : '#516b89'
        ctx.font = `${bold ? 'bold ' : ''}21px "Segoe UI", Arial, sans-serif`
        ctx.fillText(label, 730, y)
        ctx.textAlign = 'right'
        ctx.fillStyle = color
        ctx.font = `bold 21px "Segoe UI", Arial, sans-serif`
        ctx.fillText(val, 1140, y)
      }

      let sy = sumTop + 44
      putSumRow(sy, 'Subtotal', formatINR(data.subtotal)); sy += 38
      if (data.discountAmount > 0) {
        putSumRow(sy, 'Discount', `-${formatINR(data.discountAmount)}`); sy += 38
      }
      putSumRow(sy, `GST (${data.gstPercent}%)`, formatINR(data.gstAmount)); sy += 44

      ctx.fillStyle = '#1e3a5f'
      ctx.beginPath()
      ctx.roundRect(720, sy - 28, 430, 54, 10)
      ctx.fill()
      ctx.textAlign = 'left'
      ctx.fillStyle = '#ffffff'
      ctx.font = 'bold 24px "Segoe UI", Arial, sans-serif'
      ctx.fillText('Grand Total', 742, sy + 7)
      ctx.textAlign = 'right'
      ctx.fillText(formatINR(data.total), 1128, sy + 7)

      sy += 62
      if (data.amountPaid > 0) {
        putSumRow(sy, 'Paid', formatINR(data.amountPaid), true, '#15803d')
        sy += 34
        putSumRow(sy, 'Balance Due', formatINR(balance), true, balance > 0 ? '#dc2626' : '#15803d')
      }

      // Payment info box on left
      ctx.fillStyle = '#f8fbff'
      ctx.strokeStyle = '#d7e2ef'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.roundRect(70, sumTop, 590, 200, 16)
      ctx.fill()
      ctx.stroke()

      ctx.textAlign = 'left'
      ctx.fillStyle = '#1e3a5f'
      ctx.font = 'bold 18px "Segoe UI", Arial, sans-serif'
      ctx.fillText('PAYMENT DETAILS', 100, sumTop + 42)
      ctx.fillStyle = '#334e6e'
      ctx.font = '20px "Segoe UI", Arial, sans-serif'
      let py = sumTop + 82
      if (data.upiId) { ctx.fillText(`UPI ID: ${data.upiId}`, 100, py); py += 34 }
      if (data.bankSummary) { ctx.fillText(data.bankSummary.slice(0, 52), 100, py); py += 34 }
      if (!data.upiId && !data.bankSummary) {
        ctx.fillText('Pay directly via XyvorA Client Portal', 100, py)
      }

      // Footer
      ctx.fillStyle = '#647c99'
      ctx.font = '18px "Segoe UI", Arial, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(data.terms || 'Thank you for your business!', W / 2, H - 70)

      const url = canvas.toDataURL('image/png')
      const a = document.createElement('a')
      a.href = url
      a.download = `${data.invoiceNumber}.png`
      a.click()
    } finally {
      setDownloading(false)
    }
  }

  return (
    <div className="bill-toolbar no-print">
      <button type="button" className="btn sm" onClick={downloadPng} disabled={downloading}>
        {downloading ? 'Generating PNG...' : 'Download Bill Image (PNG)'}
      </button>
      <button type="button" className="ghost sm" onClick={() => window.print()}>
        Print / Save PDF
      </button>
      <a href={`/api/invoices/${invoiceId}/pdf`} className="ghost sm">
        Download PDF
      </a>
    </div>
  )
}
