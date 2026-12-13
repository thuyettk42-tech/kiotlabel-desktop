/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import JsBarcode from 'jsbarcode';
import { t } from '../i18n';
import type { LabelObject } from '../types';
import { encodeMatrix, isMatrixFormat, MATRIX_MAX_CHARS } from './matrixCodes';

// Các chuẩn mã vạch 1D của KiotLabel và việc chuẩn hóa dữ liệu của các chuẩn thêm sau (EAN-8, UPC-A, ITF-14, Codabar ở D119; MSI, CODE93, GS1-128 ở D132).
// Mặc định luôn là CODE128. Hàm thuần (chỉ cần jsbarcode ở nơi vẽ), test được bằng node.

export type BarcodeFormat = NonNullable<LabelObject['barcodeFormat']>;

export const DEFAULT_BARCODE_FORMAT: BarcodeFormat = 'CODE128';

const KNOWN: BarcodeFormat[] = ['CODE128', 'EAN13', 'CODE39', 'EAN8', 'UPCA', 'ITF14', 'CODABAR', 'MSI', 'CODE93', 'GS1128', 'DATAMATRIX', 'PDF417'];

/** Đưa giá trị bất kỳ (tệp .kvl cũ, kết quả AI, bản nháp hỏng) về một chuẩn hợp lệ; lạ thì CODE128. "UPC" coi là UPC-A. */
export function normalizeBarcodeFormat(f: unknown): BarcodeFormat {
  const s = typeof f === 'string' ? f.trim().toUpperCase().replace(/[\s_-]/g, '') : '';
  if (s === 'UPC') return 'UPCA';
  if (s === 'GS1128' || s === 'EAN128' || s === 'GS1') return 'GS1128';
  if (s === 'DATAMATRIX' || s === 'DM' || s === 'ECC200') return 'DATAMATRIX';
  return (KNOWN as string[]).includes(s) ? (s as BarcodeFormat) : DEFAULT_BARCODE_FORMAT;
}

/** Tên chuẩn theo thư viện jsbarcode. */
export function jsBarcodeFormat(f: BarcodeFormat): string {
  switch (f) {
    case 'UPCA': return 'UPC';
    case 'CODABAR': return 'codabar';
    case 'MSI': return 'MSI10'; // MSI kèm số kiểm tra Mod 10 (jsbarcode tự thêm vào mã)
    case 'CODE93': return 'CODE93FullASCII'; // với ký tự cơ bản cho ra đúng cùng vạch như CODE93 thường (đã kiểm), thêm được chữ thường
    case 'GS1128': return 'CODE128'; // kèm tùy chọn ean128, xem jsBarcodeOptions
    default: return f;
  }
}

/** Tham số định dạng cho JsBarcode: tên chuẩn (jsBarcodeFormat) và, riêng GS1-128, bật chế độ ean128 (FNC1 + mã nhận dạng AI). */
export function jsBarcodeOptions(f: BarcodeFormat): { format: string; ean128?: boolean } {
  return f === 'GS1128' ? { format: 'CODE128', ean128: true } : { format: jsBarcodeFormat(f) };
}

/**
 * Chuẩn nào KHÔNG có lệnh gốc trong generator ZPL/TSPL của KiotLabel: in thành ảnh đơn sắc dựng ở độ phân giải máy in
 * (cùng cách với chữ có dấu, đối tượng xoay) để mã in ra đúng như bản xem trước và không phụ thuộc lệnh riêng của từng hãng.
 */
