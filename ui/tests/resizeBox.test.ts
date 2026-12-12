import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeResize, type ResizeHandle } from '../src/utils/resizeBox.ts';

const HANDLES: ResizeHandle[] = ['top-left', 'top-right', 'bottom-left', 'bottom-right', 'top-center', 'bottom-center', 'left-center', 'right-center'];
const sx = (h: ResizeHandle) => (h.includes('right') ? 1 : h.includes('left') ? -1 : 0);
const sy = (h: ResizeHandle) => (h.startsWith('bottom') ? 1 : h.startsWith('top') ? -1 : 0);
const R = (a: number, px: number, py: number) => { const r = (a * Math.PI) / 180; return { x: px * Math.cos(r) - py * Math.sin(r), y: px * Math.sin(r) + py * Math.cos(r) }; };
/** Tâm nhìn thấy của khung (xem chú thích đầu utils/resizeBox.ts): c = A + (w/2, h/2) - R(mx*w, my*h). */
const center = (b: { x: number; y: number; width: number; height: number }, mx: number, my: number, a: number) => {
  const s = R(a, mx * b.width, my * b.height);
  return { x: b.x + b.width / 2 - s.x, y: b.y + b.height / 2 - s.y };
};
/** Điểm (theo tay nắm hoặc đối diện) của khung trên màn hình. */
const pointAt = (b: { x: number; y: number; width: number; height: number }, mx: number, my: number, a: number, ux: number, uy: number) => {
  const c = center(b, mx, my, a); const o = R(a, (ux * b.width) / 2, (uy * b.height) / 2); return { x: c.x + o.x, y: c.y + o.y };
};
const near = (a: number, b: number, msg: string) => assert.ok(Math.abs(a - b) < 1e-9, `${msg}: ${a} khác ${b}`);

test('đổi kích thước: điểm đối diện đứng yên, điểm tay nắm đi đúng bằng con trỏ, với mọi điểm neo, góc xoay và tay nắm', () => {
  const orig = { x: 3.5, y: -7, width: 30, height: 10 };
  const delta = { x: 4, y: 2.5 }; // mm, nhỏ để không chạm kích thước tối thiểu
  for (const mx of [0, 0.5, 1]) for (const my of [0, 0.5, 1]) for (const angle of [0, 30, 90, 215]) for (const handle of HANDLES) {
    const out = computeResize({ ...orig, mx, my, angle, handle, deltaXmm: delta.x, deltaYmm: delta.y });
    const ux = sx(handle), uy = sy(handle);
    const tag = `neo=${mx},${my} góc=${angle} tay=${handle}`;
    // điểm đối diện (-ux, -uy) không đổi
    const p0 = pointAt(orig, mx, my, angle, -ux, -uy);
    const p1 = pointAt(out, mx, my, angle, -ux, -uy);
    near(p0.x, p1.x, tag + ' đối diện x'); near(p0.y, p1.y, tag + ' đối diện y');
    // điểm tay nắm đi theo con trỏ ở các trục được kéo (theo trục địa phương, quy về trục màn hình)
    const h0 = pointAt(orig, mx, my, angle, ux, uy);
    const h1 = pointAt(out, mx, my, angle, ux, uy);
    const rad = (angle * Math.PI) / 180;
    // độ dời con trỏ chiếu lên trục địa phương, chỉ giữ thành phần của trục có tay nắm
    const ldx = delta.x * Math.cos(rad) + delta.y * Math.sin(rad);
    const ldy = -delta.x * Math.sin(rad) + delta.y * Math.cos(rad);
    const exp = R(angle, ux !== 0 ? ldx : 0, uy !== 0 ? ldy : 0);
    near(h1.x - h0.x, exp.x, tag + ' tay nắm x'); near(h1.y - h0.y, exp.y, tag + ' tay nắm y');
  }
});

test('chữ neo ở tâm (mặc định): kéo tay nắm phải giữ cạnh trái đứng yên (lỗi cũ: hai cạnh cùng dịch)', () => {
  const out = computeResize({ x: 0, y: 0, width: 30, height: 8, mx: 0.5, my: 0.5, angle: 0, handle: 'right-center', deltaXmm: 6, deltaYmm: 0 });
  near(out.width, 36, 'rộng'); near(out.height, 8, 'cao');
  near(out.x - out.width / 2, -15, 'cạnh trái giữ nguyên'); // tâm = x
  near(out.x + out.width / 2, 21, 'cạnh phải = 15 + 6');
});

test('chữ neo góc dưới-phải: kéo tay nắm trái giữ cạnh phải đứng yên', () => {
  const out = computeResize({ x: 10, y: 5, width: 20, height: 6, mx: 1, my: 1, angle: 0, handle: 'left-center', deltaXmm: -4, deltaYmm: 0 });
  near(out.width, 24, 'rộng'); near(out.x, 10, 'điểm neo (cạnh phải) giữ nguyên');
});

test('đối tượng neo góc trên-trái giữ đúng hành vi cũ', () => {
  const out = computeResize({ x: 2, y: 3, width: 20, height: 10, mx: 0, my: 0, angle: 0, handle: 'bottom-right', deltaXmm: 5, deltaYmm: 4 });
  assert.deepEqual([out.x, out.y, out.width, out.height], [2, 3, 25, 14]);
  const tl = computeResize({ x: 2, y: 3, width: 20, height: 10, mx: 0, my: 0, angle: 0, handle: 'top-left', deltaXmm: 5, deltaYmm: 4 });
  assert.deepEqual([tl.x, tl.y, tl.width, tl.height], [7, 7, 15, 6]);
});

test('kích thước tối thiểu 3 mm và làm tròn theo lưới; không ra NaN', () => {
  const small = computeResize({ x: 0, y: 0, width: 10, height: 10, mx: 0, my: 0, angle: 0, handle: 'right-center', deltaXmm: -50, deltaYmm: 0 });
  assert.equal(small.width, 3);
  const snapped = computeResize({ x: 0, y: 0, width: 10, height: 10, mx: 0, my: 0, angle: 0, handle: 'bottom-right', deltaXmm: 2.3, deltaYmm: 2.3, gridSnap: 1 });
  assert.deepEqual([snapped.width, snapped.height], [12, 12]);
  for (const v of Object.values(computeResize({ x: 0, y: 0, width: 5, height: 5, mx: 0.5, my: 0.5, angle: 45, handle: 'top-left', deltaXmm: 100, deltaYmm: 100 }))) assert.ok(Number.isFinite(v));
});
