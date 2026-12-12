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

import { dropRemoteImages } from '../src/utils.ts';

test('dropRemoteImages: bỏ ảnh trỏ tới http(s) cho bản offline, giữ ảnh nhúng data:', () => {
  const list = sanitizeObjects([
    { id: 'a', type: 'image', content: 'https://example.com/a.png' },
    { id: 'b', type: 'image', content: 'data:image/png;base64,AAAA' },
    { id: 'c', type: 'image', content: '//cdn.example.com/x.png' },
    { id: 'd', type: 'text', content: 'https://không-phải-ảnh' },
  ]);
  const r = dropRemoteImages(list);
  assert.equal(r[0].content, '');
  assert.equal(r[1].content, 'data:image/png;base64,AAAA');
  assert.equal(r[2].content, '');
  assert.equal(r[3].content, 'https://không-phải-ảnh'); // chữ thường giữ nguyên
  assert.equal(list[0].content, 'https://example.com/a.png'); // không sửa danh sách gốc
});

import { detectCoordinateMode, normalizeToCenterRelative, markCenterRelative } from '../src/utils.ts';

const O = (o: Record<string, unknown>) => sanitizeObjects([{ type: 'text', content: 'x', ...o }])[0];

test('tọa độ tâm: thiết kế mặc định/đối tượng người dùng thêm (không có cờ) KHÔNG bị dịch thêm nửa khổ tem khi mở lại', () => {
  // khổ 65x45: x,y là góc trên trái so với TÂM
  const objs = [O({ id: 'a', x: 0, y: -16, width: 59, height: 5 }), O({ id: 'b', type: 'barcode', x: -29.5, y: -11.5, width: 38, height: 18 }), O({ id: 'c', type: 'qrcode', x: 11.5, y: -11.5, width: 18, height: 18 })];
  assert.equal(detectCoordinateMode(objs, 65, 45), 'center');
  const r = normalizeToCenterRelative(objs, 65, 45);
  assert.deepEqual(r.map((o) => [o.x, o.y]), [[0, -16], [-29.5, -11.5], [11.5, -11.5]]);
  assert.ok(r.every((o) => o.isCenterRelative === true));
  // mở lại lần hai (đã có cờ) vẫn y nguyên
  assert.deepEqual(normalizeToCenterRelative(r, 65, 45).map((o) => [o.x, o.y]), [[0, -16], [-29.5, -11.5], [11.5, -11.5]]);
});

test('tọa độ tâm: danh sách lẫn đối tượng có cờ và không cờ (thiết kế lưu bởi bản cũ) vẫn là tọa độ tâm', () => {
  const objs = [O({ id: 'a', x: -20, y: -10, width: 10, height: 5, isCenterRelative: true }), O({ id: 'b', x: 5, y: 8, width: 10, height: 5 })];
  assert.equal(detectCoordinateMode(objs, 65, 45), 'center');
  assert.deepEqual(normalizeToCenterRelative(objs, 65, 45).map((o) => [o.x, o.y]), [[-20, -10], [5, 8]]);
});

test('tọa độ góc trên trái (tệp rất cũ, không cờ): đổi về tọa độ tâm đúng một lần', () => {
  const objs = [O({ id: 'a', x: 3, y: 2, width: 59, height: 5 }), O({ id: 'b', x: 3, y: 10, width: 30, height: 20 })];
  assert.equal(detectCoordinateMode(objs, 65, 45), 'topleft');
  const r = normalizeToCenterRelative(objs, 65, 45);
  assert.deepEqual(r.map((o) => [o.x, o.y]), [[-29.5, -20.5], [-29.5, -12.5]]);
  assert.deepEqual(normalizeToCenterRelative(r, 65, 45).map((o) => [o.x, o.y]), [[-29.5, -20.5], [-29.5, -12.5]]);
});

test('markCenterRelative gắn cờ cho mọi đối tượng và không sửa danh sách gốc', () => {
  const src = [O({ id: 'a' }), O({ id: 'b', isCenterRelative: true })];
  const r = markCenterRelative(src);
  assert.ok(r.every((o) => o.isCenterRelative === true));
  assert.equal(src[0].isCenterRelative, undefined);
});
