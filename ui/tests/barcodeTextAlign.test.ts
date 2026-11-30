import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveBarcodeTextAlign } from '../src/utils/barcodeTextAlign.ts';

test('chọn rõ canh trái/giữa/phải thì dùng đúng lựa chọn, bỏ qua điểm gốc chữ', () => {
  assert.equal(resolveBarcodeTextAlign('left', 'center'), 'left');
  assert.equal(resolveBarcodeTextAlign('center', 'top-left'), 'center');
  assert.equal(resolveBarcodeTextAlign('right', 'bottom-left'), 'right');
});

test('chưa chọn thì suy ra từ điểm gốc chữ như trước (tem cũ không đổi hình)', () => {
  assert.equal(resolveBarcodeTextAlign(undefined, 'top-left'), 'left');
  assert.equal(resolveBarcodeTextAlign(undefined, 'center-left'), 'left');
  assert.equal(resolveBarcodeTextAlign(undefined, 'bottom-right'), 'right');
  assert.equal(resolveBarcodeTextAlign(undefined, 'center'), 'center');
  assert.equal(resolveBarcodeTextAlign(undefined, 'top-center'), 'center');
  assert.equal(resolveBarcodeTextAlign(undefined, undefined), 'center');
});
