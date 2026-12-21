'use client'

export default function AdminError({
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <div className="card" style={{ maxWidth: 480, margin: '2rem auto', textAlign: 'center' }}>
      <h2>Couldn&apos;t load this page</h2>
      <p className="muted">
        The server took too long or the connection dropped. Tap Retry to load it again.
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
          Reload
        </button>
      </div>
    </div>
  )
}
