'use client'
import { useActionState, useState } from 'react'
import { login } from '../app/actions'

export default function LoginForm() {
  const [err, act, pending] = useActionState(login, null)
  const [showPass, setShowPass] = useState(false)

  return (
    <main className="center">
      <div className="login-brand">
        <img src="/logo.svg" alt="XyvorA" className="logo" />
        <p className="muted">Secure Freelance Client Portal</p>
      </div>
      <form action={act} className="card login">
        <h1>Sign in</h1>
        <p className="muted">Enter the email and password provided by XyvorA.</p>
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
          {pending ? 'Signing in…' : 'Sign in'}
        </button>
        <p className="muted small-note">
          Invite-only portal. Accounts cannot be self-registered.
        </p>
      </form>
    </main>
  )
}
