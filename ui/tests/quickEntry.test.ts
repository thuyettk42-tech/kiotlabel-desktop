import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listQuickFields, setQuickValue } from '../src/utils/quickEntry.ts';
import type { LabelObject } from '../src/types.ts';

const o = (over: Partial<LabelObject>): LabelObject => ({ id: 'x', type: 'text', x: 0, y: 0, width: 30, height: 8, content: '', ...over } as LabelObject);

test('listQuickFields: chữ, mã vạch, QR; bỏ ảnh/hình khối và ngày giờ tự động', () => {
  const objs = [
    o({ id: 'img', type: 'image' }),
    o({ id: 'shp', type: 'shape' }),
    o({ id: 'clock', type: 'text', dataFormatType: 'datetime', useSystemTime: true }),
    o({ id: 'a', type: 'text', content: 'Sữa' }),
    o({ id: 'b', type: 'barcode', content: '893' }),
    o({ id: 'q', type: 'qrcode', content: 'x' }),
  ];
  assert.deepEqual(listQuickFields(objs).map((f) => f.id).sort(), ['a', 'b', 'q']);
});

test('listQuickFields: xếp trên xuống dưới, cùng hàng thì trái sang phải; đánh số theo loại', () => {
  const objs = [
    o({ id: 'giaa', type: 'text', y: 10, x: 5 }),
    o({ id: 'ten', type: 'text', y: -12, x: 0 }),
    o({ id: 'giab', type: 'text', y: 10.2, x: -5 }),
    o({ id: 'ma', type: 'barcode', y: 0, x: 0 }),
  ];
  const f = listQuickFields(objs);
  assert.deepEqual(f.map((x) => x.id), ['ten', 'ma', 'giab', 'giaa']);
  const texts = f.filter((x) => x.type === 'text');
  assert.deepEqual(texts.map((x) => x.index), [1, 2, 3]);
  assert.ok(texts.every((x) => x.countOfType === 3));
  assert.equal(f.find((x) => x.type === 'barcode')!.countOfType, 1);
});

test('listQuickFields: đối tượng gán cột Excel được đánh dấu bị khóa', () => {
  const f = listQuickFields([o({ id: 'g', excelColumn: 'Giá bán', content: '1' }), o({ id: 'h' })]);
  assert.equal(f.find((x) => x.id === 'g')!.boundColumn, 'Giá bán');
  assert.equal(f.find((x) => x.id === 'h')!.boundColumn, undefined);
});

test('listQuickFields: nội dung không phải chuỗi không làm sập', () => {
  const f = listQuickFields([o({ id: 'n', content: undefined as unknown as string })]);
  assert.equal(f[0].content, '');
});

test('setQuickValue: chỉ đổi đúng đối tượng; không đổi thì trả đúng mảng cũ', () => {
  const objs = [o({ id: 'a', content: 'x' }), o({ id: 'b', content: 'y' })];
  const next = setQuickValue(objs, 'a', 'z');
  assert.equal(next[0].content, 'z');
  assert.equal(next[1], objs[1]);
  assert.equal(objs[0].content, 'x', 'không sửa mảng gốc');
  assert.equal(setQuickValue(objs, 'a', 'x'), objs);
  assert.equal(setQuickValue(objs, 'khong-co', 'z'), objs);
});
