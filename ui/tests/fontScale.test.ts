import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

// Bộ tiêu chuẩn cỡ chữ giao diện (D99): chỉ dùng lớp kl-t-<cấp>, không dùng text-[..px] / text-xs...
const SRC = path.resolve(import.meta.dirname, '..', 'src');
const CSS = fs.readFileSync(path.join(SRC, 'index.css'), 'utf8');
const ALLOWED_SIZES = [10, 11, 12, 13, 14, 15, 16];
// Tiêu đề màn hình lỗi/logo dùng cỡ riêng (không thuộc nhóm chữ giao diện thao tác)
const EXEMPT = new Set(['App.tsx', 'ErrorBoundary.tsx']);

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(dir, e.name)) : /\.tsx$/.test(e.name) ? [path.join(dir, e.name)] : []);
}

test('giao diện không dùng cỡ chữ Tailwind rời rạc (text-[..px], text-xs/sm/base)', () => {
  const bad: string[] = [];
  for (const f of walk(SRC)) {
    const lines = fs.readFileSync(f, 'utf8').split('\n');
    lines.forEach((line, i) => {
      if (EXEMPT.has(path.basename(f)) && /<h1\b/.test(line)) return;
      const m = line.match(/(?:^|[\s"'`])(?:(?:sm|md|lg|xl):)?text-(?:\[[0-9.]+px\]|xs|sm|base|lg|xl|2xl|3xl)(?![\w-])/g);
      if (m) bad.push(`${path.relative(SRC, f)}:${i + 1} ${m.join(' ').trim()}`);
    });
  }
  assert.deepEqual(bad, [], 'Dùng lớp kl-t-<cấp> thay cho:\n' + bad.slice(0, 20).join('\n'));
});

test('mọi lớp kl-t-* đang dùng đều được định nghĩa trong index.css', () => {
  const used = new Set<string>();
  for (const f of walk(SRC)) {
    for (const m of fs.readFileSync(f, 'utf8').matchAll(/kl-t-([a-z-]+)/g)) used.add(m[1]);
  }
  assert.ok(used.size >= 8, 'phải có đủ các cấp chữ');
  const missing = [...used].filter((u) => !new RegExp(`\\.kl-t-${u}\\s*\\{`).test(CSS));
  assert.deepEqual(missing, []);
});

test('các biến cỡ chữ chỉ nhận giá trị trong thang tiêu chuẩn 10/11/12/13/14/15/16 px', () => {
  const vars = [...CSS.matchAll(/--kl-fs-[a-z-]+:\s*([0-9.]+)px/g)].map((m) => Number(m[1]));
  assert.ok(vars.length >= 9);
  for (const v of vars) assert.ok(ALLOWED_SIZES.includes(v), `cỡ ${v}px ngoài thang chuẩn`);
});
