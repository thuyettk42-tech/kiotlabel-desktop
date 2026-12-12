/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Đăng ký service worker để KiotLabel web dùng được khi mất mạng (D120). Bản offline desktop (.exe) KHÔNG đăng ký:
// nó đã chạy trọn vẹn không cần mạng, và máy chủ cục bộ của nó không cần bộ nhớ đệm trình duyệt.

/** Có nên đăng ký không (hàm thuần để test): trình duyệt hỗ trợ, bản build thật, kết nối an toàn, không phải trình duyệt tự động (trừ khi ép bằng ?pwa=1). */
export function shouldRegisterServiceWorker(env: {
  hasServiceWorker: boolean;
  isProd: boolean;
  protocol: string;
  hostname: string;
  webdriver: boolean;
  search: string;
}): boolean {
  if (!env.hasServiceWorker || !env.isProd) return false;
  const secure = env.protocol === 'https:' || env.hostname === 'localhost' || env.hostname === '127.0.0.1' || env.hostname === '[::1]';
  if (!secure) return false;
  const forced = /(?:^|[?&])pwa=1(?:&|$)/.test(env.search);
  if (env.webdriver && !forced) return false;
  return true;
}

export function registerOfflineSupport(): void {
  try {
    const ok = shouldRegisterServiceWorker({
      hasServiceWorker: typeof navigator !== 'undefined' && 'serviceWorker' in navigator,
      isProd: !!(import.meta as any).env?.PROD,
      protocol: location.protocol,
      hostname: location.hostname,
      webdriver: !!(navigator as any).webdriver,
      search: location.search,
    });
    if (!ok) return;
    // sw.js nằm cạnh index.html (../ so với thư mục assets chứa gói này), nên phạm vi luôn là thư mục của KiotLabel
    // dù trang được mở ở /intem, /intem/ hay /intem/index.html. Ghép chuỗi để Vite không coi là tài nguyên cần đóng gói.
    const swUrl = new URL(['..', 'sw.js'].join('/'), import.meta.url);
    const register = () => {
      navigator.serviceWorker.register(swUrl, { scope: new URL('./', swUrl).href }).catch(() => { /* không ảnh hưởng việc dùng */ });
    };
    // Đăng ký sau khi trang tải xong để việc giữ sẵn tệp không tranh băng thông lúc mở; sự kiện load có thể đã qua rồi
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register, { once: true });
  } catch {
    /* môi trường lạ: bỏ qua */
  }
}
