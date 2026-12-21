import LogoLoader from '../../components/LogoLoader'
import SlowLoadNotice from '../../components/SlowLoadNotice'

export default function AdminLoading() {
  return (
    <div className="loading-shell" aria-busy="true" aria-label="Loading page">
      <LogoLoader />
      <SlowLoadNotice />
    </div>
  )
}
