import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPrintManifest, MAX_LABELS, MAX_LABELS_RASTER } from '../src/utils/printLimits.ts';

const rows = (n: number, extra: Record<string, unknown> = {}) => Array.from({ length: n }, (_, i) => ({ ten: `SP${i}`, ...extra }));

test('giới hạn: PDF vector/máy in cao hơn PDF ảnh', () => {
  assert.equal(MAX_LABELS_RASTER, 1000);
  assert.ok(MAX_LABELS > MAX_LABELS_RASTER);
});

test('không có Excel thì danh sách rỗng, không cảnh báo', () => {
  const r = buildPrintManifest({ excelData: [], mode: 'constant', copies: 3 });
  assert.deepEqual(r, { manifest: [], warning: null, hasExceeded: false });
});

test('mỗi dòng 1 bản khi không chọn cột số lượng', () => {
  const r = buildPrintManifest({ excelData: rows(4), mode: 'excel_column', column: null, copies: 1 });
  assert.deepEqual(r.manifest, [0, 1, 2, 3]);
  assert.equal(r.hasExceeded, false);
});

test('số bản cố định lặp mỗi dòng', () => {
  const r = buildPrintManifest({ excelData: rows(2), mode: 'constant', copies: 3 });
  assert.deepEqual(r.manifest, [0, 0, 0, 1, 1, 1]);
});

test('cột số lượng: đọc số, bỏ dấu phẩy nghìn, rỗng/chữ/âm thành 1, phần thập phân bị cắt', () => {
  const data = [{ sl: '2' }, { sl: '1,000' }, { sl: '' }, { sl: 'abc' }, { sl: '-5' }, { sl: 2.9 }];
  const r = buildPrintManifest({ excelData: data, mode: 'excel_column', column: 'sl', copies: 1, limit: 5000 });
  assert.equal(r.manifest.filter((x) => x === 0).length, 2);
  assert.equal(r.manifest.filter((x) => x === 1).length, 1000);
  assert.equal(r.manifest.filter((x) => x === 2).length, 1);
  assert.equal(r.manifest.filter((x) => x === 3).length, 1);
  assert.equal(r.manifest.filter((x) => x === 4).length, 1);
  assert.equal(r.manifest.filter((x) => x === 5).length, 2);
  assert.equal(r.hasExceeded, false);
});

test('vượt giới hạn: dừng ở dòng vừa trọn vẹn và nêu rõ dòng Excel', () => {
  const r = buildPrintManifest({ excelData: rows(10), mode: 'constant', copies: 3, limit: 10 });
  assert.equal(r.manifest.length, 9); // 3 dòng x 3 bản; dòng thứ 4 (idx 3) sẽ vượt
  assert.equal(r.hasExceeded, true);
  assert.match(r.warning ?? '', /hàng thứ 3 \(dòng 4 trong tệp Excel\)/);
  assert.match(r.warning ?? '', /10 bản/);
});

test('2000 dòng: cao hơn 1000 vẫn in đủ với giới hạn mặc định', () => {
  const r = buildPrintManifest({ excelData: rows(2000), mode: 'excel_column', column: null, copies: 1 });
  assert.equal(r.manifest.length, 2000);
  assert.equal(r.hasExceeded, false);
  const raster = buildPrintManifest({ excelData: rows(2000), mode: 'excel_column', column: null, copies: 1, limit: MAX_LABELS_RASTER });
  assert.equal(raster.manifest.length, 1000);
  assert.equal(raster.hasExceeded, true);
});

test('6000 dòng: dừng ở 5000 tem', () => {
  const r = buildPrintManifest({ excelData: rows(6000), mode: 'excel_column', column: null, copies: 1 });
  assert.equal(r.manifest.length, MAX_LABELS);
  assert.equal(r.hasExceeded, true);
  assert.match(r.warning ?? '', /5\.000/);
});

