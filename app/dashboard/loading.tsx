import SlowLoadNotice from '../../components/SlowLoadNotice'

export default function DashboardLoading() {
  return (
    <div className="portal-drawer-shell">
      <div className="portal-body full">
        <div className="skeleton skeleton-header" />
        <div className="skeleton skeleton-title" />
        <div className="skeleton skeleton-banner" />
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
