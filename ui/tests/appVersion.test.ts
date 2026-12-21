import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { APP_VERSION } from '../src/appVersion';

test('APP_VERSION: dạng x.y.z, x.y trùng tiêu đề index.html (bản desktop kiểm điều này), và được dùng ở huy hiệu và chân bảng thiết kế', () => {
  assert.match(APP_VERSION, /^\d+\.\d+\.\d+$/);
  const title = (fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8').match(/<title>\s*KiotLabel V(\d+\.\d+)/) || [])[1];
  assert.equal(APP_VERSION.split('.').slice(0, 2).join('.'), title, 'x.y của APP_VERSION phải trùng <title> của index.html');
  const app = fs.readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  assert.ok(/Web V\{APP_VERSION\}/.test(app), 'huy hiệu đầu trang dùng APP_VERSION');
  assert.ok(/v: "V" \+ APP_VERSION/.test(app), 'chân bảng thiết kế dùng APP_VERSION');
  assert.ok(!/Web V3\.6</.test(app), 'không còn số phiên bản gõ cứng');
});
