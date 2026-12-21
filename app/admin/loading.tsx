import LogoLoader from '../../components/LogoLoader'
import SlowLoadNotice from '../../components/SlowLoadNotice'

export default function AdminLoading() {
  return (
    <div className="loading-shell" aria-busy="true" aria-label="Loading page">
      <LogoLoader label="Loading page..." />
      <div className="kpi-grid">
        <div className="skeleton skeleton-kpi" />
        <div className="skeleton skeleton-kpi" />
        <div className="skeleton skeleton-kpi" />
        <div className="skeleton skeleton-kpi" />
      </div>
      <div className="skeleton skeleton-card" />
      <SlowLoadNotice />
    </div>
  )
}
