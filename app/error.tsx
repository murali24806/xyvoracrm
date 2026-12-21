'use client'

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <div className="portal-drawer-shell">
      <div className="portal-body full">
        <div className="card" style={{ maxWidth: 480, margin: '4rem auto', textAlign: 'center' }}>
          <h2>Couldn&apos;t load XyvorA Portal</h2>
          <p className="muted">
            Something interrupted the connection. Please check your internet and try again.
          </p>
          <div className="row compact" style={{ justifyContent: 'center' }}>
            <button type="button" className="btn sm" onClick={() => reset()}>
              Retry
            </button>
            <button
              type="button"
              className="ghost sm"
              onClick={() => window.location.reload()}
            >
              Reload app
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
