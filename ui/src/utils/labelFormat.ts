/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Đọc số và ngày từ ô chữ (Excel/CSV) để định dạng trên tem. Hàm thuần, test được bằng node.

/**
 * Đọc số từ chuỗi có thể kèm đơn vị/ký hiệu ("25.000đ", "1.500.000", "1,5kg", "1,234.56", "-3").
 * Quy ước (khớp `parseQuantity` ở printLimits.ts, thói quen Việt Nam):
 * - Có cả "." và ",": dấu đứng SAU CÙNG là dấu thập phân, dấu kia ngăn nghìn ("1.234,56" = 1234.56; "1,234.56" = 1234.56).
 * - Chỉ một loại dấu, xuất hiện NHIỀU lần: ngăn nghìn ("1.500.000" = 1500000).
 * - Chỉ một dấu, sau nó đúng 3 chữ số và phần nguyên là 1 đến 3 chữ số không bắt đầu bằng 0: ngăn nghìn ("25.000" = 25000, "1,500" = 1500).
 *   Phần nguyên bắt đầu bằng 0 ("0.500") hoặc sau dấu không phải 3 chữ số ("12.5", "1,5") thì là thập phân.
 * Trả null nếu không có chữ số nào.
 */
export function parseLabelNumber(raw: string): number | null {
  const s = String(raw ?? '').replace(/[^\d.,-]/g, '').replace(/(?!^)-/g, '');
  const m = s.match(/^(-?)([\d.,]*)$/);
  if (!m || !/\d/.test(m[2])) return null;
  const neg = m[1] === '-' ? -1 : 1;
  let body = m[2].replace(/^[.,]+|[.,]+$/g, '');
  if (body === '') return null;
  const lastDot = body.lastIndexOf('.');
  const lastComma = body.lastIndexOf(',');
  let value: string;
  if (lastDot >= 0 && lastComma >= 0) {
    const decSep = lastDot > lastComma ? '.' : ',';
    const thouSep = decSep === '.' ? ',' : '.';
    value = body.split(thouSep).join('').replace(decSep, '.');
  } else if (lastDot >= 0 || lastComma >= 0) {
    const sep = lastDot >= 0 ? '.' : ',';
    const parts = body.split(sep);
    const isThousands = parts.length > 2
      || (/^[1-9]\d{0,2}$/.test(parts[0]) && /^\d{3}$/.test(parts[1]));
    value = isThousands ? parts.join('') : parts.join('.');
  } else {
    value = body;
  }
  const n = parseFloat(value);
  return Number.isFinite(n) ? neg * n : null;
}

/** Số ngày lệch hợp lệ: số nguyên trong [-3650, 3650]; giá trị lạ (chữ, NaN, vô cực) coi là 0. */
export function clampOffsetDays(v: unknown): number {
  const n = typeof v === 'number' ? v : parseFloat(String(v));
  if (!Number.isFinite(n)) return 0;
  return Math.max(-3650, Math.min(3650, Math.trunc(n)));
}

/** Ngày giờ hiện tại cộng/trừ `offsetDays` ngày (giữ nguyên giờ phút; qua tháng/năm đúng lịch). Không sửa `now`. */
export function shiftDays(now: Date, offsetDays: unknown): Date {
  const n = clampOffsetDays(offsetDays);
  const d = new Date(now.getTime());
  if (n !== 0) d.setDate(d.getDate() + n);
  return d;
}

/**
 * Đọc ngày giờ từ chuỗi. Dạng "ngày/tháng/năm" (dấu / hoặc -, có thể kèm giờ) luôn đọc THEO THÓI QUEN VIỆT NAM:
 * ngày trước tháng ("05/06/2026" = 5 tháng 6). Trước đây `Date.parse` đọc kiểu Mỹ nên các ngày có ngày ≤ 12 bị đảo thành tháng.
 * Các dạng còn lại (ISO "2026-06-05", "June 5, 2026"...) dùng `Date.parse`. Ngày không có thật ("31/02/2026") trả null.
 */
export function parseLabelDate(raw: string): Date | null {
  if (!raw) return null;
  const s = String(raw).trim();
  const dmY = s.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})(?:[ T]+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?$/);
  if (dmY) {
    const day = parseInt(dmY[1], 10);
    const month = parseInt(dmY[2], 10) - 1;
    let year = parseInt(dmY[3], 10);
    if (dmY[3].length <= 2) year += year < 50 ? 2000 : 1900;
    const hour = dmY[4] ? parseInt(dmY[4], 10) : 0;
    const minute = dmY[5] ? parseInt(dmY[5], 10) : 0;
    const second = dmY[6] ? parseInt(dmY[6], 10) : 0;
    const d = new Date(year, month, day, hour, minute, second);
    // Ngày không có thật bị Date tự cuộn sang tháng sau: loại bỏ
    if (d.getFullYear() !== year || d.getMonth() !== month || d.getDate() !== day) return null;
    return d;
  }
  const parsed = Date.parse(s);
  return Number.isNaN(parsed) ? null : new Date(parsed);
}
