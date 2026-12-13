import { test } from 'node:test';
import assert from 'node:assert/strict';
import { idealInterfaceZoom, fitPixelScale, parseMmInput, boxFieldValues, applyBoxField } from '../src/utils/touchEdit.ts';
import type { LabelObject } from '../src/types.ts';

test('idealInterfaceZoom: bảng desktop (từ 768 px) giữ nguyên như cũ', () => {
  const cases: [number, number, number][] = [
    [1920, 1080, 0.95], [1536, 900, 0.95], [1400, 900, 0.88], [1280, 800, 0.8], [1100, 800, 0.72], [1000, 800, 0.65],
    [1920, 650, 0.7], [1366, 750, 0.8], [960, 600, 0.65], [768, 1024, 0.65],
  ];
  for (const [w, h, z] of cases) assert.equal(idealInterfaceZoom(w, h), z, `${w}x${h}`);
});

test('idealInterfaceZoom: điện thoại 4,7 đến 7 inch cân đối theo bề rộng và chiều cao, không dưới 0,70 và không trên 1', () => {
  const cases: [string, number, number, number][] = [
    ['4,7 in iPhone SE 375x667', 375, 667, 0.74],
    ['5 in 360x640', 360, 640, 0.74],
    ['5,5 in 414x736', 414, 736, 0.8],
    ['6,1 in 390x844', 390, 844, 0.83],
    ['6,5 in 412x915', 412, 915, 0.88],
    ['7 in dọc 600x960', 600, 960, 1],
    ['7 in dọc thấp 600x700', 600, 700, 0.8],
    ['rất hẹp 320x568', 320, 568, 0.7],
  ];
  for (const [name, w, h, z] of cases) assert.equal(idealInterfaceZoom(w, h), z, name);
  for (let w = 300; w < 768; w += 17) for (let h = 480; h < 1100; h += 37) {
    const z = idealInterfaceZoom(w, h);
    assert.ok(z >= 0.7 && z <= 1, `${w}x${h} -> ${z}`);
  }
});

test('idealInterfaceZoom: điện thoại to hơn thì zoom không nhỏ hơn (đơn điệu theo bề rộng ở cùng chiều cao)', () => {
  for (const h of [640, 740, 900]) {
    let prev = 0;
    for (let w = 320; w < 768; w += 8) { const z = idealInterfaceZoom(w, h); assert.ok(z >= prev, `${w}x${h}`); prev = z; }
  }
});

test('fitPixelScale: tem vừa trọn vùng, kẹp trong giới hạn, dữ liệu xấu thì trả mức nhỏ nhất', () => {
  // vùng 400x500, lề 32 và thước 24: khả dụng 312x412; tem 65x45 -> bị bề rộng giới hạn: 312/65 = 4,8
  assert.equal(fitPixelScale({ containerW: 400, containerH: 500, labelW: 65, labelH: 45 }), 4.8);
  // tem cao: bị chiều cao giới hạn: 412/150 = 2,75 (làm tròn 2,75)
  assert.equal(fitPixelScale({ containerW: 400, containerH: 500, labelW: 100, labelH: 150 }), 2.75);
  // chừa 44 px ở đáy: khả dụng cao 368; tem 100x150 -> 368/150 = 2,45
  assert.equal(fitPixelScale({ containerW: 400, containerH: 500, labelW: 100, labelH: 150, bottomReserve: 44 }), 2.45);
  assert.equal(fitPixelScale({ containerW: 4000, containerH: 4000, labelW: 5, labelH: 5 }), 25.4745, 'kẹp trên');
  assert.equal(fitPixelScale({ containerW: 400, containerH: 500, labelW: 1000, labelH: 1000 }), 1.6983, 'kẹp dưới');
  assert.equal(fitPixelScale({ containerW: 50, containerH: 50, labelW: 65, labelH: 45 }), 1.6983, 'vùng quá nhỏ');
  assert.equal(fitPixelScale({ containerW: 400, containerH: 500, labelW: 0, labelH: 45 }), 1.6983, 'tem rỗng');
});

