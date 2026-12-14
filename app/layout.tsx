import type { Viewport } from 'next'
import './globals.css'

export const metadata = {
  title: 'XyvorA Client Portal',
  robots: 'noindex,nofollow',
  icons: {
    icon: '/logo.png',
    apple: '/logo.png',
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
}

export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
