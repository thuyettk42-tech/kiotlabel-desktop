/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { LabelObject } from '../types';

// Thay nội dung đối tượng bằng giá trị cột Excel của một dòng (hàm thuần, test được bằng node).
// - Đối tượng có `excelColumn` mà dòng có cột đó: nội dung = giá trị ô.
// - `hideWhenEmpty` (D120): nếu ô sau khi bỏ khoảng trắng là rỗng thì đối tượng bị LOẠI khỏi kết quả (không in, không hiện khi xem trước).
//   Chỉ áp dụng khi `hideEmpty` bật; bàn thiết kế gọi với `hideEmpty = false` để người dùng vẫn thấy và chọn được đối tượng.
// - Cột không có trong dòng (bị đổi tên/xóa): giữ nội dung tĩnh cũ, KHÔNG ẩn.
export function resolveRowObjects(
  objs: LabelObject[],
  row: Record<string, string> | undefined,
  hideEmpty: boolean,
): LabelObject[] {
  if (!row) return objs;
  const out: LabelObject[] = [];
  for (const obj of objs) {
    if (obj.excelColumn && row[obj.excelColumn] !== undefined) {
      const content = String(row[obj.excelColumn] ?? '');
      if (hideEmpty && obj.hideWhenEmpty === true && content.trim() === '') continue;
      out.push({ ...obj, content });
    } else {
      out.push(obj);
    }
  }
  return out;
}
