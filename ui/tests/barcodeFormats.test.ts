import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeBarcodeFormat, jsBarcodeFormat, gs1CheckDigit, encodeExtraBarcode, barcodeModuleCount, barcodeNeedsBitmap, DEFAULT_BARCODE_FORMAT } from '../src/utils/barcodeFormats.ts';
import { estimateBarcodeModules, sanitizeObjects } from '../src/utils.ts';
import { needsRaster } from '../src/utils/printerBitmap.ts';
import { mapAiObjects } from '../src/utils/aiObjects.ts';
import type { LabelObject } from '../src/types.ts';

test('mặc định là CODE128; giá trị lạ về CODE128; UPC coi là UPC-A', () => {
  assert.equal(DEFAULT_BARCODE_FORMAT, 'CODE128');
  assert.equal(normalizeBarcodeFormat(undefined), 'CODE128');
  assert.equal(normalizeBarcodeFormat('MSI'), 'CODE128');
  assert.equal(normalizeBarcodeFormat('ITF'), 'CODE128');
  assert.equal(normalizeBarcodeFormat(42), 'CODE128');
  assert.equal(normalizeBarcodeFormat('UPC'), 'UPCA');
  assert.equal(normalizeBarcodeFormat('upc-a'), 'UPCA');
  assert.equal(normalizeBarcodeFormat('ean8'), 'EAN8');
  assert.equal(normalizeBarcodeFormat('Codabar'), 'CODABAR');
  assert.equal(normalizeBarcodeFormat('EAN13'), 'EAN13');
  assert.equal(jsBarcodeFormat('UPCA'), 'UPC');
  assert.equal(jsBarcodeFormat('CODABAR'), 'codabar');
  assert.equal(jsBarcodeFormat('CODE39'), 'CODE39');
});

test('gs1CheckDigit: vectơ chuẩn của EAN-8, UPC-A, GTIN-14', () => {
  assert.equal(gs1CheckDigit('9638507'), 4);          // EAN-8 96385074
  assert.equal(gs1CheckDigit('04210000526'), 4);      // UPC-A 042100005264
  assert.equal(gs1CheckDigit('1540014128876'), 3);    // GTIN-14 15400141288763
  assert.equal(gs1CheckDigit('0000000'), 0);
});

test('encodeExtraBarcode: tự thêm số kiểm tra, báo khi tính lại hoặc bỏ phần thừa', () => {
  assert.deepEqual(encodeExtraBarcode('9638507', 'EAN8'), { valid: true, error: null, encodedContent: '96385074', notice: null });
  assert.equal(encodeExtraBarcode('04210000526', 'UPCA').encodedContent, '042100005264');
  assert.equal(encodeExtraBarcode('1540014128876', 'ITF14').encodedContent, '15400141288763');
  // đủ số, số kiểm tra đúng: không có cảnh báo
  assert.equal(encodeExtraBarcode('96385074', 'EAN8').notice, null);
  // số kiểm tra sai: tính lại và báo
  const wrong = encodeExtraBarcode('96385075', 'EAN8');
  assert.equal(wrong.encodedContent, '96385074');
  assert.ok(wrong.notice);
  // dư số: bỏ phần thừa
  const extra = encodeExtraBarcode('963850741234', 'EAN8');
  assert.equal(extra.encodedContent, '96385074');
  assert.ok(extra.notice);
  // ký tự không phải số bị bỏ
  const junk = encodeExtraBarcode('9638-507', 'EAN8');
  assert.equal(junk.encodedContent, '96385074');
  assert.ok(junk.notice);
  // thiếu số
  const short = encodeExtraBarcode('12345', 'UPCA');
  assert.equal(short.valid, false);
  assert.ok(short.error);
  assert.equal(encodeExtraBarcode('', 'ITF14').valid, false);
});

