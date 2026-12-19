'use client'
import { useActionState, useState } from 'react'
import { login, requestMagicLink, type ActionState } from '../app/actions'
import BrandLogo from './BrandLogo'

export default function LoginForm() {
  const [mode, setMode] = useState<'password' | 'magic'>('password')
  const [err, act, pending] = useActionState(login, null)
  const [magicState, magicAct, magicPending] = useActionState<ActionState, FormData>(
    requestMagicLink,
    null
  )
  const [showPass, setShowPass] = useState(false)

  return (
    <main className="center">
      <div className="login-brand">
        <BrandLogo />
        <p className="muted">Secure Client Portal &amp; Agency Workspace</p>
      </div>

      <div className="card login">
        <div className="row">
          <h1>Sign in</h1>
          <div className="view-switch">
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
        </div>

        {mode === 'password' ? (
          <form action={act} className="stack-form">
            <p className="muted">Enter your XyvorA portal credentials.</p>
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
            <button className="btn full" disabled={pending}>
              {pending ? 'Signing in...' : 'Sign in'}
            </button>
          </form>
        ) : (
          <form action={magicAct} className="stack-form">
            <p className="muted">
              Receive a one-time secure sign-in link in your inbox—no password needed.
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
            <button className="btn full" disabled={magicPending}>
              {magicPending ? 'Sending link...' : 'Send sign-in link'}
            </button>
          </form>
        )}

        <p className="muted small-note">Protected access. Activity is logged for security.</p>
      </div>
    </main>
  )
}
