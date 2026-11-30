/*
 * Three Keys service worker: installability only, no caching.
 *
 * Chrome offers "Install app" only when a service worker with a fetch
 * handler controls the page. This handler does nothing, so every request
 * goes to the network exactly as without a service worker. Registered from
 * components/InstallPrompt.jsx with scope /members.
 */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {
  // Intentionally empty: no respondWith(), so the browser fetches normally.
});
