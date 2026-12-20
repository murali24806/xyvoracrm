'use client'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'

type RoleSlide = {
  badge: string
  title: string
  subtitle: string
  cta: string
  href: string
  gradient: string
}

const MANAGER_SLIDES: RoleSlide[] = [
  {
    badge: 'Pipeline Focus',
    title: 'Convert Inquiries Into Won Deals',
    subtitle: 'Manage incoming leads, schedule follow-ups, and convert warm prospects into clients & projects.',
    cta: 'Open Leads',
    href: '/admin/leads',
    gradient: 'linear-gradient(135deg, #1e3a5f 0%, #305e8c 55%, #3b82f6 100%)',
  },
  {
    badge: 'Team Dispatch',
    title: 'Assign Tasks & Must-Do Work',
    subtitle: 'Create project tasks, assign designers & developers, set priorities, and track daily checklists.',
    cta: 'Assign Tasks',
    href: '/admin/my-tasks',
    gradient: 'linear-gradient(135deg, #0f766e 0%, #0284c7 60%, #1e3a5f 100%)',
  },
  {
    badge: 'Project Delivery',
    title: 'Keep Every Client Milestone Moving',
    subtitle: 'Oversee active builds, approve deliverables, handle support requests, and watch renewals closely.',
    cta: 'View Projects',
    href: '/admin/projects',
    gradient: 'linear-gradient(135deg, #312e81 0%, #4338ca 55%, #305e8c 100%)',
  },
  {
    badge: 'Schedule Control',
    title: 'Manage Team Calendar & Deadlines',
    subtitle: 'Add follow-up reminders, client meetings, and project deadlines to keep the whole studio aligned.',
    cta: 'Open Calendar',
    href: '/admin/calendar',
    gradient: 'linear-gradient(135deg, #1e293b 0%, #1e3a5f 55%, #0ea5e9 100%)',
  },
]

const DESIGNER_SLIDES: RoleSlide[] = [
  {
    badge: 'Your Queue',
    title: 'Focus on Today’s Assigned Tasks',
    subtitle: 'Check priorities, tick off checklist items, and move tasks from To Do to Done as you progress.',
    cta: 'Open Tasks',
    href: '/admin/my-tasks',
    gradient: 'linear-gradient(135deg, #0f766e 0%, #0284c7 60%, #1e3a5f 100%)',
  },
  {
    badge: 'Creative Studio',
    title: 'Deliver On Assigned Projects',
    subtitle: 'Access project briefs, share prototype previews, upload deliverables, and reply to team notes.',
    cta: 'My Projects',
    href: '/admin/projects',
    gradient: 'linear-gradient(135deg, #1e3a5f 0%, #305e8c 55%, #6366f1 100%)',
  },
  {
    badge: 'Time Tracking',
    title: 'Log Your Project Work Hours',
    subtitle: 'Keep your work hours updated on assigned projects so delivery effort stays accurate and clear.',
    cta: 'Log Hours',
    href: '/admin/time',
    gradient: 'linear-gradient(135deg, #312e81 0%, #4f46e5 55%, #0ea5e9 100%)',
  },
  {
    badge: 'Deadlines',
    title: 'Stay Ahead With Your Calendar',
    subtitle: 'View upcoming project milestones, task due dates, and studio schedules in one clean calendar.',
    cta: 'View Calendar',
    href: '/admin/calendar',
    gradient: 'linear-gradient(135deg, #1e293b 0%, #1e3a5f 55%, #14b8a6 100%)',
  },
]

export default function RoleBannerSlider({ role }: { role: 'manager' | 'member' }) {
  const slides = role === 'manager' ? MANAGER_SLIDES : DESIGNER_SLIDES
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const touchStartX = useRef<number | null>(null)

  useEffect(() => {
    if (paused) return
    const id = window.setInterval(() => {
      setIndex(prev => (prev + 1) % slides.length)
    }, 2500)
    return () => window.clearInterval(id)
  }, [paused, slides.length])

  function go(next: number) {
    setIndex((next + slides.length) % slides.length)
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
      aria-label={role === 'manager' ? 'Manager Highlights' : 'Designer & Developer Highlights'}
    >
      <div
        className="banner-track"
        style={{ transform: `translateX(-${index * 100}%)` }}
      >
        {slides.map(slide => (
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
            <Link
              href={slide.href}
              className="banner-cta"
              style={{ textDecoration: 'none' }}
            >
              {slide.cta} →
            </Link>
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
        {slides.map((s, i) => (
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