test('một dòng có số lượng lớn hơn giới hạn bị cắt bằng giới hạn, không treo', () => {
  const r = buildPrintManifest({ excelData: [{ sl: 999999 }], mode: 'excel_column', column: 'sl', copies: 1 });
  assert.equal(r.manifest.length, MAX_LABELS);
  assert.equal(r.hasExceeded, false);
});

test('SL = 0: bỏ qua dòng đó; 0.5 cũng thành 0; âm vẫn 1; đếm số dòng bỏ qua', () => {
  const data = [{ sl: '2' }, { sl: '0' }, { sl: 0 }, { sl: '0.5' }, { sl: '-3' }, { sl: '' }];
  const r = buildPrintManifest({ excelData: data, mode: 'excel_column', column: 'sl', copies: 1, limit: 5000 });
  assert.deepEqual(r.manifest, [0, 0, 4, 5]);
  assert.equal(r.skippedRows, 3);
  assert.equal(r.warning, null);
});

test('mọi dòng SL = 0: không có tem nào và có cảnh báo', () => {
  const r = buildPrintManifest({ excelData: [{ sl: 0 }, { sl: '0' }], mode: 'excel_column', column: 'sl', copies: 1, limit: 5000 });
  assert.deepEqual(r.manifest, []);
  assert.equal(r.skippedRows, 2);
  assert.ok(r.warning && r.warning.length > 0);
});

import { parseQuantity } from '../src/utils/printLimits.ts';

test('parseQuantity: đọc đúng "1.000", "1,000", "1,5", "2.5", chữ rỗng và hỏng', () => {
  assert.equal(parseQuantity('1.000'), 1000);
  assert.equal(parseQuantity('1,000'), 1000);
  assert.equal(parseQuantity('12.345.678'), 12345678);
  assert.equal(parseQuantity('1,5'), 1.5);
  assert.equal(parseQuantity('2.5'), 2.5);
  assert.equal(parseQuantity(' 7 '), 7);
  assert.equal(parseQuantity(3), 3);
  assert.ok(Number.isNaN(parseQuantity('')));
  assert.ok(Number.isNaN(parseQuantity(null)));
  assert.ok(Number.isNaN(parseQuantity('abc')));
});

test('số lượng vượt hạn mức bị cắt nhưng có cảnh báo (cột Excel và số bản cố định)', () => {
  const a = buildPrintManifest({ excelData: [{ sl: '9999' }], mode: 'excel_column', column: 'sl', copies: 1, limit: 5000 });
  assert.equal(a.manifest.filter((x) => x === 0).length, 5000);
  assert.match(a.warning ?? '', /1 dòng/);
  const b = buildPrintManifest({ excelData: [{ x: 1 }], mode: 'constant', copies: 6000, limit: 5000 });
  assert.equal(b.manifest.length, 5000);
  assert.ok(b.warning);
});

test('số bản cố định NaN/rỗng/lẻ không làm mất tem: NaN và 0 thành 1, 2.7 thành 2', () => {
  const rows1 = [{ x: 1 }, { x: 2 }];
  assert.equal(buildPrintManifest({ excelData: rows1, mode: 'constant', copies: NaN }).manifest.length, 2);
  assert.equal(buildPrintManifest({ excelData: rows1, mode: 'constant', copies: 0 }).manifest.length, 2);
  assert.equal(buildPrintManifest({ excelData: rows1, mode: 'constant', copies: 2.7 }).manifest.length, 4);
});

test('ô chữ "1.000" trong cột số lượng là 1000 tem, "1,5" là 1 tem', () => {
  const r = buildPrintManifest({ excelData: [{ sl: '1.000' }, { sl: '1,5' }], mode: 'excel_column', column: 'sl', copies: 1, limit: 5000 });
  assert.equal(r.manifest.filter((x) => x === 0).length, 1000);
  assert.equal(r.manifest.filter((x) => x === 1).length, 1);
});
