type BrandLogoProps = {
  size?: 'sm' | 'md'
}

/** Displays the transparent XyvorA mark paired with the XyvorA wordmark. */
export default function BrandLogo({ size = 'md' }: BrandLogoProps) {
  return (
    <div className={size === 'sm' ? 'brand-lockup sm' : 'brand-lockup'}>
      <img src="/logo.png" alt="XyvorA logo" className="brand-mark" />
      <span className="brand-wordmark">XyvorA</span>
    </div>
  )
}
