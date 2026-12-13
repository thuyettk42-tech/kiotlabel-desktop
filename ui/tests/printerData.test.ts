import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convertToZPL } from '../src/utils/zplGenerator';
import { convertToTSPL } from '../src/utils/tsplGenerator';
import type { LabelObject } from '../src/types';

const bar = (o: Partial<LabelObject> = {}): LabelObject => ({
  id: 'b1', type: 'barcode', x: 0, y: 0, width: 40, height: 10, content: '123456789012', barcodeFormat: 'CODE128', ...o,
} as LabelObject);
const qr = (o: Partial<LabelObject> = {}): LabelObject => ({ id: 'q1', type: 'qrcode', x: 0, y: 0, width: 12, height: 12, content: 'abc', ...o } as LabelObject);
const cfg = { dpi: 203, labelWidthMm: 65, labelHeightMm: 45 };

test('EAN-13: lệnh in dùng cùng dữ liệu đã chỉnh với bản xem trước (số kiểm tra tính lại, bỏ ký tự không phải số)', () => {
  const o = bar({ barcodeFormat: 'EAN13', content: '590-1234-1234-5X' });
  assert.match(convertToZPL([o], cfg), /\^FD5901234123457\^FS/);
  assert.match(convertToTSPL([o], cfg), /"EAN13",\d+,\d+,\d+,\d+,\d+,"5901234123457"/);
});

test('CODE39: lệnh in viết hoa như bản xem trước', () => {
  const o = bar({ barcodeFormat: 'CODE39', content: 'abc-12' });
  assert.match(convertToZPL([o], cfg), /\^FDABC-12\^FS/);
  assert.match(convertToTSPL([o], cfg), /"39",.*,"ABC-12"/);
});

test('mã vạch trống hoặc sai dữ liệu: không sinh lệnh (như màn hình và PDF)', () => {
  for (const o of [bar({ content: '' }), bar({ content: '   ' }), bar({ barcodeFormat: 'EAN13', content: 'ABC' }), bar({ barcodeFormat: 'CODE39', content: 'a_b' })]) {
    assert.doesNotMatch(convertToZPL([o], cfg), /\^B[C3E]N/, JSON.stringify(o.content));
    assert.doesNotMatch(convertToTSPL([o], cfg), /BARCODE /, JSON.stringify(o.content));
  }
});

test('QR trống: không sinh lệnh; QR có nội dung vẫn có', () => {
  assert.doesNotMatch(convertToZPL([qr({ content: '' })], cfg), /\^BQ/);
  assert.doesNotMatch(convertToTSPL([qr({ content: '  ' })], cfg), /QRCODE/);
  assert.match(convertToZPL([qr()], cfg), /\^BQN/);
  assert.match(convertToTSPL([qr()], cfg), /QRCODE /);
});

test('CODE128 giữ nguyên dữ liệu (kể cả ký tự điều khiển ZPL được thoát)', () => {
  assert.match(convertToZPL([bar({ content: 'AB^C~D_E' })], cfg), /\^FDAB_5EC_7ED_5FE\^FS/);
});
