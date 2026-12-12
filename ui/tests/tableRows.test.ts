import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tableToRows } from '../src/utils/tableFile.ts';

test('tiêu đề trống ở giữa: cột sau vẫn đọc đúng ô của mình', () => {
  const { headers, items } = tableToRows([['Mã', '', 'Giá'], ['A1', 'bỏ', '100'], ['A2', 'bỏ', '200']]);
  assert.deepEqual(headers, ['Mã', 'Giá']);
  assert.deepEqual(items, [{ 'Mã': 'A1', 'Giá': '100' }, { 'Mã': 'A2', 'Giá': '200' }]);
});

test('tiêu đề trùng tên được đánh số, không ghi đè nhau', () => {
  const { headers, items } = tableToRows([['Tên', 'Tên', 'Tên'], ['a', 'b', 'c']]);
  assert.deepEqual(headers, ['Tên', 'Tên (2)', 'Tên (3)']);
  assert.deepEqual(items, [{ 'Tên': 'a', 'Tên (2)': 'b', 'Tên (3)': 'c' }]);
});

test('bỏ dòng trống, ô thiếu thành chuỗi rỗng, tiêu đề số 0 vẫn giữ, rỗng thì không có cột', () => {
  const { headers, items } = tableToRows([[0, 'B'], [null, ''], ['x'], ['y', 'z']]);
  assert.deepEqual(headers, ['0', 'B']);
  assert.deepEqual(items, [{ '0': 'x', B: '' }, { '0': 'y', B: 'z' }]);
  assert.deepEqual(tableToRows([[]]).headers, []);
  assert.deepEqual(tableToRows([]).headers, []);
});
