import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildTargets, computeSnap, findAlignedGuides, movingBounds } from '../src/utils/smartGuides.ts';
import type { LabelObject } from '../src/types.ts';

const mk = (id: string, x: number, y: number, w: number, h: number): LabelObject =>
  ({ id, type: 'shape', x, y, width: w, height: h, angle: 0, content: '' } as unknown as LabelObject);
const W = 60, H = 40;

test('hút vào tâm tem theo chiều ngang khi gần tâm', () => {
  // khung rộng 10: góc trái-trên ở x=-5 (so với tâm) là đúng tâm; đặt lệch 0.8mm
  const a = mk('a', -4.2, -20, 10, 10);
  const t = buildTargets([a], ['a'], W, H);
  const mb = movingBounds([a], [{ id: 'a', x: -4.2, y: -20 }], W, H)!;
  const r = computeSnap(mb, t, 1.5);
  assert.ok(Math.abs(r.dx - -0.8) < 1e-9);
  assert.ok(r.guides.v.some(v => Math.abs(v - 30) < 1e-9));
});

test('không hút khi xa hơn ngưỡng', () => {
  const a = mk('a', 3, 3, 10, 10);
  const t = buildTargets([a], ['a'], W, H);
  const mb = movingBounds([a], [{ id: 'a', x: 3, y: 3 }], W, H)!;
  const r = computeSnap(mb, t, 0.5);
  assert.equal(r.dx, 0);
  assert.deepEqual(r.guides.v, []);
});

test('hút theo mép của đối tượng khác và trả về đường gióng', () => {
  const a = mk('a', -20, -10, 10, 5); // trái=10, trên=10
  const b = mk('b', 5, 0, 12, 8); // trái=35, trên=20
  const t = buildTargets([a, b], ['a'], W, H);
  const mb = movingBounds([a], [{ id: 'a', x: 4.6, y: -9.7 }], W, H)!; // trái=34.6, trên=10.3
  const r = computeSnap(mb, t, 1);
  assert.ok(Math.abs(r.dx - 0.4) < 1e-9);
  assert.ok(r.guides.v.some(v => Math.abs(v - 35) < 1e-9));
});

test('findAlignedGuides chỉ báo khi trùng đúng', () => {
  const a = mk('a', -5, -5, 10, 10); // đúng tâm cả hai chiều
  const t = buildTargets([a], ['a'], W, H);
  const mb = movingBounds([a], [{ id: 'a', x: -5, y: -5 }], W, H)!;
  const g = findAlignedGuides(mb, t);
  assert.ok(g.v.some(v => Math.abs(v - 30) < 1e-9));
  assert.ok(g.h.some(v => Math.abs(v - 20) < 1e-9));
  const mb2 = movingBounds([a], [{ id: 'a', x: -4, y: -5 }], W, H)!;
  assert.deepEqual(findAlignedGuides(mb2, t).v, []);
});
