import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rollColumns, planRollRows, rollTotalLabels, MAX_ROW_COPIES } from '../src/utils/printerRoll';
import { convertToZPL, convertRollRowToZPL } from '../src/utils/zplGenerator';
import { convertToTSPL, convertRollRowToTSPL } from '../src/utils/tsplGenerator';
import { buildPages } from '../src/utils/vectorPdf/pages';
import type { LabelObject } from '../src/types';

const txt = (content: string, o: Partial<LabelObject> = {}): LabelObject => ({
  id: 't1', type: 'text', x: -15, y: -10, width: 20, height: 6, content, fontSize: 10, textAlign: 'left', textFlowOrigin: 'top-left', isCenterRelative: false, ...o,
} as LabelObject);
const bar = (content: string): LabelObject => ({ id: 'b1', type: 'barcode', x: -13, y: -2, width: 28, height: 8, content, barcodeFormat: 'CODE128', displayValue: true, isCenterRelative: false } as LabelObject);
const sheet = { cols: 3, colGap: 2, rollSideMargin: 1, rollMarginRight: 1 };
const cfg = { dpi: 203, labelWidthMm: 30, labelHeightMm: 20 };

test('rollColumns: một cột giữ nguyên hành vi cũ (rộng đúng khổ tem, không cộng lề)', () => {
  const r = rollColumns(40, { cols: 1, colGap: 5, rollSideMargin: 3 });
  assert.deepEqual(r, { cols: 1, totalWidthMm: 40, offsetsMm: [0] });
  assert.deepEqual(rollColumns(40, undefined), { cols: 1, totalWidthMm: 40, offsetsMm: [0] });
});

test('rollColumns: nhiều cột = cột x rộng + khoảng cách + hai lề, ô đặt sau lề trái', () => {
  const r = rollColumns(30, sheet);
  assert.equal(r.cols, 3);
  assert.equal(r.totalWidthMm, 3 * 30 + 2 * 2 + 1 + 1); // 96
  assert.deepEqual(r.offsetsMm, [1, 33, 65]);
  // Lề phải riêng
  assert.equal(rollColumns(30, { ...sheet, rollMarginRight: 4 }).totalWidthMm, 99);
});

test('rollColumns: giá trị không hợp lệ không làm vỡ', () => {
  assert.equal(rollColumns(30, { cols: 0 }).cols, 1);
  assert.equal(rollColumns(30, { cols: NaN as unknown as number }).cols, 1);
  assert.equal(rollColumns(30, { cols: 2, colGap: -5 }).offsetsMm[1], 1 + 30); // khoảng cách âm coi như 0
});

test('khớp hình học PDF cuộn (cùng bề rộng và cùng vị trí ô)', () => {
  const r = rollColumns(30, sheet);
  const pages = buildPages({ width: 30, height: 20 }, sheet as never, 7);
  assert.equal(pages[0].widthMm, r.totalWidthMm);
  assert.deepEqual(pages[0].cells.map((c) => c.x), r.offsetsMm);
  assert.equal(pages.length, planRollRows([7], 3).reduce((n, r) => n + r.copies, 0)); // cùng số hàng in với PDF cuộn (7 tem / 3 cột = 3 hàng)
});

test('planRollRows: số tem không chia hết cho số cột thì hàng cuối ít ô hơn', () => {
  const rows = planRollRows([5], 3);
  assert.deepEqual(rows, [{ cells: [0, 0, 0], copies: 1 }, { cells: [0, 0], copies: 1 }]);
  assert.equal(rollTotalLabels(rows), 5);
});

test('planRollRows: hàng đầy giống nhau được gộp, không bung từng tem', () => {
  const rows = planRollRows([100], 3);
  assert.deepEqual(rows, [{ cells: [0, 0, 0], copies: 33 }, { cells: [0], copies: 1 }]);
  assert.equal(rollTotalLabels(rows), 100);
  // Lô khổng lồ vẫn nhẹ và không vượt 9999 mỗi lần
  const big = planRollRows([400000], 2);
  assert.ok(big.every((r) => r.copies <= MAX_ROW_COPIES));
  assert.equal(rollTotalLabels(big), 400000);
  assert.ok(big.length < 100);
});

test('planRollRows: nhiều lô (Excel) giữ thứ tự, ô lấp tiếp sang lô kế như PDF cuộn', () => {
  // lô0 x2, lô1 x1, lô2 x4, cột = 3 -> [0,0,1] [2,2,2] [2]
  const rows = planRollRows([2, 1, 4], 3);
  assert.deepEqual(rows, [{ cells: [0, 0, 1], copies: 1 }, { cells: [2, 2, 2], copies: 1 }, { cells: [2], copies: 1 }]);
  assert.equal(rollTotalLabels(rows), 7);
  assert.deepEqual(planRollRows([], 3), []);
  assert.deepEqual(planRollRows([0, 2], 2), [{ cells: [1, 1], copies: 1 }]);
});

