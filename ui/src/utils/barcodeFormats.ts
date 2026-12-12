/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import JsBarcode from 'jsbarcode';
import { t } from '../i18n';
import type { LabelObject } from '../types';

// Các chuẩn mã vạch 1D của KiotLabel và việc chuẩn hóa dữ liệu của bốn chuẩn mới (EAN-8, UPC-A, ITF-14, Codabar).
// Mặc định luôn là CODE128. Hàm thuần (chỉ cần jsbarcode ở nơi vẽ), test được bằng node.

export type BarcodeFormat = NonNullable<LabelObject['barcodeFormat']>;

export const DEFAULT_BARCODE_FORMAT: BarcodeFormat = 'CODE128';

const KNOWN: BarcodeFormat[] = ['CODE128', 'EAN13', 'CODE39', 'EAN8', 'UPCA', 'ITF14', 'CODABAR'];

/** Đưa giá trị bất kỳ (tệp .kvl cũ, kết quả AI, bản nháp hỏng) về một chuẩn hợp lệ; lạ thì CODE128. "UPC" coi là UPC-A. */
export function normalizeBarcodeFormat(f: unknown): BarcodeFormat {
  const s = typeof f === 'string' ? f.trim().toUpperCase().replace(/[\s_-]/g, '') : '';
  if (s === 'UPC') return 'UPCA';
  return (KNOWN as string[]).includes(s) ? (s as BarcodeFormat) : DEFAULT_BARCODE_FORMAT;
}

/** Tên chuẩn theo thư viện jsbarcode. */
export function jsBarcodeFormat(f: BarcodeFormat): string {
  switch (f) {
    case 'UPCA': return 'UPC';
    case 'CODABAR': return 'codabar';
    default: return f;
  }
}

/**
 * Chuẩn nào KHÔNG có lệnh gốc trong generator ZPL/TSPL của KiotLabel: in thành ảnh đơn sắc dựng ở độ phân giải máy in
 * (cùng cách với chữ có dấu, đối tượng xoay) để mã in ra đúng như bản xem trước và không phụ thuộc lệnh riêng của từng hãng.
 */
export function barcodeNeedsBitmap(f: unknown): boolean {
  const n = normalizeBarcodeFormat(f);
  return n === 'EAN8' || n === 'UPCA' || n === 'ITF14' || n === 'CODABAR';
}

/** Số kiểm tra GS1 (mod 10, trọng số 3,1,3,... tính từ chữ số cuối của phần dữ liệu): dùng cho EAN-8, UPC-A, GTIN-14. */
export function gs1CheckDigit(data: string): number {
  let sum = 0;
  for (let i = 0; i < data.length; i++) {
    const d = data.charCodeAt(data.length - 1 - i) - 48;
    sum += i % 2 === 0 ? d * 3 : d;
  }
  return (10 - (sum % 10)) % 10;
}

/**
 * Số module (độ rộng tính theo vạch hẹp nhất) của mã sau khi mã hóa, đếm bằng chính jsbarcode nên đúng với mọi chuẩn.
 * Trả null nếu không mã hóa được. Dùng để chọn độ rộng vạch khi dựng ảnh cho máy in.
 */
export function barcodeModuleCount(format: BarcodeFormat, encodedContent: string): number | null {
  try {
    const holder: any = {};
    JsBarcode(holder, encodedContent, { format: jsBarcodeFormat(format), margin: 0, displayValue: false });
    const n = (holder.encodings as Array<{ data: string }>).reduce((s, e) => s + e.data.length, 0);
    return n > 0 ? n : null;
  } catch {
    return null;
  }
}

export interface BarcodeValidation {
  valid: boolean;
  error: string | null;
  encodedContent: string;
  notice?: string | null;
}

const DIGIT_FORMATS: Record<'EAN8' | 'UPCA' | 'ITF14', { name: string; total: number }> = {
  EAN8: { name: 'EAN-8', total: 8 },
  UPCA: { name: 'UPC-A', total: 12 },
  ITF14: { name: 'ITF-14', total: 14 },
};

/** Kiểm tra và chuẩn hóa dữ liệu của EAN-8, UPC-A, ITF-14 (chỉ số, tự tính số kiểm tra) và Codabar. */
export function encodeExtraBarcode(raw: string, format: 'EAN8' | 'UPCA' | 'ITF14' | 'CODABAR'): BarcodeValidation {
  if (format === 'CODABAR') return encodeCodabar(raw);
  const { name, total } = DIGIT_FORMATS[format];
  const dataLen = total - 1;
  const digits = raw.replace(/\D/g, '');
  if (digits.length < dataLen) {
    return { valid: false, error: t('{name} yêu cầu ít nhất {n} chữ số', { name, n: dataLen }), encodedContent: '' };
  }
  const data = digits.substring(0, dataLen);
  const check = gs1CheckDigit(data);
  let notice: string | null = null;
  if (digits.length >= total && digits[dataLen] !== String(check)) {
    notice = t('Số kiểm tra đã được tính lại: {v} → {checksum}', { v: digits[dataLen], checksum: check });
  } else if (digits.length > total) {
    notice = t('{name} chỉ dùng {n} chữ số, phần thừa đã bị bỏ', { name, n: total });
  } else if (digits.length !== raw.length) {
    notice = t('Các ký tự không phải số đã bị bỏ');
  }
  return { valid: true, error: null, encodedContent: data + check, notice };
}

function encodeCodabar(raw: string): BarcodeValidation {
  const upper = raw.trim().toUpperCase().replace(/\s+/g, '');
  const hasEnds = upper.length >= 3 && /^[A-D]/.test(upper) && /[A-D]$/.test(upper);
  const inner = hasEnds ? upper.slice(1, -1) : upper;
  if (!/^[0-9\-$:./+]+$/.test(inner)) {
    return {
      valid: false,
      error: t('CODABAR chỉ hỗ trợ số và các ký tự [- $ : / . +], có thể bắt đầu/kết thúc bằng A, B, C hoặc D'),
      encodedContent: '',
    };
  }
  if (hasEnds) return { valid: true, error: null, encodedContent: upper, notice: null };
  return { valid: true, error: null, encodedContent: `A${inner}A`, notice: t('Đã thêm ký tự bắt đầu và kết thúc A cho CODABAR') };
}
