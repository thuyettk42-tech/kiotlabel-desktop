import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listenDrag, isTouchOrPen } from '../src/utils/dragListeners.ts';
import { nudgeObjects, NUDGE_STEPS_MM } from '../src/utils/nudge.ts';
import { computeScale } from '../src/utils/resizeBox.ts';
import type { LabelObject } from '../src/types.ts';

// ---- listenDrag: chuột và cảm ứng cùng một đường, không xử lý hai lần ----
const ev = (type: string, extra: Record<string, unknown> = {}) => Object.assign(new Event(type), extra);

test('listenDrag: chuột dùng mousemove/mouseup; sự kiện pointer của chuột bị bỏ qua (không xử lý hai lần)', () => {
  const t = new EventTarget();
  let moves = 0, ups = 0;
  const off = listenDrag(() => moves++, () => ups++, t);
  t.dispatchEvent(ev('mousemove'));
  t.dispatchEvent(ev('pointermove', { pointerType: 'mouse' })); // trình duyệt bắn cả hai cho chuột
  t.dispatchEvent(ev('mouseup'));
  t.dispatchEvent(ev('pointerup', { pointerType: 'mouse' }));
  assert.equal(moves, 1);
  assert.equal(ups, 1);
  off();
});

test('listenDrag: cảm ứng và bút dùng pointermove/pointerup/pointercancel', () => {
  for (const type of ['touch', 'pen']) {
    const t = new EventTarget();
    let moves = 0, ups = 0;
    const off = listenDrag(() => moves++, () => ups++, t);
    t.dispatchEvent(ev('pointermove', { pointerType: type }));
    t.dispatchEvent(ev('pointermove', { pointerType: type }));
    t.dispatchEvent(ev('pointerup', { pointerType: type }));
    t.dispatchEvent(ev('pointercancel', { pointerType: type })); // trình duyệt giành cử chỉ (cuộn): coi như thả
    assert.equal(moves, 2, type);
    assert.equal(ups, 2, type);
    off();
  }
});

test('listenDrag: gỡ bỏ thì không còn nhận sự kiện nào', () => {
  const t = new EventTarget();
  let n = 0;
  const off = listenDrag(() => n++, () => n++, t);
  off();
  for (const type of ['mousemove', 'mouseup', 'pointermove', 'pointerup', 'pointercancel']) t.dispatchEvent(ev(type, { pointerType: 'touch' }));
  assert.equal(n, 0);
});

test('isTouchOrPen: chuột không tính', () => {
  assert.equal(isTouchOrPen({ pointerType: 'touch' }), true);
  assert.equal(isTouchOrPen({ pointerType: 'pen' }), true);
  assert.equal(isTouchOrPen({ pointerType: 'mouse' }), false);
  assert.equal(isTouchOrPen({}), false);
});

// ---- nudge ----
const o = (id: string, x: number, y: number): LabelObject => ({ id, type: 'text', x, y, width: 10, height: 5, content: '' } as LabelObject);

test('nudgeObjects: chỉ dịch đối tượng được chọn, làm tròn 0,1 mm, không cộng dồn sai số', () => {
  const objs = [o('a', 0, 0), o('b', 5, 5)];
  let cur = objs;
  for (let i = 0; i < 30; i++) cur = nudgeObjects(cur, ['a'], 0.1, 0);
  assert.equal(cur[0].x, 3);                 // 30 x 0,1 = 3,0 đúng, không phải 3,0000000000000004
  assert.equal(cur[1], objs[1]);             // đối tượng khác giữ nguyên tham chiếu
  assert.equal(objs[0].x, 0, 'không sửa mảng gốc');
  const up = nudgeObjects(objs, ['a', 'b'], 0, -1);
  assert.deepEqual(up.map((x) => x.y), [-1, 4]);
});

test('nudgeObjects: không chọn gì hoặc không dịch gì thì trả đúng mảng cũ; id lạ bỏ qua', () => {
  const objs = [o('a', 1, 1)];
  assert.equal(nudgeObjects(objs, [], 1, 1), objs);
  assert.equal(nudgeObjects(objs, ['a'], 0, 0), objs);
  assert.equal(nudgeObjects(objs, ['khong-co'], 1, 1), objs);
  assert.deepEqual([...NUDGE_STEPS_MM], [0.1, 0.5, 1]);
});

// ---- computeScale (chụm hai ngón) ----
const center = (b: { x: number; y: number; width: number; height: number }, mx: number, my: number, a: number) => {
  const r = (a * Math.PI) / 180;
  const sx = mx * b.width, sy = my * b.height;
  return { x: b.x + b.width / 2 - (sx * Math.cos(r) - sy * Math.sin(r)), y: b.y + b.height / 2 - (sx * Math.sin(r) + sy * Math.cos(r)) };
};

test('computeScale: tâm nhìn thấy đứng yên với mọi điểm neo và góc xoay', () => {
  const base = { x: 3, y: -4, width: 20, height: 8 };
  for (const [mx, my] of [[0, 0], [0.5, 0.5], [1, 1], [0, 1], [0.5, 0]] as const) {
    for (const angle of [0, 30, 90, 200]) {
      const out = computeScale({ ...base, mx, my, angle, ratio: 1.6 });
      assert.ok(Math.abs(out.width - 32) < 1e-9 && Math.abs(out.height - 12.8) < 1e-9, `kích thước ${mx},${my},${angle}`);
      const c0 = center(base, mx, my, angle);
      const c1 = center(out, mx, my, angle);
      assert.ok(Math.abs(c0.x - c1.x) < 1e-9 && Math.abs(c0.y - c1.y) < 1e-9, `tâm ${mx},${my},${angle}`);
    }
  }
});

test('computeScale: tỉ lệ 1 giữ nguyên; kẹp theo cạnh ngắn (min) và cạnh dài (max) mà không méo khung', () => {
  const same = computeScale({ x: 1, y: 2, width: 20, height: 8, mx: 0, my: 0, angle: 0, ratio: 1 });
  assert.deepEqual(same, { x: 1, y: 2, width: 20, height: 8 });
  const tiny = computeScale({ x: 0, y: 0, width: 20, height: 8, mx: 0, my: 0, angle: 0, ratio: 0.01, minSize: 3 });
  assert.ok(Math.abs(tiny.height - 3) < 1e-9, 'cạnh ngắn dừng ở 3 mm');
  assert.ok(Math.abs(tiny.width / tiny.height - 2.5) < 1e-9, 'giữ tỉ lệ 20:8');
  const huge = computeScale({ x: 0, y: 0, width: 20, height: 8, mx: 0, my: 0, angle: 0, ratio: 1000, maxSize: 100 });
  assert.ok(Math.abs(huge.width - 100) < 1e-9, 'cạnh dài dừng ở 100 mm');
  // khung vốn nhỏ hơn mức tối thiểu: chụm giữ nguyên không bị ép to lên
  const small = computeScale({ x: 0, y: 0, width: 2, height: 2, mx: 0, my: 0, angle: 0, ratio: 1, minSize: 3 });
  assert.equal(small.width, 2);
  // tỉ lệ vô lý (0, âm, NaN) coi là 1
  for (const r of [0, -2, NaN]) assert.equal(computeScale({ x: 0, y: 0, width: 10, height: 10, mx: 0, my: 0, angle: 0, ratio: r }).width, 10);
});
