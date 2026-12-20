'use client'
import { useEffect, useRef, useState } from 'react'

type Slide = {
  badge: string
  title: string
  subtitle: string
  cta: string
  gradient: string
  targetTab: 'projects' | 'invoices' | 'support' | 'renewals'
}

const SLIDES: Slide[] = [
  {
    badge: 'XyvorA Spotlight',
    title: 'Launch Faster With Live Previews',
    subtitle: 'Review your latest prototypes, approve milestones, and track every stage right from your portal.',
    cta: 'View Projects',
    gradient: 'linear-gradient(135deg, #1e3a5f 0%, #305e8c 55%, #3b82f6 100%)',
    targetTab: 'projects',
  },
  {
    badge: 'Add-On Service',
    title: 'Boost Reach With Reels & Branding',
    subtitle: 'Need social media reels, logos, or fresh ad creatives? Request an upgrade directly from our studio.',
    cta: 'Request Now',
    gradient: 'linear-gradient(135deg, #0f766e 0%, #0284c7 60%, #1e3a5f 100%)',
    targetTab: 'support',
  },
  {
    badge: 'Easy Billing',
    title: 'Transparent GST Invoices & UPI',
    subtitle: 'Download branded bills, upload payment proofs, and track your balance due in one tap.',
    cta: 'Open Invoices',
    gradient: 'linear-gradient(135deg, #312e81 0%, #4338ca 55%, #305e8c 100%)',
    targetTab: 'invoices',
  },
  {
    badge: 'Care & Growth',
    title: 'Stay Online With Auto Renewals',
    subtitle: 'Domains, hosting, SSL, and SEO maintenance tracked with timely reminders before every expiry.',
    cta: 'Check Renewals',
    gradient: 'linear-gradient(135deg, #1e293b 0%, #1e3a5f 55%, #0ea5e9 100%)',
    targetTab: 'renewals',
  },
]

export default function ClientBannerSlider({
  onNavigate,
}: {
  onNavigate: (tab: 'projects' | 'invoices' | 'support' | 'renewals') => void
}) {
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const touchStartX = useRef<number | null>(null)

  useEffect(() => {
    if (paused) return
    const id = window.setInterval(() => {
      setIndex(prev => (prev + 1) % SLIDES.length)
    }, 2500)
    return () => window.clearInterval(id)
  }, [paused])

  function go(next: number) {
    setIndex((next + SLIDES.length) % SLIDES.length)
  }

  return (
    <div
      className="banner-slider"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={e => {
        touchStartX.current = e.touches[0]?.clientX ?? null
      }}
      onTouchEnd={e => {
        if (touchStartX.current === null) return
        const dx = (e.changedTouches[0]?.clientX ?? 0) - touchStartX.current
        touchStartX.current = null
        if (Math.abs(dx) > 40) {
          go(dx < 0 ? index + 1 : index - 1)
        }
      }}
      aria-label="XyvorA Featured Highlights"
    >
      <div
        className="banner-track"
        style={{ transform: `translateX(-${index * 100}%)` }}
      >
        {SLIDES.map(slide => (
          <div
            key={slide.title}
            className="banner-slide"
            style={{ background: slide.gradient }}
          >
            <div className="banner-glow" aria-hidden="true" />
            <div className="banner-copy">
              <span className="banner-badge">{slide.badge}</span>
              <h2>{slide.title}</h2>
              <p>{slide.subtitle}</p>
            </div>
            <button
              type="button"
              className="banner-cta"
              onClick={() => onNavigate(slide.targetTab)}
            >
              {slide.cta} →
            </button>
          </div>
        ))}
      </div>

      <button
        type="button"
        className="banner-arrow prev"
        onClick={() => go(index - 1)}
        aria-label="Previous slide"
      >
        ‹
      </button>
      <button
        type="button"
        className="banner-arrow next"
        onClick={() => go(index + 1)}
        aria-label="Next slide"
      >
        ›
      </button>

      <div className="banner-dots" role="tablist" aria-label="Slide selector">
        {SLIDES.map((s, i) => (
          <button
            key={s.title}
            type="button"
            role="tab"
            aria-selected={i === index}
            aria-label={`Slide ${i + 1}`}
            className={i === index ? 'banner-dot active' : 'banner-dot'}
            onClick={() => setIndex(i)}
          />
        ))}
      </div>
    </div>
  )
}
