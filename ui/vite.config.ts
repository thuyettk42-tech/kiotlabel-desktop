import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import {defineConfig, type Plugin} from 'vite';

// Sau khi build: điền danh sách tệp cần giữ sẵn và số phiên bản vào dist/sw.js (xem public/sw.js).
// Số phiên bản là mã băm của danh sách (đường dẫn + kích thước) nên mỗi bản triển khai mới có bộ nhớ đệm riêng và bản cũ tự bị xóa.
function pwaPrecache(): Plugin {
  return {
    name: 'kiotlabel-pwa-precache',
    apply: 'build',
    closeBundle() {
      const dist = path.resolve(__dirname, 'dist');
      const swPath = path.join(dist, 'sw.js');
      if (!fs.existsSync(swPath)) return;
      const files: string[] = [];
      const walk = (dir: string) => {
        for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
          const p = path.join(dir, e.name);
          if (e.isDirectory()) walk(p);
          else {
            const rel = path.relative(dist, p).split(path.sep).join('/');
            if (rel !== 'sw.js' && !rel.endsWith('.map')) files.push(rel);
          }
        }
      };
      walk(dist);
      files.sort();
      const hash = crypto.createHash('sha1');
      for (const f of files) hash.update(f + ':' + fs.statSync(path.join(dist, f)).size + ';');
      const version = hash.digest('hex').slice(0, 10);
      const src = fs.readFileSync(swPath, 'utf8')
        .replace("const VERSION = '__CACHE_VERSION__';", `const VERSION = '${version}';`)
        .replace('const PRECACHE = __PRECACHE_LIST__;', `const PRECACHE = ${JSON.stringify(files)};`);
      if (src.includes('__CACHE_VERSION__') || src.includes('__PRECACHE_LIST__')) throw new Error('sw.js: chưa điền hết giữ chỗ phiên bản/danh sách tệp');
      fs.writeFileSync(swPath, src);
    },
  };
}

export default defineConfig(() => {
  return {
    base: './',
    plugins: [react(), tailwindcss(), pwaPrecache()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      target: 'es2020',
      minify: 'esbuild' as const,
      cssMinify: true,
      reportCompressedSize: false,
      chunkSizeWarningLimit: 2000,
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
