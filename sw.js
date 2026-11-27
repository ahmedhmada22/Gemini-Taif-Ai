const CACHE_NAME = 'taif-ai-v0.1.1-flat';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './themes.css',
  './main.css',
  './app.js',
  './ui.js',
  './storage.js',
  './conversations.js',
  './messages.js',
  './memory.js',
  './persona.js',
  './roleplay.js',
  './providers.js',
  './icon.svg'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request).then((cached) => cached || fetch(e.request))
  );
});
