import type { Metadata, Viewport } from 'next'
import AppSplash from '../components/AppSplash'
import PwaRegister from '../components/PwaRegister'
import './globals.css'

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, '') || 'https://portal.xyvora.co.in'

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'XyvorA Portal | Client, Admin & Designer Portal',
    template: '%s | XyvorA Portal',
  },
  description:
    'Official XyvorA Portal for clients, admins, designers, and developers. Sign in to track live project progress, approve milestones, preview prototypes, manage CRM tasks, and view invoices.',
  applicationName: 'XyvorA Portal',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'XyvorA Portal',
  },
  keywords: [
    'XyvorA',
    'XyvorA Portal',
    'XyvorA Client Portal',
    'XyvorA Admin Portal',
    'XyvorA Designer Portal',
    'XyvorA Developer Portal',
    'XyvorA CRM',
    'portal.xyvora.co.in',
  ],
  alternates: {
    canonical: '/',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
    },
  },
  openGraph: {
    type: 'website',
    url: SITE_URL,
    siteName: 'XyvorA Portal',
    title: 'XyvorA Portal | Client, Admin & Designer Portal',
    description:
      'Sign in to the official XyvorA Client, Admin, Designer & Developer Portal for live project tracking, milestones, prototypes, and billing.',
    images: [{ url: '/logo.png', width: 286, height: 342, alt: 'XyvorA Logo' }],
  },
  twitter: {
    card: 'summary',
    title: 'XyvorA Portal | Client, Admin & Designer Portal',
    description:
      'Official XyvorA Client, Admin, Designer & Developer Portal for live project tracking and billing.',
    images: ['/logo.png'],
  },
  icons: {
    icon: '/icons/icon-192.png',
    apple: '/icons/icon-192.png',
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#1e3a5f',
}

const jsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebSite',
      name: 'XyvorA Portal',
      alternateName: [
        'XyvorA Client Portal',
        'XyvorA Admin Portal',
        'XyvorA Designer Portal',
        'XyvorA Developer Portal',
      ],
      url: SITE_URL,
    },
    {
      '@type': 'Organization',
      name: 'XyvorA',
      url: 'https://xyvora.co.in',
      logo: `${SITE_URL}/logo.png`,
    },
  ],
}

export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <AppSplash />
        <PwaRegister />
        {children}
      </body>
    </html>
  )
}
