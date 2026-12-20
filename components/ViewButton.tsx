'use client'
import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { useCaptureGuard } from '../lib/useCaptureGuard'

function formatRemaining(ms: number) {
  const totalSec = Math.max(0, Math.ceil(ms / 1000))
  const mins = Math.floor(totalSec / 60)
  const secs = totalSec % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

export default function ViewButton({
  id,
  title,
  label = 'View prototype',
  variant = 'primary',
  timerEnabled = false,
  timerMinutes = 15,
  timerExpiresAt = null,
  timerExpired = false,
  isAdmin = false,
  watermarkText = 'XyvorA Confidential',
}: {
  id: string
  title?: string
  label?: string
  variant?: 'primary' | 'ghost'
  timerEnabled?: boolean
  timerMinutes?: number
  timerExpiresAt?: number | null
  timerExpired?: boolean
  isAdmin?: boolean
  watermarkText?: string
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [shielded, setShielded] = useState(false)
  const [viewMode, setViewMode] = useState<'desktop' | 'mobile'>('desktop')
  const [deadline, setDeadline] = useState<number | null>(timerExpiresAt)
  const [remainingMs, setRemainingMs] = useState<number | null>(
    timerExpiresAt ? Math.max(0, timerExpiresAt - Date.now()) : null
  )
  const [expiredNow, setExpiredNow] = useState(timerExpired)

  useEffect(() => {
    setDeadline(timerExpiresAt)
    setExpiredNow(timerExpired)
    setRemainingMs(timerExpiresAt ? Math.max(0, timerExpiresAt - Date.now()) : null)
  }, [timerExpiresAt, timerExpired])

  function handleOpen() {
    if (!isAdmin && expiredNow) return
    if (!isAdmin && timerEnabled && !deadline) {
      const nextDeadline = Date.now() + timerMinutes * 60_000
      setDeadline(nextDeadline)
      setRemainingMs(timerMinutes * 60_000)
    }
    setShielded(false)
    setOpen(true)
  }

  const handleClose = useCallback(() => {
    setOpen(false)
    setShielded(false)
    if (!isAdmin && timerEnabled) {
      router.refresh()
    }
  }, [isAdmin, timerEnabled, router])

  const triggerShield = useCallback(() => setShielded(true), [])
  useCaptureGuard(open && !isAdmin, triggerShield)

  useEffect(() => {
    if (!open) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [open, handleClose])

  useEffect(() => {
    if (!open || isAdmin || !timerEnabled || !deadline) return
    const tick = () => {
      const left = Math.max(0, deadline - Date.now())
      setRemainingMs(left)
      if (left <= 0) {
        setExpiredNow(true)
        router.refresh()
      }
    }
    tick()
    const timer = window.setInterval(tick, 1000)
    return () => window.clearInterval(timer)
  }, [open, isAdmin, timerEnabled, deadline, router])

  const blocked = !isAdmin && expiredNow

  return (
    <>
      <button
        type="button"
        className={variant === 'ghost' ? 'ghost' : 'btn'}
        disabled={blocked}
        onClick={handleOpen}
      >
        {blocked ? 'Preview expired' : label}
      </button>
      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-label={title || 'Prototype preview'}
            onClick={handleClose}
          >
          <div className="frame" onClick={e => e.stopPropagation()}>
            <div className="frame-bar">
              <div className="frame-title">
                <span className="dot" />
                <strong>{title || 'Prototype Preview'}</strong>
                <span className="frame-badge">
                  {isAdmin
                    ? timerEnabled
                      ? `Admin preview · Client timer: ${timerMinutes}m`
                      : 'Admin preview'
                    : 'Secure in-site preview'}
                </span>
              </div>
              <div className="row compact">
                {!blocked && (
                  <div className="view-switch" role="group" aria-label="Preview size">
                    <button
                      type="button"
                      className={viewMode === 'desktop' ? 'switch-btn active' : 'switch-btn'}
                      onClick={() => setViewMode('desktop')}
                    >
                      Desktop
                    </button>
                    <button
                      type="button"
                      className={viewMode === 'mobile' ? 'switch-btn active' : 'switch-btn'}
                      onClick={() => setViewMode('mobile')}
                    >
                      Mobile
                    </button>
                  </div>
                )}
                {!isAdmin && timerEnabled && remainingMs !== null && (
                  <span className={remainingMs <= 60_000 ? 'timer-pill warn' : 'timer-pill'}>
                    {remainingMs <= 0 ? 'Time expired' : `Time left: ${formatRemaining(remainingMs)}`}
                  </span>
                )}
                <button
                  type="button"
                  className="x"
                  onClick={handleClose}
                  aria-label="Close preview"
                >
                  ✕
                </button>
              </div>
            </div>
            {blocked ? (
              <div className="expired-box">
                <div>
                  <h2>Prototype Preview Expired</h2>
                  <p className="muted">
                    Your {timerMinutes}-minute preview window has ended. Please contact XyvorA if you need extended access.
                  </p>
                </div>
              </div>
            ) : (
              <div
                className={viewMode === 'mobile' ? 'frame-stage mobile' : 'frame-stage'}
                onContextMenu={e => {
                  if (!isAdmin) e.preventDefault()
                }}
              >
                <iframe src={`/view/${id}`} title={title || 'Prototype'} allowFullScreen />
                {!isAdmin && (
                  <div className="shield-watermark" aria-hidden="true">
                    {Array.from({ length: 12 }).map((_, idx) => (
                      <span key={idx}>{watermarkText}</span>
                    ))}
                  </div>
                )}
                {!isAdmin && shielded && (
                  <div className="privacy-curtain">
                    <div className="curtain-card">
                      <h2>Preview Paused</h2>
                      <p className="muted">
                        Protected mode paused the display because window focus changed or a capture shortcut was detected.
                      </p>
                      <button
                        type="button"
                        className="btn"
                        onClick={() => setShielded(false)}
                      >
                        Resume preview
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>,
        document.body
      )}
    </>
  )
}
