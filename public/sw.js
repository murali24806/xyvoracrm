// Fast, secure Service Worker for XyvorA Portal PWA.
// - Caches immutable hashed Next.js static assets (/_next/static/*) & app icons for fast repeat launches.
// - Never caches authenticated HTML, API, invoice, or dashboard data.

const STATIC_CACHE = 'xyvora-static-v2'
const OFFLINE_CACHE = 'xyvora-offline-v2'
const OFFLINE_ASSETS = ['/offline.html', '/icons/icon-192.png', '/logo.png']

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(OFFLINE_CACHE).then((cache) => cache.addAll(OFFLINE_ASSETS)).catch(() => {})
  )
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== STATIC_CACHE && k !== OFFLINE_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  // Cache-first for immutable hashed Next.js JS/CSS chunks & static brand icons
  if (
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname === '/logo.png'
  ) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const hit = await cache.match(request)
        if (hit) return hit
        const res = await fetch(request)
        if (res.ok) cache.put(request, res.clone())
        return res
      })
    )
    return
  }

  // Network-first for page navigations with safe offline fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => {
        const cached = await caches.match('/offline.html')
        return cached || Response.error()
      })
    )
  }
})
