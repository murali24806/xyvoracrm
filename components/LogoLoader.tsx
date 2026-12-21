export default function LogoLoader({ label = 'Loading...' }: { label?: string }) {
  return (
    <div className="logo-loader" role="status" aria-live="polite">
      <div className="logo-loader-badge">
        <img src="/icons/icon-192.png" alt="XyvorA" />
        <span className="logo-loader-ring" aria-hidden="true" />
      </div>
      <span className="logo-loader-text">{label}</span>
    </div>
  )
}
