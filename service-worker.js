// JD Deutsch service worker
// استراتژی: صفحه، اسکریپت و استایل «اول شبکه» (تا آپدیت‌ها فوراً برسند، آفلاین از کش)؛ فونت و تصویر «اول کش».
// هر بار فایل‌ها عوض شد، عدد نسخه رو بالا ببر.
const CACHE_VERSION = 'jd-deutsch-v40ل';
const PRECACHE = [
  './',
  './index.html',
  './style/style2.css',
  './js/app.js',
  './json/Menschen-A1.2.json',
  './manifest.json',
  './fonts/Vazirmatn-Variable.woff2',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './icons/favicon.svg'
];
const NETWORK_TIMEOUT_MS = 4000;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_VERSION);
    await Promise.all(PRECACHE.map(url => cache.add(url).catch(() => { })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== CACHE_VERSION).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

async function networkFirst(request) {
  const cache = await caches.open(CACHE_VERSION);
  try {
    const network = fetch(request, { cache: 'no-cache' });
    const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), NETWORK_TIMEOUT_MS));
    const res = await Promise.race([network, timeout]);
    if (res && res.ok) cache.put(request, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(request, { ignoreSearch: true })
      || (request.mode === 'navigate' ? await cache.match('./index.html') : null);
    if (hit) return hit;
    throw err;
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE_VERSION);
  const hit = await cache.match(request, { ignoreSearch: true });
  if (hit) return hit;
  const res = await fetch(request);
  if (res && res.status === 200 && res.type === 'basic') cache.put(request, res.clone());
  return res;
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;            // درخواست‌های بیرونی (ویدیو، آدیو، JSON) دست‌نخورده
  if (req.headers.has('range')) return;                       // پخش صدا/ویدیو
  if (url.pathname === '/download-zip' || url.pathname.endsWith('.zip')) return;
  if (req.destination === 'audio' || req.destination === 'video') return;
  if (req.mode === 'navigate' || ['document', 'script', 'style', 'manifest'].includes(req.destination)) {
    event.respondWith(networkFirst(req));
  } else {
    event.respondWith(cacheFirst(req));
  }
});
