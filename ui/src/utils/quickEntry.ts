/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { LabelObject } from '../types';

// "Nhập nhanh": gom nội dung của các đối tượng chữ/mã vạch/QR thành một danh sách ô nhập để gõ rồi in ngay, không cần Excel.
// Hàm thuần, test được bằng node.

export type QuickFieldType = 'text' | 'barcode' | 'qrcode';

export interface QuickField {
  id: string;
  type: QuickFieldType;
  /** Thứ tự (từ 1) trong cùng loại, xếp từ trên xuống dưới rồi trái sang phải. */
  index: number;
  /** Số thành phần cùng loại (để biết có cần đánh số trong nhãn không). */
  countOfType: number;
  content: string;
  /** Có giá trị lấy từ cột Excel: ô nhập bị khóa, nội dung lấy theo từng dòng dữ liệu. */
  boundColumn?: string;
}

const QUICK_TYPES: QuickFieldType[] = ['text', 'barcode', 'qrcode'];

/** Chữ lấy giờ hệ thống lúc in (ngày giờ tự động): không có gì để gõ. */
const isAutoClock = (o: LabelObject) => o.dataFormatType === 'datetime' && o.useSystemTime === true;

export function listQuickFields(objects: LabelObject[]): QuickField[] {
  const eligible = objects.filter((o) => QUICK_TYPES.includes(o.type as QuickFieldType) && !isAutoClock(o));
  // Trên xuống dưới (làm tròn 1 mm để hai ô cùng hàng xếp trái sang phải), rồi trái sang phải
  const sorted = [...eligible].sort((a, b) => Math.round(a.y) - Math.round(b.y) || a.x - b.x);
  const counts: Record<string, number> = {};
  for (const o of sorted) counts[o.type] = (counts[o.type] ?? 0) + 1;
  const seen: Record<string, number> = {};
  return sorted.map((o) => {
    seen[o.type] = (seen[o.type] ?? 0) + 1;
    const f: QuickField = {
      id: o.id,
      type: o.type as QuickFieldType,
      index: seen[o.type],
      countOfType: counts[o.type],
      content: typeof o.content === 'string' ? o.content : '',
    };
    if (o.excelColumn) f.boundColumn = o.excelColumn;
    return f;
  });
}

/** Đặt nội dung một đối tượng; không đổi đối tượng nào khác. Id không tồn tại hoặc nội dung không đổi thì trả đúng danh sách cũ. */
export function setQuickValue(objects: LabelObject[], id: string, value: string): LabelObject[] {
  let changed = false;
  const next = objects.map((o) => {
    if (o.id !== id || o.content === value) return o;
    changed = true;
    return { ...o, content: value };
  });
  return changed ? next : objects;
}
