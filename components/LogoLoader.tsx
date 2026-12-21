export default function LogoLoader() {
  return (
    <div className="logo-loader-center" role="status" aria-label="Loading">
      <div className="logo-loader-stage">
        <span className="logo-loader-aura" aria-hidden="true" />
        <span className="logo-loader-ring r1" aria-hidden="true" />
        <span className="logo-loader-ring r2" aria-hidden="true" />
        <div className="logo-loader-badge">
          <img src="/icons/icon-192.png" alt="XyvorA" />
        </div>
      </div>
      <div className="logo-loader-bar" aria-hidden="true">
        <i />
      </div>
    </div>
  )
}