test('encodeExtraBarcode: Codabar thêm A..A khi thiếu, giữ nguyên khi có sẵn, từ chối ký tự lạ', () => {
  assert.equal(encodeExtraBarcode('40156', 'CODABAR').encodedContent, 'A40156A');
  assert.ok(encodeExtraBarcode('40156', 'CODABAR').notice);
  assert.deepEqual(encodeExtraBarcode('b40156d', 'CODABAR'), { valid: true, error: null, encodedContent: 'B40156D', notice: null });
  assert.equal(encodeExtraBarcode('12-34.5', 'CODABAR').valid, true);
  assert.equal(encodeExtraBarcode('12ab34', 'CODABAR').valid, false);
  assert.equal(encodeExtraBarcode('', 'CODABAR').valid, false);
});

test('barcodeModuleCount: đúng độ dài chuẩn của từng ký hiệu', () => {
  assert.equal(barcodeModuleCount('EAN8', '96385074'), 67);
  assert.equal(barcodeModuleCount('UPCA', '042100005264'), 95);
  assert.equal(barcodeModuleCount('ITF14', '15400141288763'), 135);
  assert.equal(barcodeModuleCount('CODABAR', 'A40156A'), 71);
  assert.equal(barcodeModuleCount('EAN13', 'khong-hop-le'), null);
});

test('estimateBarcodeModules: chuẩn mới dùng số module thật, chuẩn cũ giữ nguyên', () => {
  assert.equal(estimateBarcodeModules('EAN8', '9638507'), 67);
  assert.equal(estimateBarcodeModules('UPCA', '04210000526'), 95);
  assert.equal(estimateBarcodeModules('ITF14', '1540014128876'), 135);
  assert.equal(estimateBarcodeModules('CODABAR', '40156'), 71);
  assert.equal(estimateBarcodeModules('EAN13', '5901234123457'), 95);
  assert.equal(estimateBarcodeModules('CODE39', 'ABC'), (3 + 2) * 16 - 1);
  assert.equal(estimateBarcodeModules('CODE128', 'ABC'), (3 + 2) * 11 + 13);
  // dữ liệu hỏng của chuẩn mới: không sập, dùng ước lượng cố định
  assert.equal(estimateBarcodeModules('EAN8', 'abc'), 67);
});

const bc = (f: string | undefined): LabelObject => ({ id: 'b', type: 'barcode', x: 0, y: 0, width: 30, height: 10, content: '1', barcodeFormat: f } as LabelObject);

test('needsRaster: chuẩn mới in thành ảnh, ba chuẩn cũ vẫn dùng lệnh gốc', () => {
  for (const f of ['EAN8', 'UPCA', 'ITF14', 'CODABAR']) assert.equal(needsRaster(bc(f)), true, f);
  for (const f of ['CODE128', 'EAN13', 'CODE39', undefined]) assert.equal(needsRaster(bc(f)), false, String(f));
  assert.equal(barcodeNeedsBitmap('EAN8'), true);
  assert.equal(barcodeNeedsBitmap('CODE128'), false);
});

test('sanitizeObjects và mapAiObjects: chuẩn lạ về CODE128, chuẩn mới được giữ', () => {
  const out = sanitizeObjects([
    { id: 'a', type: 'barcode', barcodeFormat: 'MSI', content: '1' },
    { id: 'b', type: 'barcode', barcodeFormat: 'EAN8', content: '1' },
    { id: 'c', type: 'barcode', content: '1' },
    { id: 'd', type: 'text', content: 'x' },
  ]);
  assert.equal(out[0].barcodeFormat, 'CODE128');
  assert.equal(out[1].barcodeFormat, 'EAN8');
  assert.equal(out[2].barcodeFormat, undefined);
  assert.equal(out[3].barcodeFormat, undefined);
  const ai = mapAiObjects([{ type: 'barcode', barcodeFormat: 'ITF', content: '1' }, { type: 'barcode', barcodeFormat: 'UPCA', content: '1' }, { type: 'barcode', content: '1' }], 'ai');
  assert.deepEqual(ai.map((o) => o.barcodeFormat), ['CODE128', 'UPCA', 'CODE128']);
});
