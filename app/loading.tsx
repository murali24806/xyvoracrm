import LogoLoader from '../components/LogoLoader'
import SlowLoadNotice from '../components/SlowLoadNotice'

export default function RootLoading() {
  return (
    <div className="portal-drawer-shell">
      <div className="portal-body full">
        <LogoLoader />
        <SlowLoadNotice />
      </div>
    </div>
  )
}
