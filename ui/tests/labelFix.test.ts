import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseLabelNumber, parseLabelDate } from '../src/utils/labelFormat.ts';
import { clampObjectsIntoLabel, fitObjectsToLabel } from '../src/utils/fitLayout.ts';
import { mapAiObjects, safeHexColor } from '../src/utils/aiObjects.ts';
import { getBoxOrigin } from '../src/utils.ts';
import type { LabelObject } from '../src/types.ts';

// ---- Đọc số ----
test('parseLabelNumber: dấu ngăn nghìn kiểu Việt/Mỹ, thập phân, đơn vị kèm theo', () => {
  const cases: [string, number | null][] = [
    ['1.500.000', 1500000], ['1,500,000', 1500000], ['25.000', 25000], ['25.000đ', 25000], ['1,500', 1500],
    ['1,5', 1.5], ['1,5kg', 1.5], ['12.5', 12.5], ['2.5', 2.5], ['0.500', 0.5], ['0,125', 0.125],
    ['1.234,56', 1234.56], ['1,234.56', 1234.56], ['1.234.567,8', 1234567.8],
    ['-3', -3], ['-1.500', -1500], ['120', 120], ['Giá: 99.000 VNĐ', 99000],
    ['abc', null], ['', null], ['.', null], ['-', null],
  ];
  for (const [input, expected] of cases) assert.equal(parseLabelNumber(input), expected, `"${input}"`);
});

// ---- Đọc ngày ----
test('parseLabelDate: dd/mm/yyyy luôn đọc ngày trước tháng (không đảo kiểu Mỹ)', () => {
  const d = parseLabelDate('05/06/2026')!;
  assert.equal(d.getDate(), 5);
  assert.equal(d.getMonth(), 5); // tháng 6
  assert.equal(d.getFullYear(), 2026);
  const d2 = parseLabelDate('12/01/2026')!;
  assert.equal(d2.getDate(), 12);
  assert.equal(d2.getMonth(), 0);
  const d3 = parseLabelDate('25-12-2026 14:30')!;
  assert.deepEqual([d3.getDate(), d3.getMonth(), d3.getHours(), d3.getMinutes()], [25, 11, 14, 30]);
  assert.equal(parseLabelDate('1/2/26')!.getFullYear(), 2026);
});

test('parseLabelDate: ISO và ngày không có thật', () => {
  const iso = parseLabelDate('2026-06-05')!;
  assert.equal(iso.getUTCFullYear(), 2026);
  assert.equal(parseLabelDate('31/02/2026'), null);
  assert.equal(parseLabelDate('không phải ngày'), null);
  assert.equal(parseLabelDate(''), null);
});

// ---- Điểm neo khi đổi khổ / vừa khít ----
const text = (over: Partial<LabelObject>): LabelObject => ({ id: 't', type: 'text', x: 0, y: 0, width: 30, height: 8, content: 'abc', fontSize: 10, ...over } as LabelObject);
const box = (over: Partial<LabelObject>): LabelObject => ({ id: 'b', type: 'barcode', x: 0, y: 0, width: 30, height: 10, content: '123', ...over } as LabelObject);

test('clampObjectsIntoLabel: đối tượng đã nằm trong tem thì giữ nguyên (chữ neo tâm không bị kéo về giữa)', () => {
  // Trước đây x=10, width=50 trên tem 40 bị coi là tràn và đặt x=0; chữ neo tâm ở x=10 (cách tâm 10mm) hoàn toàn nằm trong tem 100 rộng
  const t = text({ x: 10, y: 5, width: 50, textFlowOrigin: 'center' });
  const out = clampObjectsIntoLabel([t], 100, 60);
  assert.equal(out[0], t);
});

test('clampObjectsIntoLabel: chữ neo tâm tràn thì kéo vào, theo đúng khung nhìn thấy', () => {
  // Tem 40x30, chữ rộng 30 neo tâm ở x=15 (tâm cách tâm tem 15mm): khung từ 20 đến 50 > 40, phải lùi 10mm
  const out = clampObjectsIntoLabel([text({ x: 15, y: 0, width: 30, textFlowOrigin: 'center' })], 40, 30);
  const { left } = getBoxOrigin(out[0], 40, 30);
  assert.ok(Math.abs(left + 30 - 40) < 0.11, `cạnh phải phải chạm mép tem, left=${left}`);
});

