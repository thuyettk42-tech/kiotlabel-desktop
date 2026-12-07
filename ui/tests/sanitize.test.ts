import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeObjects, sanitizeLabelConfig, anchorMultipliers } from '../src/utils.ts';

test('sanitizeObjects: bỏ phần tử không phải đối tượng, ép content thành chuỗi, số đo hữu hạn', () => {
  const r = sanitizeObjects([null, 5, [], { type: 'text' }, { id: 'b', type: 'barcode', x: 'q', width: '12.5', height: null, content: 5 }]);
  assert.equal(r.length, 2);
  assert.ok(typeof r[0].id === 'string' && r[0].id.length > 0);
  assert.equal(r[0].content, '');
  assert.equal(r[1].content, '5');
  assert.equal(r[1].width, 12.5);
  // Số đo không đọc được lấy mặc định (không bỏ trống) để không sinh NaN ở các phép tính phía sau
  assert.equal(r[1].x, 0);
  assert.equal(r[1].height, 10);
  assert.equal('angle' in r[1], false);
  assert.deepEqual(sanitizeObjects(undefined), []);
  assert.deepEqual(sanitizeObjects('x'), []);
});

test('sanitizeLabelConfig: giá trị lạ về mặc định hoặc kẹp 1..1000', () => {
  assert.deepEqual(sanitizeLabelConfig({ width: 'x', height: -5 }), { width: 65, height: 1 });
  assert.equal(sanitizeLabelConfig({ width: 1e9, height: 50 }).width, 1000);
  assert.equal(sanitizeLabelConfig({ width: 7, height: 31, name: 'Tomy' }).width, 7);
  assert.equal(sanitizeLabelConfig({ name: 'n' } as any).height, 45);
});

test('anchorMultipliers: đủ 9 điểm neo', () => {
  const t: Record<string, [number, number]> = {
    'top-left': [0, 0], 'top-center': [0.5, 0], 'top-right': [1, 0],
    'center-left': [0, 0.5], center: [0.5, 0.5], 'center-right': [1, 0.5],
    'bottom-left': [0, 1], 'bottom-center': [0.5, 1], 'bottom-right': [1, 1],
  };
  for (const [k, [mx, my]] of Object.entries(t)) assert.deepEqual(anchorMultipliers(k), { mx, my }, k);
});

test('sanitizeObjects: loại lạ bị bỏ, id trùng được đổi, không còn giá trị NaN', () => {
  const r = sanitizeObjects([
    { id: 'a', type: 'text', content: 'x' },
    { id: 'a', type: 'qrcode', content: 'y' },       // trùng id
    { id: 'c', type: 'virus', content: 'z' },        // loại lạ
    { id: 'd', type: 'shape', x: NaN, y: Infinity, width: '5', height: {} },
  ]);
  assert.deepEqual(r.map((o) => o.type), ['text', 'qrcode', 'shape']);
  assert.equal(new Set(r.map((o) => o.id)).size, 3, 'id phải duy nhất');
  for (const o of r) for (const k of ['x', 'y', 'width', 'height'] as const) assert.ok(Number.isFinite(o[k]), `${o.id}.${k}`);
  assert.equal(r[2].width, 5);
});
