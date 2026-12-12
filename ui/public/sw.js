// Service worker của KiotLabel (web): giúp mở và dùng ứng dụng khi mất mạng sau lần tải đầu tiên.
// Số phiên bản và danh sách tệp giữ sẵn (hai chỗ giữ chỗ ở hai dòng const bên dưới) được điền lúc build bởi vite.config.ts (plugin kiotlabel-pwa-precache).
// Chỉ xử lý các yêu cầu GET cùng nguồn nằm trong phạm vi /intem/; mọi yêu cầu khác (API, Gemini, Google...) đi thẳng ra mạng.
const VERSION = '__CACHE_VERSION__';
const CACHE = 'kiotlabel-' + VERSION;
const PRECACHE = __PRECACHE_LIST__;
const SCOPE = self.registration.scope; // vd. https://host/intem/
const INDEX = new URL('index.html', SCOPE).href;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Mỗi tệp tải riêng: một tệp lỗi không làm hỏng cả lần cài; tệp thiếu sẽ được bổ sung khi dùng lần đầu
    await Promise.all(PRECACHE.map(async (p) => {
      try {
        const url = new URL(p, SCOPE).href;
        const res = await fetch(new Request(url, { cache: 'reload' }));
        if (res.ok) await cache.put(url, res);
      } catch (e) { /* bỏ qua */ }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('kiotlabel-') && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

const withTimeout = (p, ms) => new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error('timeout')), ms);
  p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
});

// Mở bộ nhớ đệm của phiên bản này NẾU còn tồn tại. Khi bản mới kích hoạt và xóa bộ nhớ đệm cũ, bản service worker cũ có thể còn
// xử lý vài yêu cầu cuối: dùng caches.open thẳng sẽ TẠO LẠI bộ nhớ đệm cũ (rác); ở đây thì đi thẳng ra mạng.
async function openCurrent() {
  return (await caches.has(CACHE)) ? caches.open(CACHE) : null;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(SCOPE)) return;
  // Không bao giờ giữ bản của chính service worker
  if (url.pathname.endsWith('/sw.js')) return;

  if (req.mode === 'navigate') {
    // Trang: ưu tiên mạng (để nhận bản mới khi có mạng), quá 4 giây hoặc mất mạng thì dùng bản đã giữ
    event.respondWith((async () => {
      const cache = await openCurrent();
      try {
        const res = await withTimeout(fetch(req), 4000);
        if (res.ok && cache) cache.put(INDEX, res.clone());
        return res;
      } catch (e) {
        return (cache && (await cache.match(INDEX))) || Response.error();
      }
    })());
    return;
  }

  // Tệp tĩnh (tên có mã băm, phông chữ, biểu tượng): ưu tiên bản đã giữ, thiếu thì tải rồi giữ lại
  event.respondWith((async () => {
    const cache = await openCurrent();
    const hit = cache ? await cache.match(req) : undefined;
    if (hit) return hit;
    const res = await fetch(req);
    if (res.ok && cache) cache.put(req, res.clone());
    return res;
  })());
});
