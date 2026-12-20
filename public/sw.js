// Secure Service Worker for XyvorA Portal PWA.
// Caches ONLY the public offline fallback page & app icon.
// Never caches authenticated HTML, API, invoice, or dashboard data.

const CACHE_NAME = 'xyvora-offline-v1'
const OFFLINE_ASSETS = ['/offline.html', '/icons/icon-192.png']

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(OFFLINE_ASSETS)).catch(() => {})
  )
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return

  // Network-first for page navigations with safe offline fallback page
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request).catch(async () => {
        const cached = await caches.match('/offline.html')
        return cached || Response.error()
      })
    )
    return
  }

  // Only serve the cached offline icon when offline
  if (event.request.url.endsWith('/icons/icon-192.png')) {
    event.respondWith(
      fetch(event.request).catch(() => caches.match('/icons/icon-192.png'))
    )
  }
})
