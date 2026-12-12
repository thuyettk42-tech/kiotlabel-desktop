import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clampOffsetDays, shiftDays } from '../src/utils/labelFormat.ts';
import { resolveRowObjects } from '../src/utils/dynamicObjects.ts';
import { sanitizeObjects } from '../src/utils.ts';
import type { LabelObject } from '../src/types.ts';

// ---- Ngày hôm nay cộng/trừ ngày ----
test('clampOffsetDays: số nguyên trong [-3650, 3650], giá trị lạ là 0', () => {
  assert.equal(clampOffsetDays(30), 30);
  assert.equal(clampOffsetDays('-7'), -7);
  assert.equal(clampOffsetDays(2.9), 2);
  assert.equal(clampOffsetDays(-2.9), -2);
  assert.equal(clampOffsetDays(99999), 3650);
  assert.equal(clampOffsetDays(-99999), -3650);
  for (const bad of [undefined, null, 'abc', NaN, Infinity, {}]) assert.equal(clampOffsetDays(bad), 0);
});

test('shiftDays: qua tháng, qua năm, năm nhuận, giữ nguyên giờ phút, không sửa ngày gốc', () => {
  const base = new Date(2026, 11, 12, 14, 35, 10); // 12/12/2026 14:35:10
  const plus30 = shiftDays(base, 30);
  assert.deepEqual([plus30.getFullYear(), plus30.getMonth(), plus30.getDate(), plus30.getHours(), plus30.getMinutes()], [2027, 0, 11, 14, 35]);
  const minus1 = shiftDays(base, -1);
  assert.deepEqual([minus1.getFullYear(), minus1.getMonth(), minus1.getDate()], [2026, 11, 11]);
  assert.equal(base.getDate(), 12, 'không sửa ngày gốc');
  const leap = shiftDays(new Date(2028, 1, 28, 9, 0, 0), 1);
  assert.deepEqual([leap.getMonth(), leap.getDate()], [1, 29]);
  const notLeap = shiftDays(new Date(2027, 1, 28, 9, 0, 0), 1);
  assert.deepEqual([notLeap.getMonth(), notLeap.getDate()], [2, 1]);
  assert.equal(shiftDays(base, 0).getTime(), base.getTime());
  assert.equal(shiftDays(base, undefined).getTime(), base.getTime());
});

// ---- Ẩn khi ô trống ----
const o = (over: Partial<LabelObject>): LabelObject => ({ id: 'x', type: 'text', x: 0, y: 0, width: 30, height: 8, content: 'tĩnh', ...over } as LabelObject);

test('resolveRowObjects: thay nội dung theo cột; bật ẩn thì bỏ đối tượng có ô trống', () => {
  const objs = [
    o({ id: 'ten', excelColumn: 'Tên' }),
    o({ id: 'gkm', excelColumn: 'Giá KM', hideWhenEmpty: true }),
    o({ id: 'tinh' }),
  ];
  const full = resolveRowObjects(objs, { 'Tên': 'Sữa', 'Giá KM': '25000' }, true);
  assert.deepEqual(full.map((x) => [x.id, x.content]), [['ten', 'Sữa'], ['gkm', '25000'], ['tinh', 'tĩnh']]);
  const empty = resolveRowObjects(objs, { 'Tên': 'Sữa', 'Giá KM': '' }, true);
  assert.deepEqual(empty.map((x) => x.id), ['ten', 'tinh']);
  const blank = resolveRowObjects(objs, { 'Tên': 'Sữa', 'Giá KM': '   ' }, true);
  assert.deepEqual(blank.map((x) => x.id), ['ten', 'tinh'], 'ô chỉ có khoảng trắng coi là trống');
});

test('resolveRowObjects: bàn thiết kế (hideEmpty=false) vẫn giữ đối tượng; cột không tồn tại không bị ẩn', () => {
  const objs = [o({ id: 'gkm', excelColumn: 'Giá KM', hideWhenEmpty: true }), o({ id: 'mat', excelColumn: 'CotDaXoa', hideWhenEmpty: true })];
  const design = resolveRowObjects(objs, { 'Giá KM': '' }, false);
  assert.deepEqual(design.map((x) => x.id), ['gkm', 'mat']);
  const print = resolveRowObjects(objs, { 'Giá KM': '' }, true);
  assert.deepEqual(print.map((x) => x.id), ['mat'], 'cột bị xóa giữ nội dung tĩnh cũ, không ẩn');
  assert.equal(print[0].content, 'tĩnh');
});

test('resolveRowObjects: chỉ ẩn khi bật rõ ràng; không có dòng thì trả nguyên danh sách', () => {
  const objs = [o({ id: 'a', excelColumn: 'C' })];
  assert.deepEqual(resolveRowObjects(objs, { C: '' }, true).map((x) => x.id), ['a'], 'không bật hideWhenEmpty thì in ô trống như cũ');
  assert.equal(resolveRowObjects(objs, undefined, true), objs);
  const raw = [o({ id: 'b', excelColumn: 'C', hideWhenEmpty: true })];
  assert.equal(resolveRowObjects(raw, { C: '0' }, true).length, 1, '"0" không phải ô trống');
});

test('sanitizeObjects: làm sạch datetimeOffsetDays và hideWhenEmpty', () => {
  const out = sanitizeObjects([
    { id: 'a', type: 'text', content: '', datetimeOffsetDays: '30' },
    { id: 'b', type: 'text', content: '', datetimeOffsetDays: 'abc' },
    { id: 'c', type: 'text', content: '', datetimeOffsetDays: 99999 },
    { id: 'd', type: 'text', content: '', datetimeOffsetDays: 0 },
    { id: 'e', type: 'text', content: '', hideWhenEmpty: 'yes' },
    { id: 'f', type: 'text', content: '', hideWhenEmpty: true },
  ]);
  assert.equal(out[0].datetimeOffsetDays, 30);
  assert.equal(out[1].datetimeOffsetDays, undefined);
  assert.equal(out[2].datetimeOffsetDays, 3650);
  assert.equal(out[3].datetimeOffsetDays, undefined);
  assert.equal(out[4].hideWhenEmpty, undefined);
  assert.equal(out[5].hideWhenEmpty, true);
});