export function barcodeNeedsBitmap(f: unknown): boolean {
  const n = normalizeBarcodeFormat(f);
  return n === 'EAN8' || n === 'UPCA' || n === 'ITF14' || n === 'CODABAR' || n === 'MSI' || n === 'CODE93' || n === 'GS1128' || n === 'DATAMATRIX' || n === 'PDF417';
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
    JsBarcode(holder, encodedContent, { ...jsBarcodeOptions(format), margin: 0, displayValue: false });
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

export type ExtraBarcodeFormat = 'EAN8' | 'UPCA' | 'ITF14' | 'CODABAR' | 'MSI' | 'CODE93' | 'GS1128' | 'DATAMATRIX' | 'PDF417';

/** Kiểm tra và chuẩn hóa dữ liệu của EAN-8, UPC-A, ITF-14 (chỉ số, tự tính số kiểm tra), Codabar, MSI, CODE93 và GS1-128. */
export function encodeExtraBarcode(raw: string, format: ExtraBarcodeFormat): BarcodeValidation {
  if (format === 'CODABAR') return encodeCodabar(raw);
  if (format === 'MSI') return encodeMsi(raw);
  if (format === 'CODE93') return encodeCode93(raw);
  if (format === 'GS1128') return encodeGs1128(raw);
  if (format === 'DATAMATRIX' || format === 'PDF417') return encodeMatrixData(raw, format);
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

/** MSI: chỉ chữ số; jsbarcode (MSI10) tự thêm số kiểm tra Mod 10 vào cuối mã. */
function encodeMsi(raw: string): BarcodeValidation {
  const digits = raw.replace(/\s+/g, '');
  if (!/^\d+$/.test(digits)) {
    return { valid: false, error: t('MSI chỉ hỗ trợ chữ số'), encodedContent: '' };
  }
  return { valid: true, error: null, encodedContent: digits, notice: t('MSI: đã thêm số kiểm tra Mod 10 vào cuối mã') };
}

/** CODE93: ký tự ASCII in được (chữ thường được mã hóa bằng ký tự dịch của CODE93 mở rộng); ký tự cơ bản cho ra vạch giống hệt CODE93 thường. */
function encodeCode93(raw: string): BarcodeValidation {
  if (raw.length === 0) return { valid: false, error: t('CODE93 cần dữ liệu'), encodedContent: '' };
  if (!/^[\x20-\x7E]+$/.test(raw)) {
    return { valid: false, error: t('CODE93 chỉ hỗ trợ ký tự ASCII (không dấu tiếng Việt)'), encodedContent: '' };
  }
  return { valid: true, error: null, encodedContent: raw };
}

/** Độ dài cố định của các mã nhận dạng ứng dụng (AI) GS1 thường dùng; AI khác coi là độ dài thay đổi (1 đến 30 ký tự). */
const GS1_FIXED: Record<string, number> = { '00': 18, '01': 14, '02': 14, '11': 6, '12': 6, '13': 6, '15': 6, '16': 6, '17': 6, '20': 2 };
const GS1_CHECKED = new Set(['00', '01', '02']);

/**
 * GS1-128: dữ liệu nhập dạng "(AI)giá trị(AI)giá trị", ví dụ (01)08934563138165(17)261231(10)LOT42.
 * Kiểm độ dài các AI cố định, chữ số của AI định lượng, tính lại số kiểm tra của GTIN/SSCC (00, 01, 02); trả về chuỗi chuẩn hóa.
 */
export function encodeGs1128(raw: string): BarcodeValidation {
  const text = raw.trim();
  const example = '(01)08934563138165(17)261231';
  if (!text) return { valid: false, error: t('GS1-128 cần dữ liệu dạng (AI)giá trị, ví dụ {example}', { example }), encodedContent: '' };
  const re = /\((\d{2,4})\)([^()]*)/g;
  const parts: Array<{ ai: string; value: string }> = [];
  let consumed = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index !== consumed) break;
    parts.push({ ai: m[1], value: m[2] });
    consumed = m.index + m[0].length;
  }
  if (parts.length === 0 || consumed !== text.length) {
    return { valid: false, error: t('GS1-128 cần dữ liệu dạng (AI)giá trị, ví dụ {example}', { example }), encodedContent: '' };
  }
  const notices: string[] = [];
  const out: string[] = [];
  for (const p of parts) {
    const fixed = GS1_FIXED[p.ai];
    if (!/^[\x21-\x7E]+$/.test(p.value)) return { valid: false, error: t('AI ({ai}) có giá trị rỗng hoặc chứa ký tự không hợp lệ', { ai: p.ai }), encodedContent: '' };
    if (fixed !== undefined) {
      if (!/^\d+$/.test(p.value) || p.value.length !== fixed) {
        return { valid: false, error: t('AI ({ai}) cần đúng {n} chữ số', { ai: p.ai, n: fixed }), encodedContent: '' };
      }
    } else if (p.value.length > 30) {
      return { valid: false, error: t('AI ({ai}) tối đa 30 ký tự', { ai: p.ai }), encodedContent: '' };
    }
    let value = p.value;
    if (GS1_CHECKED.has(p.ai)) {
      const check = gs1CheckDigit(value.slice(0, -1));
      if (value[value.length - 1] !== String(check)) {
        notices.push(t('Số kiểm tra của AI ({ai}) đã được tính lại: {v} → {checksum}', { ai: p.ai, v: value[value.length - 1], checksum: check }));
        value = value.slice(0, -1) + check;
      }
    }
    out.push(`(${p.ai})${value}`);
  }
  return { valid: true, error: null, encodedContent: out.join(''), notice: notices.length ? notices.join('; ') : null };
}

/** DataMatrix và PDF417 (mã 2D): nhận mọi chữ (kể cả tiếng Việt), chỉ báo lỗi khi trống, quá dài hoặc thư viện không mã hóa được. Ma trận lấy qua encodeMatrix (có nhớ đệm). */
function encodeMatrixData(raw: string, format: 'DATAMATRIX' | 'PDF417'): BarcodeValidation {
  const name = format === 'DATAMATRIX' ? 'DataMatrix' : 'PDF417';
  if (!raw.trim()) return { valid: false, error: t('{name} cần dữ liệu', { name }), encodedContent: '' };
  if (raw.length > MATRIX_MAX_CHARS[format]) {
    return { valid: false, error: t('{name} chứa tối đa {n} ký tự', { name, n: MATRIX_MAX_CHARS[format] }), encodedContent: '' };
  }
  const m = encodeMatrix(format, raw);
  // Thư viện nạp theo yêu cầu: chưa nạp ('loading') thì chưa kiểm được, coi là hợp lệ; nơi vẽ chờ thư viện rồi tự báo lỗi nếu có
  if (!m.ok && (m as { error: string }).error !== 'loading') return { valid: false, error: t('Không mã hóa được {name}: dữ liệu không hợp lệ', { name }), encodedContent: '' };
  return { valid: true, error: null, encodedContent: raw };
}

