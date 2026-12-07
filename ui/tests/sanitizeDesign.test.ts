import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SHEET_CONFIG, sanitizeSheetConfig, sanitizeExcelColumns, sanitizeExcelData, compactRowsToObjects, sanitizeTab, sanitizeSavedDesigns,
} from '../src/utils/sanitizeDesign.ts';

test('sanitizeSheetConfig: thiếu/hỏng thì về mặc định, số bị kẹp, giá trị lạ bị loại, không sinh NaN', () => {
  assert.deepEqual(sanitizeSheetConfig(undefined), DEFAULT_SHEET_CONFIG);
  assert.deepEqual(sanitizeSheetConfig('abc'), DEFAULT_SHEET_CONFIG);
  const c = sanitizeSheetConfig({ mode: 'x', paperSize: 'A3', rows: '3.6', cols: -5, marginTop: 'lạ', rowGap: 1e9, orientation: 'landscape', showBorder: 'yes' });
  assert.equal(c.mode, 'thermal');
  assert.equal(c.paperSize, 'A4');
  assert.equal(c.rows, 4);
  assert.equal(c.cols, 1);
  assert.equal(c.marginTop, DEFAULT_SHEET_CONFIG.marginTop);
  assert.equal(c.rowGap, 200);
  assert.equal(c.orientation, 'landscape');
  assert.equal(c.showBorder, false);
  for (const [k, v] of Object.entries(c)) if (typeof v === 'number') assert.ok(Number.isFinite(v), k);
});

test('sanitizeSheetConfig: cấu hình cũ không có hai lề cuộn thì giữ "không có"', () => {
  const { rollSideMargin, ...old } = DEFAULT_SHEET_CONFIG;
  const c = sanitizeSheetConfig(old);
  assert.equal('rollSideMargin' in c, false);
  assert.equal('rollMarginRight' in c, false);
  assert.equal(sanitizeSheetConfig({ ...old, rollSideMargin: 3, rollMarginRight: 'x' }).rollSideMargin, 3);
});

test('Excel: cột phải là mảng chuỗi duy nhất; dòng nén không phải mảng bị bỏ; null thành chuỗi rỗng', () => {
  assert.deepEqual(sanitizeExcelColumns('Tên'), []);
  assert.deepEqual(sanitizeExcelColumns(['A', 'A', '', 5, null, { x: 1 }, 'B']), ['A', '5', 'B']);
  assert.deepEqual(sanitizeExcelData([{ a: 1 }, null, 'x', [1], { b: 2 }]), [{ a: 1 }, { b: 2 }]);
  assert.deepEqual(sanitizeExcelData({}), []);
  assert.deepEqual(compactRowsToObjects([['x', 1], null, 'bad', ['y']], ['Tên', 'Giá']), [{ Tên: 'x', Giá: '1' }, { Tên: 'y', Giá: '' }]);
  assert.deepEqual(compactRowsToObjects('x', ['A']), []);
});

test('sanitizeTab: tab thiếu labelConfig/sheetConfig/excel vẫn thành tab hợp lệ; lịch sử đi qua sanitizeObjects', () => {
  assert.equal(sanitizeTab(null, 0, 'Mẫu'), null);
  assert.equal(sanitizeTab([], 0, 'Mẫu'), null);
  const tab = sanitizeTab({
    id: 5, objects: [{ type: 'text', id: 'a', x: 'q' }], excelData: 'bad', excelColumns: { a: 1 }, currentExcelRowIndex: 99,
    past: [[{ type: 'virus' }, { type: 'qrcode', id: 'b', content: 'z' }], 'bad'], future: 'bad', printCopies: 'abc', printQuantityMode: 'zzz', selectedIds: ['a', 3],
  }, 2, 'Mẫu')!;
  assert.ok(tab.id.startsWith('tab-fix-2-'));
  assert.equal(tab.labelConfig.name, 'Mẫu');
  assert.equal(tab.labelConfig.width, 65);
  assert.deepEqual(tab.sheetConfig, DEFAULT_SHEET_CONFIG);
  assert.deepEqual(tab.excelData, []);
  assert.deepEqual(tab.excelColumns, []);
  assert.equal(tab.currentExcelRowIndex, 0);
  assert.equal(tab.objects[0].x, 0);
  assert.equal(tab.past.length, 2);
  assert.deepEqual(tab.past[0].map((o) => o.type), ['qrcode'], 'lịch sử bị lọc như đối tượng thường');
  assert.deepEqual(tab.past[1], []);
  assert.deepEqual(tab.future, []);
  assert.equal(tab.printCopies, 24);
  assert.equal(tab.printQuantityMode, 'constant');
  assert.deepEqual(tab.selectedIds, ['a']);
});

test('sanitizeTab: chỉ số dòng Excel được kẹp vào số dòng hiện có', () => {
  const tab = sanitizeTab({ id: 't', labelConfig: { name: 'n', width: 50, height: 30 }, excelData: [{ a: 1 }, { a: 2 }], currentExcelRowIndex: 7 }, 0, 'Mẫu')!;
  assert.equal(tab.currentExcelRowIndex, 1);
});

test('sanitizeSavedDesigns: không phải mảng thì rỗng; bỏ phần tử không có tên; tối đa 20', () => {
  assert.deepEqual(sanitizeSavedDesigns({}), []);
  assert.deepEqual(sanitizeSavedDesigns('x'), []);
  assert.equal(sanitizeSavedDesigns([{ name: 'a' }, null, { name: 5 }, [], { name: 'b' }]).length, 2);
  assert.equal(sanitizeSavedDesigns(Array.from({ length: 30 }, (_, i) => ({ name: `m${i}` }))).length, 20);
});