test('ZPL nhiều cột: ^PW là cả cuộn, mỗi ô một ^FO dịch đúng khoảng cột, ^PQ là số hàng', () => {
  const r = rollColumns(30, sheet);
  const cell = { objs: [txt('A')] };
  const out = convertRollRowToZPL([cell, cell, cell], { ...cfg, totalWidthMm: r.totalWidthMm, offsetsMm: r.offsetsMm }, 4);
  const dots = (mm: number) => Math.round((mm * 203) / 25.4);
  assert.match(out, new RegExp(`\\^PW${dots(96)}\\n`));
  assert.match(out, /\^LL\d+\n/);
  const fo = [...out.matchAll(/\^FO(\d+),(\d+)/g)].map((m) => Number(m[1]));
  assert.deepEqual(fo, [dots(1), dots(33), dots(65)]);
  assert.equal((out.match(/\^XA/g) || []).length, 1); // một lần in = một hàng
  assert.match(out, /\^PQ4,0,1,N/);
});

test('ZPL nhiều cột: mỗi ô giữ dữ liệu riêng (Excel khác nhau theo ô)', () => {
  const r = rollColumns(30, { ...sheet, cols: 2 });
  const out = convertRollRowToZPL([{ objs: [txt('AAA'), bar('111')] }, { objs: [txt('BBB'), bar('222')] }], { ...cfg, totalWidthMm: r.totalWidthMm, offsetsMm: r.offsetsMm });
  assert.ok(out.indexOf('^FDAAA') < out.indexOf('^FD111'));
  assert.ok(out.indexOf('^FD111') < out.indexOf('^FDBBB'));
  assert.ok(out.indexOf('^FDBBB') < out.indexOf('^FD222'));
  assert.doesNotMatch(out, /\^PQ/); // một lần in
});

test('ZPL nhiều cột: ảnh dựng sẵn và ảnh nền cũng dịch theo ô (không dồn về ô đầu)', () => {
  const bmp = { width: 8, height: 2, data: new Uint8Array([0xff, 0x00]), x: 5, y: 3 } as never;
  const obj = { id: 'img', type: 'image', x: 0, y: 0, width: 5, height: 2, content: '', isCenterRelative: false } as LabelObject;
  const r = rollColumns(30, { ...sheet, cols: 2 });
  const out = convertRollRowToZPL(
    [{ objs: [obj], bitmaps: { img: bmp }, background: bmp }, { objs: [obj], bitmaps: { img: bmp }, background: bmp }],
    { ...cfg, totalWidthMm: r.totalWidthMm, offsetsMm: r.offsetsMm },
  );
  const dots = (mm: number) => Math.round((mm * 203) / 25.4);
  const fo = [...out.matchAll(/\^FO(\d+),(\d+)/g)].map((m) => Number(m[1]));
  assert.deepEqual(fo, [5 + dots(1), 5 + dots(1), 5 + dots(33), 5 + dots(33)]); // nền + ảnh của ô 0, rồi ô 1
});

test('TSPL nhiều cột: SIZE là cả cuộn, toạ độ dịch theo ô, PRINT là số hàng', () => {
  const r = rollColumns(30, sheet);
  const cell = { objs: [txt('A'), bar('123')] };
  const out = convertRollRowToTSPL([cell, cell, cell], { ...cfg, gapMm: 3, totalWidthMm: r.totalWidthMm, offsetsMm: r.offsetsMm }, 5);
  const dots = (mm: number) => Math.round((mm * 203) / 25.4);
  assert.match(out, /^SIZE 96 mm, 20 mm\n/);
  const tx = [...out.matchAll(/^TEXT (\d+),/gm)].map((m) => Number(m[1]));
  assert.deepEqual(tx, [dots(1), dots(33), dots(65)]);
  const bx = [...out.matchAll(/^BARCODE (\d+),/gm)].map((m) => Number(m[1]));
  assert.deepEqual(bx, [dots(1) + dots(2), dots(33) + dots(2), dots(65) + dots(2)]);
  assert.match(out, /PRINT 5,1\n$/);
});

test('TSPL: bề rộng cuộn lẻ được ghi gọn (tối đa 2 chữ số thập phân)', () => {
  const out = convertRollRowToTSPL([{ objs: [txt('A')] }], { ...cfg, totalWidthMm: 81.3333333, offsetsMm: [0] });
  assert.match(out, /^SIZE 81\.33 mm, 20 mm\n/);
});

test('một cột: kết quả giống hệt đường cũ (convertToZPL/convertToTSPL không đổi)', () => {
  const o = [txt('Hello'), bar('999')];
  const r = rollColumns(30, { cols: 1 });
  assert.equal(convertRollRowToZPL([{ objs: o }], { ...cfg, totalWidthMm: r.totalWidthMm, offsetsMm: r.offsetsMm }, 3), convertToZPL(o, cfg, 3));
  assert.equal(convertRollRowToTSPL([{ objs: o }], { ...cfg, totalWidthMm: r.totalWidthMm, offsetsMm: r.offsetsMm }, 3), convertToTSPL(o, cfg, 3));
});
