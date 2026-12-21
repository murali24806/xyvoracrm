import LogoLoader from '../components/LogoLoader'
import SlowLoadNotice from '../components/SlowLoadNotice'

export default function RootLoading() {
  return (
    <div className="portal-drawer-shell">
      <div className="portal-body full">
        <LogoLoader label="Opening XyvorA..." />
        <div className="skeleton skeleton-header" />
        <div className="kpi-grid">
          <div className="skeleton skeleton-kpi" />
          <div className="skeleton skeleton-kpi" />
          <div className="skeleton skeleton-kpi" />
          <div className="skeleton skeleton-kpi" />
        </div>
        <div className="skeleton skeleton-card" />
        <SlowLoadNotice />
      </div>
    </div>
  )
}
