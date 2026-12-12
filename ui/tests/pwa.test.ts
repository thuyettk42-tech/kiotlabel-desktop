import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { shouldRegisterServiceWorker } from '../src/utils/pwa.ts';

const base = { hasServiceWorker: true, isProd: true, protocol: 'https:', hostname: 'hub.example.com', webdriver: false, search: '' };

test('shouldRegisterServiceWorker: chỉ đăng ký với bản build thật, kết nối an toàn, trình duyệt có hỗ trợ', () => {
  assert.equal(shouldRegisterServiceWorker(base), true);
  assert.equal(shouldRegisterServiceWorker({ ...base, hasServiceWorker: false }), false);
  assert.equal(shouldRegisterServiceWorker({ ...base, isProd: false }), false, 'chế độ dev không đăng ký');
  assert.equal(shouldRegisterServiceWorker({ ...base, protocol: 'http:', hostname: 'hub.example.com' }), false, 'http thường không đăng ký');
  for (const h of ['localhost', '127.0.0.1', '[::1]']) assert.equal(shouldRegisterServiceWorker({ ...base, protocol: 'http:', hostname: h }), true, h);
});

test('shouldRegisterServiceWorker: trình duyệt tự động không đăng ký trừ khi ép bằng ?pwa=1', () => {
  assert.equal(shouldRegisterServiceWorker({ ...base, webdriver: true }), false);
  assert.equal(shouldRegisterServiceWorker({ ...base, webdriver: true, search: '?pwa=1' }), true);
  assert.equal(shouldRegisterServiceWorker({ ...base, webdriver: true, search: '?a=1&pwa=1' }), true);
  assert.equal(shouldRegisterServiceWorker({ ...base, webdriver: true, search: '?pwa=10' }), false);
});

test('public/sw.js: có đủ giữ chỗ để plugin điền, không giữ bản của chính nó, không đụng yêu cầu ngoài phạm vi', () => {
  const sw = fs.readFileSync(path.resolve(import.meta.dirname, '..', 'public', 'sw.js'), 'utf8');
  assert.ok(sw.includes("const VERSION = '__CACHE_VERSION__';"));
  assert.ok(sw.includes('const PRECACHE = __PRECACHE_LIST__;'));
  assert.ok(sw.includes("req.method !== 'GET'"));
  assert.ok(sw.includes('url.origin !== self.location.origin'));
  assert.ok(sw.includes("endsWith('/sw.js')"));
  assert.ok(sw.includes('caches.has(CACHE)'), 'không được tạo lại bộ nhớ đệm cũ đã bị xóa');
  assert.ok(!/caches\.open\(CACHE\)\s*;\s*\n\s*(const hit|try)/.test(sw), 'đường phục vụ phải dùng openCurrent, không mở thẳng bộ nhớ đệm');
});

test('manifest.webmanifest: hợp lệ và có biểu tượng thật', () => {
  const dir = path.resolve(import.meta.dirname, '..', 'public');
  const m = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.webmanifest'), 'utf8'));
  assert.equal(m.display, 'standalone');
  assert.ok(m.name && m.short_name && m.start_url && m.scope);
  for (const ic of m.icons) assert.ok(fs.existsSync(path.join(dir, ic.src)), ic.src);
  assert.ok(m.icons.some((i: any) => i.sizes === '192x192') && m.icons.some((i: any) => i.sizes === '512x512'));
});