test('parseMmInput: dấu phẩy, khoảng trắng, dấu âm; chữ và rỗng là null', () => {
  assert.equal(parseMmInput('12,5'), 12.5);
  assert.equal(parseMmInput(' 3 '), 3);
  assert.equal(parseMmInput('-4.25'), -4.25);
  assert.equal(parseMmInput('.5'), 0.5);
  for (const bad of ['', '   ', 'abc', '1.2.3', '--1', '12mm', '1,2,3']) assert.equal(parseMmInput(bad), null, JSON.stringify(bad));
});

const box = (over: Partial<LabelObject>): LabelObject => ({ id: 'b', type: 'barcode', x: -20, y: -10, width: 30, height: 12, content: '1', ...over } as LabelObject);
const text = (over: Partial<LabelObject>): LabelObject => ({ id: 't', type: 'text', x: 0, y: 0, width: 30, height: 8, content: 'a', textFlowOrigin: 'center', ...over } as LabelObject);

test('boxFieldValues: X, Y tính từ góc trên-trái tem tới góc trên-trái khung (chữ neo tâm cũng đúng)', () => {
  // tem 65x45: tâm (32,5; 22,5). Mã vạch neo góc trên-trái, x=-20, y=-10 -> X 12,5; Y 12,5
  assert.deepEqual(boxFieldValues(box({}), 65, 45), { x: 12.5, y: 12.5, width: 30, height: 12 });
  // chữ neo tâm ở (0,0), rộng 30, cao 8 -> góc trên-trái ở (32,5-15; 22,5-4) = (17,5; 18,5)
  assert.deepEqual(boxFieldValues(text({}), 65, 45), { x: 17.5, y: 18.5, width: 30, height: 8 });
});

test('applyBoxField: đặt X, Y rồi đọc lại đúng giá trị, với mọi điểm neo của chữ', () => {
  for (const origin of ['center', 'top-left', 'bottom-right', 'center-left', 'top-center'] as const) {
    const o = text({ textFlowOrigin: origin });
    const moved = applyBoxField(applyBoxField(o, 'x', 10, 65, 45), 'y', 5, 65, 45);
    const v = boxFieldValues(moved, 65, 45);
    assert.equal(v.x, 10, origin);
    assert.equal(v.y, 5, origin);
    assert.equal(moved.width, 30);
  }
});

test('applyBoxField: Rộng, Cao giữ nguyên góc trên-trái, kẹp 1 đến 1000 mm; không đổi thì trả đúng đối tượng cũ', () => {
  for (const origin of ['center', 'bottom-right'] as const) {
    const o = text({ textFlowOrigin: origin });
    const before = boxFieldValues(o, 65, 45);
    const wider = applyBoxField(o, 'width', 50, 65, 45);
    const after = boxFieldValues(wider, 65, 45);
    assert.equal(after.width, 50);
    assert.equal(after.x, before.x, 'góc trái đứng yên ' + origin);
    assert.equal(after.y, before.y);
  }
  const b = box({});
  assert.equal(applyBoxField(b, 'width', 0, 65, 45).width, 1, 'tối thiểu 1 mm');
  assert.equal(applyBoxField(b, 'height', 5000, 65, 45).height, 1000, 'tối đa 1000 mm');
  assert.equal(applyBoxField(b, 'x', 12.5, 65, 45), b, 'giá trị cũ thì không đổi');
  assert.equal(applyBoxField(b, 'x', NaN, 65, 45), b);
});

import { pinchRotation } from '../src/utils/resizeBox';
test('xoay hai ngón: cộng độ lệch hướng, dính bội 90° và không nhảy khi vượt ±180°', () => {
  const r = (deg: number) => (deg * Math.PI) / 180;
  assert.equal(pinchRotation(0, r(0), r(30)), 30);
  assert.equal(pinchRotation(10, r(0), r(-20)), 350);
  assert.equal(pinchRotation(0, r(0), r(88)), 90);        // dính 90°
  assert.equal(pinchRotation(0, r(0), r(45)), 45);        // không dính
  assert.equal(pinchRotation(0, r(170), r(-170)), 20);    // qua mốc 180°: +20°, không phải -340°
  assert.equal(pinchRotation(350, r(0), r(20)), 10);      // về lại 0..359
});