test('clampObjectsIntoLabel: mã vạch (neo góc trên-trái) tràn dưới', () => {
  const out = clampObjectsIntoLabel([box({ x: -10, y: 12, width: 20, height: 10 })], 40, 30);
  const { top } = getBoxOrigin(out[0], 40, 30);
  assert.ok(top + 10 <= 30 + 1e-6 && top >= 0);
});

test('fitObjectsToLabel: mọi khung nằm trong lề, với mọi điểm neo của chữ', () => {
  for (const origin of ['center', 'top-left', 'bottom-right', 'center-left', 'top-center'] as const) {
    const objs = [
      text({ id: 'a', x: 5, y: -8, width: 40, height: 8, textFlowOrigin: origin }),
      box({ id: 'b', x: -20, y: 2, width: 30, height: 12 }),
      text({ id: 'c', x: 12, y: 10, width: 20, height: 6, textFlowOrigin: origin, fontSize: 8 }),
    ];
    const out = fitObjectsToLabel(objs, 65, 45)!;
    assert.ok(out, origin);
    for (const o of out) {
      const { left, top } = getBoxOrigin(o, 65, 45);
      assert.ok(left >= 2 - 0.3 && top >= 2 - 0.3 && left + o.width <= 63 + 0.3 && top + o.height <= 43 + 0.3, `${origin} ${o.id}: ${left},${top},${o.width}x${o.height}`);
    }
    // phóng thu đều: cỡ chữ đổi cùng tỉ lệ với bề rộng
    assert.ok(Math.abs(out[0].fontSize! / 10 - out[0].width / 40) < 0.02, origin);
  }
});

test('fitObjectsToLabel: không có đối tượng hoặc tem quá nhỏ thì trả null', () => {
  assert.equal(fitObjectsToLabel([], 65, 45), null);
  assert.equal(fitObjectsToLabel([box({})], 4, 4), null);
});

// ---- Nhận diện AI ----
test('safeHexColor: chỉ nhận #RGB/#RRGGBB', () => {
  assert.equal(safeHexColor('#EF4444', '#000000'), '#EF4444');
  assert.equal(safeHexColor('2563EB', '#000000'), '#2563EB');
  assert.equal(safeHexColor('#abc', '#000000'), '#abc');
  assert.equal(safeHexColor('red', '#000000'), '#000000');
  assert.equal(safeHexColor('#12345', '#000000'), '#000000');
  assert.equal(safeHexColor(undefined, '#111111'), '#111111');
});

test('mapAiObjects: giữ màu AI, bỏ phần tử hỏng/loại lạ, id duy nhất', () => {
  const out = mapAiObjects([
    { type: 'text', x: 1, y: 2, width: 30, height: 8, content: 'GIẢM GIÁ', color: '#EF4444', fontSize: 12 },
    { type: 'barcode', x: 0, y: 5, width: 24, height: 12, content: '893', color: '#16A34A' },
    { type: 'shape', x: 0, y: 0, width: 10, height: 10, shapeStrokeColor: '#2563EB' },
    { type: 'qrcode', x: '3', y: '4', width: '20', height: '20', content: 'x', color: 'khong-phai-mau' },
    { type: 'hologram', x: 0, y: 0 },
    null, 5, 'abc',
  ], 'ai');
  assert.equal(out.length, 4);
  assert.equal(out[0].color, '#EF4444');
  assert.equal(out[1].color, '#16A34A');
  assert.equal(out[2].shapeStrokeColor, '#2563EB');
  assert.equal(out[3].color, '#000000');
  assert.equal(out[3].x, 3);
  assert.equal(new Set(out.map((o) => o.id)).size, 4);
  assert.deepEqual(mapAiObjects('khong phai mang', 'ai'), []);
});
