/*
 * Minimal service worker.
 *
 * It exists so the site qualifies as an installable app. It deliberately caches
 * nothing: this is a live order board, and a stale cache would show old bills.
 * Every request goes straight to the network as usual.
 */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {
  /* passthrough — the browser handles the request normally */
});
