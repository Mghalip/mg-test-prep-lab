const cacheName = 'mg-html-reader-v2';
const urls = ['./','./library.js','./180.png','./192.png','./512.png','./app.webmanifest']
  .map(path => new URL(path, self.registration.scope).href);
self.addEventListener('install', event => event.waitUntil(
  caches.open(cacheName).then(cache => cache.addAll(urls)).then(() => self.skipWaiting())
));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || !urls.includes(req.url)) return;
  event.respondWith(fetch(req).then(res => {
    if (!res.ok) throw Error();
    return res;
  }).catch(() => caches.open(cacheName).then(cache => cache.match(req))));
});
