/*
 * The worker that ends the offline worker (docs/design/offline-day.md,
 * "Development and the prototype"): served as `/sw.js` by `pnpm dev` and by
 * prototype builds, where the app must never be answered from a cache (and
 * where the mock server is itself a service worker). A browser that met a
 * real build on the same address checks `/sw.js` on its next navigation, gets
 * this, and is clean one reload later. Shipped by a real build it is also the
 * way back: it takes the offline worker off every device.
 */

/* The worker's own global, which the type library offers only as a cast. */
const worker = self as unknown as ServiceWorkerGlobalScope

worker.addEventListener('install', (event) => {
  event.waitUntil(worker.skipWaiting())
})

worker.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith('offline:')) await caches.delete(name)
      }
      await worker.registration.unregister()
      /* The pages it answered load again, from the server this time. */
      for (const client of await worker.clients.matchAll({ type: 'window' })) {
        await client.navigate(client.url).catch(() => undefined)
      }
    })(),
  )
})
