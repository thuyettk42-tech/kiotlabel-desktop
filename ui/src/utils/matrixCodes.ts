/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Mã 2D DataMatrix và PDF417 (D132) do thư viện bwip-js mã hóa; mọi nơi vẽ (màn hình, PDF vector, ảnh in máy in nhiệt)
 * dùng CÙNG một ma trận điểm nên ba đường ra giống hệt nhau. Mã hóa là hàm đồng bộ, có nhớ đệm nhỏ vì bản xem trước gọi mỗi lần vẽ lại.
 *
 * Thư viện bwip-js nặng (~270 KB sau nén), nên được NẠP THEO YÊU CẦU: chỉ khi có đối tượng mã 2D mới tải một phần riêng
 * (`ensureMatrixLib`). Trước khi nạp xong, `encodeMatrix` trả `error: 'loading'` (không nhớ đệm); nơi vẽ phải `await ensureMatrixLib()`
 * rồi vẽ lại (PDF/ảnh in là hàm bất đồng bộ nên chờ được; màn hình vẽ lại khi nạp xong).
 */

let lib: any = null;
let loading: Promise<void> | null = null;

/** Nạp thư viện mã 2D (một lần, dùng chung cho mọi lời gọi); lỗi mạng thì ném và cho phép thử lại lần sau. */
export function ensureMatrixLib(): Promise<void> {
  if (lib) return Promise.resolve();
  if (!loading) {
    loading = import('bwip-js/browser')
      .then((m: any) => { lib = m.default ?? m; })
      .catch((e) => { loading = null; throw e; });
  }
  return loading;
}

export function isMatrixLibLoaded(): boolean {
  return lib !== null;
}

export type MatrixFormat = 'DATAMATRIX' | 'PDF417';

export function isMatrixFormat(f: unknown): f is MatrixFormat {
  return f === 'DATAMATRIX' || f === 'PDF417';
}

export interface MatrixCode {
  /** Số cột và số hàng dữ liệu của ma trận. */
  w: number;
  h: number;
  /** Chiều cao một hàng so với bề rộng một cột (1 với DataMatrix; PDF417 là 3: mỗi hàng cao gấp ba lần bề rộng điểm). */
  rowScale: number;
  /** Dữ liệu theo từng hàng từ trên xuống: 1 = đen, 0 = trắng; độ dài w x h. */
  pixs: Uint8Array;
}

export type MatrixResult = { ok: true; code: MatrixCode } | { ok: false; error: string };

/** Độ dài tối đa dữ liệu (ký tự) để tránh treo trình duyệt vì chuỗi khổng lồ; DataMatrix chứa tối đa 2335 ký tự, PDF417 khoảng 1850. */
export const MATRIX_MAX_CHARS: Record<MatrixFormat, number> = { DATAMATRIX: 2335, PDF417: 1850 };

const BCID: Record<MatrixFormat, string> = { DATAMATRIX: 'datamatrix', PDF417: 'pdf417' };
const cache = new Map<string, MatrixResult>();
const CACHE_MAX = 200;

/** Mã hóa dữ liệu thành ma trận; dữ liệu trống hoặc quá dài/không mã hóa được thì trả lỗi (không ném). */
export function encodeMatrix(format: MatrixFormat, data: string): MatrixResult {
  const text = String(data ?? '');
  if (!text.trim()) return { ok: false, error: 'empty' };
  if (text.length > MATRIX_MAX_CHARS[format]) return { ok: false, error: 'too-long' };
  const key = `${format}\u0000${text}`;
  const hit = cache.get(key);
  if (hit) return hit;
  if (!lib) return { ok: false, error: 'loading' }; // chưa nạp thư viện: không nhớ đệm kết quả này
  let res: MatrixResult;
  try {
    const raw = lib.raw(BCID[format], text, {});
    const o = raw && raw[0];
    const w = o && Number(o.pixx);
    const total = o && Number(o.pixy); // chiều cao tính theo điểm, đã gồm hệ số chiều cao hàng
    // `pixs` chỉ chứa các hàng dữ liệu (PDF417: mỗi hàng chỉ một lần, cao `rowScale` điểm), nên số hàng = độ dài / w
    const rows = o && Array.isArray(o.pixs) && w > 0 ? o.pixs.length / w : 0;
    if (!o || !(w > 0) || !(total > 0) || !Number.isInteger(rows) || rows < 1 || !(total / rows > 0)) {
      res = { ok: false, error: 'encode' };
    } else {
      res = { ok: true, code: { w, h: rows, rowScale: total / rows, pixs: Uint8Array.from(o.pixs as number[], (v) => (v ? 1 : 0)) } };
    }
  } catch {
    res = { ok: false, error: 'encode' };
  }
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value as string);
  cache.set(key, res);
  return res;
}

/** Các đoạn đen liên tiếp trong từng hàng: dùng chung để vẽ SVG, PDF và canvas gọn (một đường dẫn hoặc ít hình chữ nhật). */
export function matrixRuns(code: MatrixCode): Array<{ x: number; y: number; len: number }> {
  const runs: Array<{ x: number; y: number; len: number }> = [];
  for (let y = 0; y < code.h; y++) {
    let x = 0;
    while (x < code.w) {
      if (!code.pixs[y * code.w + x]) { x++; continue; }
      let e = x;
      while (e < code.w && code.pixs[y * code.w + e]) e++;
      runs.push({ x, y, len: e - x });
      x = e;
    }
  }
  return runs;
}

/** Chiều cao toàn mã tính theo bề rộng một cột (h x rowScale): dùng làm viewBox SVG cùng với w. */
export function matrixViewHeight(code: MatrixCode): number {
  return code.h * code.rowScale;
}

/** Đường dẫn SVG của toàn bộ điểm đen trong hệ tọa độ (0..w, 0..matrixViewHeight). */
export function matrixSvgPath(code: MatrixCode): string {
  const rs = code.rowScale;
  return matrixRuns(code).map((r) => `M${r.x} ${r.y * rs}h${r.len}v${rs}h-${r.len}z`).join('');
}

/**
 * Kích thước khi đặt mã vào khung boxW x boxH (cùng đơn vị): `cx` là bề rộng một cột, `cy` là chiều cao MỘT HÀNG dữ liệu.
 * DataMatrix luôn có điểm vuông (vừa khít cạnh ngắn của khung); PDF417 kéo giãn từng chiều theo khung (máy quét chấp nhận
 * tỉ lệ khác mặc định trong giới hạn hợp lý).
 */
export function matrixCellSize(format: MatrixFormat, code: MatrixCode, boxW: number, boxH: number): { cx: number; cy: number } {
  if (format === 'DATAMATRIX') {
    const u = Math.min(boxW / code.w, boxH / (code.h * code.rowScale));
    return { cx: u, cy: u * code.rowScale };
  }
  return { cx: boxW / code.w, cy: boxH / code.h };
}

/** Danh sách đối tượng có mã vạch 2D không (để biết cần nạp thư viện trước khi vẽ). */
export function objectsUseMatrix(objects: Array<{ type?: string; barcodeFormat?: unknown }>): boolean {
  return objects.some((o) => o.type === 'barcode' && typeof o.barcodeFormat === 'string' && isMatrixFormat(String(o.barcodeFormat).trim().toUpperCase().replace(/[\s_-]/g, '').replace(/^(DM|ECC200)$/, 'DATAMATRIX')));
}

