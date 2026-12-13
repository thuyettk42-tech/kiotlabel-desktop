import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeBarcodeFormat, jsBarcodeFormat, jsBarcodeOptions, gs1CheckDigit, encodeExtraBarcode, encodeGs1128, barcodeModuleCount, barcodeNeedsBitmap, DEFAULT_BARCODE_FORMAT } from '../src/utils/barcodeFormats.ts';
import { estimateBarcodeModules, sanitizeObjects } from '../src/utils.ts';
import { needsRaster } from '../src/utils/printerBitmap.ts';
import { mapAiObjects } from '../src/utils/aiObjects.ts';
import type { LabelObject } from '../src/types.ts';
import { ensureMatrixLib, isMatrixLibLoaded, objectsUseMatrix, encodeMatrix, matrixRuns, matrixSvgPath, matrixViewHeight, matrixCellSize, isMatrixFormat, MATRIX_MAX_CHARS } from '../src/utils/matrixCodes.ts';

test('mặc định là CODE128; giá trị lạ về CODE128; UPC coi là UPC-A', () => {
  assert.equal(DEFAULT_BARCODE_FORMAT, 'CODE128');
  assert.equal(normalizeBarcodeFormat(undefined), 'CODE128');
  assert.equal(normalizeBarcodeFormat('AZTEC'), 'CODE128');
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
    { id: 'a', type: 'barcode', barcodeFormat: 'AZTEC', content: '1' },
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

test('D132: MSI, CODE93, GS1-128 được nhận diện, in thành ảnh, mặc định vẫn CODE128', () => {
  assert.equal(normalizeBarcodeFormat('msi'), 'MSI');
  assert.equal(normalizeBarcodeFormat('Code93'), 'CODE93');
  assert.equal(normalizeBarcodeFormat('GS1-128'), 'GS1128');
  assert.equal(normalizeBarcodeFormat('ean128'), 'GS1128');
  assert.equal(normalizeBarcodeFormat('GS1128'), 'GS1128');
  for (const f of ['MSI', 'CODE93', 'GS1128']) assert.equal(barcodeNeedsBitmap(f), true, f);
  assert.equal(barcodeNeedsBitmap('CODE128'), false);
  assert.deepEqual(jsBarcodeOptions('GS1128'), { format: 'CODE128', ean128: true });
  assert.deepEqual(jsBarcodeOptions('MSI'), { format: 'MSI10' });
  assert.deepEqual(jsBarcodeOptions('CODE128'), { format: 'CODE128' });
});

test('MSI: chỉ số, mã hóa thật bằng jsbarcode kèm số kiểm tra Mod 10', () => {
  assert.equal(encodeExtraBarcode('123456', 'MSI').valid, true);
  assert.equal(encodeExtraBarcode('12 34', 'MSI').encodedContent, '1234');
  assert.equal(encodeExtraBarcode('12A', 'MSI').valid, false);
  assert.equal(encodeExtraBarcode('', 'MSI').valid, false);
  // Đếm module bằng jsbarcode: MSI10 của 6 chữ số = 7 ký tự x 12 + 3 mở + 4 đóng = 91
  assert.equal(barcodeModuleCount('MSI', '123456'), 91);
});

test('CODE93: ký tự cơ bản cho vạch giống hệt CODE93 thường (số module 91 với ABC-12); chữ thường dùng ký tự dịch', () => {
  assert.equal(encodeExtraBarcode('ABC-12', 'CODE93').valid, true);
  assert.equal(barcodeModuleCount('CODE93', 'ABC-12'), 91);
  assert.equal(encodeExtraBarcode('abc', 'CODE93').valid, true);
  assert.ok((barcodeModuleCount('CODE93', 'abc') ?? 0) > 0);
  assert.equal(encodeExtraBarcode('Sữa', 'CODE93').valid, false);
  assert.equal(encodeExtraBarcode('', 'CODE93').valid, false);
});

test('GS1-128: nhập (AI)giá trị, kiểm độ dài AI cố định và tính lại số kiểm tra GTIN', () => {
  const ok = encodeGs1128('(01)08934563138165(17)261231');
  assert.equal(ok.valid, true);
  assert.equal(ok.encodedContent, '(01)08934563138165(17)261231');
  assert.equal(ok.notice, null);
  // GTIN sai số kiểm tra được sửa kèm thông báo
  const fixed = encodeGs1128('(01)08934563138160(17)261231');
  assert.equal(fixed.valid, true);
  assert.equal(fixed.encodedContent, '(01)08934563138165(17)261231');
  assert.match(String(fixed.notice), /0 → 5/);
  // AI thay đổi độ dài (10 = lô)
  const lot = encodeGs1128('(01)08934563138165(10)AB123');
  assert.equal(lot.valid, true);
  assert.equal(lot.encodedContent, '(01)08934563138165(10)AB123');
  // Sai: thiếu ngoặc, rỗng, độ dài AI cố định sai, ký tự lạ, giá trị rỗng
  for (const bad of ['', '0108934563138165', '(01)123', '(17)26123', '(10)', '(10)Sữa', '(99', '(01)08934563138165 (17)261231']) {
    assert.equal(encodeGs1128(bad).valid, false, JSON.stringify(bad));
  }
  // jsbarcode mã hóa được (có FNC1/AI): 277 module với ví dụ trên
  assert.equal(barcodeModuleCount('GS1128', '(01)12345678901231(17)251231'), 277);
});

test('D132: ba chuẩn mới đi qua ước lượng module và quyết định dựng ảnh cho máy in', () => {
  for (const f of ['MSI', 'CODE93', 'GS1128']) {
    assert.ok(estimateBarcodeModules(f, f === 'MSI' ? '123456' : f === 'GS1128' ? '(01)08934563138165' : 'ABC-12') > 0, f);
  }
  for (const f of ['MSI', 'CODE93', 'GS1128'] as const) {
    const o = [{ id: 'b', type: 'barcode', x: 0, y: 0, width: 30, height: 8, content: '1', barcodeFormat: f } as LabelObject];
    assert.equal(needsRaster(o[0]), true, f);
  }
  // AI/tệp cũ trả chuẩn lạ vẫn về CODE128
  const clean = sanitizeObjects([{ id: 'x', type: 'barcode', x: 0, y: 0, width: 10, height: 5, content: '1', barcodeFormat: 'AZTEC' } as unknown as LabelObject]);
  assert.equal(clean[0].barcodeFormat, 'CODE128');
});

test('D132: DataMatrix và PDF417 được nhận diện, in thành ảnh, không có jsbarcode', () => {
  assert.equal(normalizeBarcodeFormat('datamatrix'), 'DATAMATRIX');
  assert.equal(normalizeBarcodeFormat('DM'), 'DATAMATRIX');
  assert.equal(normalizeBarcodeFormat('pdf417'), 'PDF417');
  for (const f of ['DATAMATRIX', 'PDF417']) { assert.equal(barcodeNeedsBitmap(f), true, f); assert.equal(isMatrixFormat(f), true, f); }
  assert.equal(isMatrixFormat('CODE128'), false);
  assert.equal(normalizeBarcodeFormat('AZTEC'), 'CODE128'); // chuẩn chưa hỗ trợ vẫn về CODE128
});

test('mã 2D: thư viện nạp theo yêu cầu, chưa nạp thì báo loading (không nhớ đệm) và coi dữ liệu là hợp lệ', async () => {
  assert.equal(isMatrixLibLoaded(), false);
  assert.deepEqual(encodeMatrix('DATAMATRIX', 'ABC123'), { ok: false, error: 'loading' });
  assert.equal(encodeExtraBarcode('ABC123', 'DATAMATRIX').valid, true); // chưa kiểm được, nơi vẽ sẽ chờ thư viện
  assert.equal(encodeExtraBarcode('', 'DATAMATRIX').valid, false); // trống vẫn bị từ chối
  assert.equal(objectsUseMatrix([{ type: 'barcode', barcodeFormat: 'pdf417' }]), true);
  assert.equal(objectsUseMatrix([{ type: 'barcode', barcodeFormat: 'DM' }]), true);
  assert.equal(objectsUseMatrix([{ type: 'barcode', barcodeFormat: 'CODE128' }, { type: 'text' }, { type: 'qrcode', barcodeFormat: 'DATAMATRIX' }]), false);
  await ensureMatrixLib();
  assert.equal(isMatrixLibLoaded(), true);
  await ensureMatrixLib(); // gọi lại không sao
  assert.equal(encodeMatrix('DATAMATRIX', 'ABC123').ok, true);
});

test('DataMatrix: ma trận vuông chuẩn ECC 200 (số cột bằng số hàng), tiếng Việt mã hóa được', () => {
  const a = encodeMatrix('DATAMATRIX', 'ABC123');
  assert.ok(a.ok);
  if (a.ok) { assert.equal(a.code.w, a.code.h); assert.equal(a.code.rowScale, 1); assert.equal(a.code.pixs.length, a.code.w * a.code.h); }
  const vn = encodeMatrix('DATAMATRIX', 'Sữa tươi 123');
  assert.ok(vn.ok);
  // Nội dung dài hơn thì ma trận lớn hơn
  const big = encodeMatrix('DATAMATRIX', 'X'.repeat(200));
  assert.ok(a.ok && big.ok && big.code.w > a.code.w);
  // Viền tìm kiếm của DataMatrix: cột đầu đen toàn bộ và hàng cuối đen toàn bộ (L-pattern)
  if (a.ok) {
    for (let y = 0; y < a.code.h; y++) assert.equal(a.code.pixs[y * a.code.w], 1, 'cột trái đen');
    for (let x = 0; x < a.code.w; x++) assert.equal(a.code.pixs[(a.code.h - 1) * a.code.w + x], 1, 'hàng dưới đen');
  }
});

test('PDF417: mỗi hàng cao 3 điểm, bề rộng gồm vạch bắt đầu và kết thúc, tiếng Việt mã hóa được', () => {
  const p = encodeMatrix('PDF417', 'HELLO PDF417 12345');
  assert.ok(p.ok);
  if (p.ok) {
    assert.equal(p.code.rowScale, 3);
    assert.equal(p.code.pixs.length, p.code.w * p.code.h);
    assert.equal((p.code.w - 69) % 17, 0, 'bề rộng = 69 + 17 x số cột dữ liệu');
    // Mỗi hàng bắt đầu bằng mẫu start 81111113 (đen 8) và kết thúc bằng mẫu stop (đen 7 rồi đen 1)
    for (let y = 0; y < p.code.h; y++) {
      const row = Array.from(p.code.pixs.slice(y * p.code.w, (y + 1) * p.code.w));
      assert.deepEqual(row.slice(0, 8), [1, 1, 1, 1, 1, 1, 1, 1], `hàng ${y} start`);
    }
  }
  assert.ok(encodeMatrix('PDF417', 'Sữa tươi 1 lít').ok);
});

test('mã 2D: dữ liệu trống hoặc quá dài bị từ chối, không ném lỗi', () => {
  assert.deepEqual(encodeMatrix('DATAMATRIX', '   '), { ok: false, error: 'empty' });
  assert.deepEqual(encodeMatrix('PDF417', ''), { ok: false, error: 'empty' });
  assert.deepEqual(encodeMatrix('DATAMATRIX', 'x'.repeat(MATRIX_MAX_CHARS.DATAMATRIX + 1)), { ok: false, error: 'too-long' });
  assert.equal(encodeExtraBarcode('', 'DATAMATRIX').valid, false);
  assert.equal(encodeExtraBarcode('x'.repeat(3000), 'PDF417').valid, false);
  const ok = encodeExtraBarcode('Mã hàng 001', 'DATAMATRIX');
  assert.equal(ok.valid, true);
  assert.equal(ok.encodedContent, 'Mã hàng 001'); // giữ nguyên dữ liệu người dùng
});

test('mã 2D: đường dẫn SVG, đoạn đen và cỡ ô trong khung', () => {
  const a = encodeMatrix('DATAMATRIX', 'ABC123');
  const p = encodeMatrix('PDF417', 'HELLO PDF417 12345');
  assert.ok(a.ok && p.ok);
  if (!a.ok || !p.ok) return;
  const blackCount = (c: { pixs: Uint8Array }) => c.pixs.reduce((s, v) => s + v, 0);
  assert.equal(matrixRuns(a.code).reduce((s, r) => s + r.len, 0), blackCount(a.code), 'tổng đoạn đen = số điểm đen');
  assert.match(matrixSvgPath(a.code), /^M\d+ \d+h\d+v1h-\d+z/);
  assert.match(matrixSvgPath(p.code), /v3h-\d+z/); // PDF417: hàng cao 3
  assert.equal(matrixViewHeight(a.code), a.code.h);
  assert.equal(matrixViewHeight(p.code), p.code.h * 3);
  // DataMatrix: điểm vuông, vừa khít cạnh ngắn (khung 30 x 10 mm -> cạnh 10 mm)
  const c = matrixCellSize('DATAMATRIX', a.code, 30, 10);
  assert.ok(Math.abs(c.cx * a.code.w - 10) < 1e-9 && c.cx === c.cy);
  // PDF417 kéo giãn kín khung
  const q = matrixCellSize('PDF417', p.code, 60, 12);
  assert.ok(Math.abs(q.cx * p.code.w - 60) < 1e-9 && Math.abs(q.cy * p.code.h - 12) < 1e-9);
});
