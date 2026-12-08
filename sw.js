// App shell cache: network first so updates show up, cache as offline fallback.
const CACHE = "goldrabbit-v3.69";
const FONTS = "goldrabbit-fonts";
const SHELL = ["./", "index.html", "manifest.json", "icon-180.png", "icon-192.png", "icon-512.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== FONTS).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  // Google Fonts: served from the cache once seen (they never change), so offline starts keep the right fonts
  if (u.host === "fonts.googleapis.com" || u.host === "fonts.gstatic.com") {
    e.respondWith(caches.open(FONTS).then(c => c.match(e.request).then(hit => hit || fetch(e.request).then(r => { if (r.ok || r.type === "opaque") c.put(e.request, r.clone()); return r; }))));
    return;
  }
  if (u.origin !== location.origin) return;
  const net = fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; });
  // opening the app on a weak connection: after 4 seconds show the saved copy instead of a blank screen
  if (e.request.mode === "navigate") {
    e.respondWith(new Promise(res => {
      let done = false; const fall = () => caches.match(e.request).then(h => h || caches.match("index.html")).then(h => { if (h && !done) { done = true; res(h); } });
      const t = setTimeout(fall, 4000);
      net.then(r => { clearTimeout(t); if (!done) { done = true; res(r); } }).catch(() => { clearTimeout(t); fall().then(() => { if (!done) { done = true; res(Response.error()); } }); });
    }));
    return;
  }
  e.respondWith(net.catch(() => caches.match(e.request)));
});
self.addEventListener("notificationclick", e => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(l => l.length ? l[0].focus() : self.clients.openWindow("./"))); });
