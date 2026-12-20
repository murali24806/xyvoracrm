// Minimal safe Service Worker for XyvorA Portal PWA installability.
// Never caches private authenticated HTML, API, invoice, or dashboard data.

self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

self.addEventListener('fetch', (event) => {
  // Network-only passthrough to guarantee fresh & private data
  if (event.request.method !== 'GET') return
  return
})
