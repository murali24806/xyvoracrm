'use client'

import { useActionState, useEffect, useState } from 'react'
import { login, requestMagicLink, type ActionState } from '../../app/actions'
import BrandLogo from '../BrandLogo'
import { GrainGradient } from './grain-gradient'

export default function AuthSectionOne() {
  const [mode, setMode] = useState<'password' | 'magic'>('password')
  const [err, act, pending] = useActionState(login, null)
  const [magicState, magicAct, magicPending] = useActionState<ActionState, FormData>(
    requestMagicLink,
    null
  )
  const [showPass, setShowPass] = useState(false)
  const [linkError, setLinkError] = useState<string | null>(null)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const queryErr = params.get('error')
    if (queryErr) {
      setLinkError(queryErr)
      return
    }
    if (window.location.hash.includes('error_description=')) {
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''))
      const desc = hashParams.get('error_description')
      if (desc) setLinkError(desc.replace(/\+/g, ' '))
    }
  }, [])

  return (
    <section className="auth-shell">
      <div className="auth-grid">
        {/* Left: Light clean XyvorA Sign-in Card */}
        <div className="auth-left">
          <div className="auth-left-inner">
            <div className="auth-brand">
              <BrandLogo />
            </div>

            <div className="auth-heading">
              <h1>XyvorA Portal</h1>
              <p className="muted">
                Sign in to your XyvorA client, admin &amp; designer portal for projects, prototypes, milestones &amp; invoices.
              </p>
            </div>

            {linkError && (
              <div className="alert warn-alert" role="alert">
                {linkError}
              </div>
            )}

            <div className="view-switch auth-mode-switch">
              <button
                type="button"
                className={mode === 'password' ? 'switch-btn active' : 'switch-btn'}
                onClick={() => setMode('password')}
              >
                Password
              </button>
              <button
                type="button"
                className={mode === 'magic' ? 'switch-btn active' : 'switch-btn'}
                onClick={() => setMode('magic')}
              >
                Magic link
              </button>
            </div>

            {mode === 'password' ? (
              <form action={act} className="stack-form auth-form">
                <label>
                  Email
                  <input
                    name="email"
                    type="email"
                    placeholder="you@company.com"
                    required
                    autoComplete="username"
                  />
                </label>

                <label>
                  Password
                  <div className="input-group">
                    <input
                      name="password"
                      type={showPass ? 'text' : 'password'}
                      placeholder="••••••••"
                      required
                      autoComplete="current-password"
                    />
                    <button
                      type="button"
                      className="ghost sm"
                      onClick={() => setShowPass(v => !v)}
                      aria-label={showPass ? 'Hide password' : 'Show password'}
                    >
                      {showPass ? 'Hide' : 'Show'}
                    </button>
                  </div>
                </label>

                {err && <p className="err">{err}</p>}

                <button className="btn full auth-submit" disabled={pending}>
                  {pending ? 'Signing in...' : 'Sign in'}
                </button>
              </form>
            ) : (
              <form action={magicAct} className="stack-form auth-form">
                <p className="muted">
                  Receive a one-time secure sign-in link in your inbox — no password needed.
                </p>
                <label>
                  Email
                  <input
                    name="email"
                    type="email"
                    placeholder="you@company.com"
                    required
                    autoComplete="username"
                  />
                </label>
                {magicState?.error && <p className="err">{magicState.error}</p>}
                {magicState?.ok && <p className="ok-text">{magicState.message}</p>}
                <button className="btn full auth-submit" disabled={magicPending}>
                  {magicPending ? 'Sending link...' : 'Send sign-in link'}
                </button>
              </form>
            )}

            <p className="muted small-note auth-footnote">
              Protected access. Activity is logged for security.
            </p>
          </div>
        </div>

        {/* Right: Animated GrainGradient Shader Hero Panel (Logo Navy & Steel Blue) */}
        <div className="auth-right">
          <GrainGradient
            speed={1}
            noise={0.22}
            colorBack="#0b1a2e"
            colors={['#dbeafe', '#466e97', '#305e8c', '#1e3a5f']}
            className="auth-shader-canvas"
          />

          <div className="auth-right-content">
            <div className="auth-badge">XyvorA Studio Portal</div>
            <h2>
              Think fast,
              <br />
              Build faster
            </h2>
            <p className="auth-hero-sub">
              Track live project progress, approve milestones, preview prototypes securely,
              and manage billing in one place.
            </p>

            <div className="auth-feature-row">
              <span className="auth-glass-pill">Live Milestones</span>
              <span className="auth-glass-pill">Protected Previews</span>
              <span className="auth-glass-pill">GST Invoices &amp; UPI</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
