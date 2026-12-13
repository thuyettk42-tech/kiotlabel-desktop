import { test } from 'node:test';
import assert from 'node:assert/strict';
import { qrLevel, DEFAULT_QR_LEVEL } from '../src/utils';
import { convertToZPL } from '../src/utils/zplGenerator';
import { convertToTSPL } from '../src/utils/tsplGenerator';
import type { LabelObject } from '../src/types';

const qr = (extra: Partial<LabelObject> = {}): LabelObject => ({
  id: 'q1', type: 'qrcode', x: 0, y: 0, width: 12, height: 12, content: 'https://kiotviet.vn', ...extra,
} as LabelObject);
const cfg = { dpi: 203, labelWidthMm: 40, labelHeightMm: 30 };

test('mặc định QR là H và giá trị lạ về H', () => {
  assert.equal(DEFAULT_QR_LEVEL, 'H');
  assert.equal(qrLevel({}), 'H');
  assert.equal(qrLevel({ qrErrorCorrection: 'X' as any }), 'H');
  assert.equal(qrLevel({ qrErrorCorrection: 'M' }), 'M');
});

test('ZPL và TSPL dùng cùng mức sửa lỗi với màn hình (mặc định H)', () => {
  assert.match(convertToZPL([qr()], cfg), /\^FDHA,/);
  assert.match(convertToTSPL([qr()], cfg), /QRCODE \d+,\d+,H,/);
});

test('mức QR chọn tay được giữ nguyên ở ZPL và TSPL', () => {
  for (const l of ['L', 'M', 'Q', 'H'] as const) {
    assert.match(convertToZPL([qr({ qrErrorCorrection: l })], cfg), new RegExp(`\\^FD${l}A,`));
    assert.match(convertToTSPL([qr({ qrErrorCorrection: l })], cfg), new RegExp(`QRCODE \\d+,\\d+,${l},`));
  }
});
