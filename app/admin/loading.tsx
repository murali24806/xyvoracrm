import SlowLoadNotice from '../../components/SlowLoadNotice'

export default function AdminLoading() {
  return (
    <div className="loading-shell" aria-busy="true" aria-label="Loading page">
      <div className="skeleton skeleton-title" />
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
