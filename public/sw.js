const CACHE_NAME = 'job-centre-v1';
const ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/vite.svg'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);

  // Skip non-GET requests
  if (e.request.method !== 'GET') {
    return;
  }

  // Never intercept requests to /api/, /st/, or any localhost:5173 Vite internal paths
  if (
    url.pathname.startsWith('/api') ||
    url.pathname.startsWith('/st') ||
    url.hostname.includes('lemma.work') ||
    url.pathname.includes('/@vite/') ||
    url.pathname.includes('/@react-refresh') ||
    url.pathname.includes('/@id/') ||
    url.pathname.includes('/@fs/') ||
    url.pathname.endsWith('.ts') ||
    url.pathname.endsWith('.tsx')
  ) {
    return;
  }

  // ONLY intercept navigation requests and cache static app assets
  const isAsset = ASSETS.includes(url.pathname);
  const isNav = e.request.mode === 'navigate';

  if (isAsset || isNav) {
    e.respondWith(
      caches.match(e.request).then((res) => res || fetch(e.request))
    );
  }
});
