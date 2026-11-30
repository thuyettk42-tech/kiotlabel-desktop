import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rollMargins } from '../src/utils/rollMargins.ts';
import { buildPages } from '../src/utils/vectorPdf/pages.ts';
import type { SheetLayoutConfig } from '../src/types.ts';

const base: SheetLayoutConfig = {
  mode: 'thermal', paperSize: 'A4', customWidth: 210, customHeight: 297, orientation: 'portrait',
  marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0, rows: 1, cols: 1, rowGap: 0, colGap: 0,
  showBorder: false, borderWidth: 1, borderRadius: 0
};
const label = { width: 40, height: 30 };

test('lề cuộn tem: mặc định 1 mm hai bên; cấu hình cũ chỉ có một lề thì phải = trái', () => {
  assert.deepEqual(rollMargins(undefined), { left: 1, right: 1 });
  assert.deepEqual(rollMargins({ rollSideMargin: 3 }), { left: 3, right: 3 });
  assert.deepEqual(rollMargins({ rollSideMargin: 3, rollMarginRight: 0 }), { left: 3, right: 0 });
  assert.deepEqual(rollMargins({ rollMarginRight: 5 }), { left: 1, right: 5 });
});

test('cuộn tem: lề trái và phải khác nhau -> rộng = tem + trái + phải, tem lệch đúng bên', () => {
  const pages = buildPages(label, { ...base, rollSideMargin: 3, rollMarginRight: 1 }, 1);
  assert.equal(pages[0].widthMm, 40 + 3 + 1);
  assert.equal(pages[0].cells[0].x, 3);
});
