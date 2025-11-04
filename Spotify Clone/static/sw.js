const CACHE_NAME = 'lets-nacho-cache-v1';
const ASSETS = [
  '/',
  '/static/style.css',
  '/static/script.js',
  '/assets/play.svg',
  '/assets/pause.svg',
  '/assets/logo.png'
];

self.addEventListener('install', (ev) => {
  ev.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (ev) => {
  ev.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (ev) => {
  ev.respondWith(
    caches.match(ev.request).then(r => r || fetch(ev.request).catch(()=>caches.match('/')))
  );
});
