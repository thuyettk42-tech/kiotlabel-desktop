/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { LabelObject } from '../types';
import { getBoxOrigin, setBoxOrigin } from '../utils';

// Hàm thuần cho giao diện điện thoại/máy tính bảng (D122): zoom giao diện tự động, vừa khung bàn thiết kế, ô số X/Y/Rộng/Cao.

/**
 * Zoom giao diện tự động theo cỡ cửa sổ (CSS px). Từ 768 px trở lên giữ đúng bảng cũ của desktop.
 * Dưới 768 px (điện thoại 4,7 đến 7 inch, rộng khoảng 320 đến 600 px): zoom theo bề rộng để chữ không nhỏ như khi cố định 65%,
 * rồi hạ theo chiều cao nếu màn hình thấp (nhiều hàng công cụ xếp chồng nên chiều cao là thứ khan hiếm):
 *   rộng/470 kẹp trong [0,75, 1]; cao < 600: tối đa 0,70; < 700: 0,74; < 800: 0,80.
 */
export function idealInterfaceZoom(w: number, h: number): number {
  const r2 = (n: number) => Math.round(n * 100) / 100;
  if (w < 768) {
    let z = Math.max(0.75, Math.min(1, w / 470));
    const hz = h < 600 ? 0.7 : h < 700 ? 0.74 : h < 800 ? 0.8 : 1;
    z = Math.min(z, hz);
    return r2(Math.max(0.7, z));
  }
  let z = w < 1024 ? 0.65 : w < 1200 ? 0.72 : w < 1366 ? 0.8 : w < 1536 ? 0.88 : 0.95;
  if (h < 700 && z > 0.7) z = 0.7;
  else if (h < 800 && z > 0.82) z = 0.8;
  return z;
}

export interface FitInput {
  /** Kích thước vùng cuộn của bàn thiết kế (px bố cục, cùng đơn vị với pixelScale). */
  containerW: number;
  containerH: number;
  labelW: number; // mm
  labelH: number; // mm
  /** Lề quanh tem và bề dày thước kẻ (px). */
  pad?: number;
  ruler?: number;
  /** Chừa thêm ở đáy (px) cho thanh trạng thái nổi trên khung. */
  bottomReserve?: number;
  min?: number;
  max?: number;
}

/** Số px mỗi mm để cả tem vừa trọn vùng nhìn thấy (không cần cuộn). Dữ liệu không hợp lệ thì trả `min`. */
export function fitPixelScale(i: FitInput): number {
  const min = i.min ?? 1.6983;
  const max = i.max ?? 25.4745;
  const pad = i.pad ?? 32;
  const ruler = i.ruler ?? 24;
  if (!(i.labelW > 0) || !(i.labelH > 0)) return min;
  const availW = i.containerW - 2 * pad - ruler;
  const availH = i.containerH - 2 * pad - ruler - (i.bottomReserve ?? 0);
  if (!(availW > 0) || !(availH > 0)) return min;
  const s = Math.min(availW / i.labelW, availH / i.labelH);
  return Math.max(min, Math.min(max, Math.round(s * 100) / 100));
}

/** Đọc số mm từ ô nhập: nhận dấu phẩy thập phân, bỏ khoảng trắng; không phải số hữu hạn thì null. */
export function parseMmInput(raw: string): number | null {
  const s = String(raw ?? '').trim().replace(/\s+/g, '').replace(',', '.');
  if (s === '' || !/^[+-]?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : null;
}

export type BoxField = 'x' | 'y' | 'width' | 'height';

/** X, Y (mm từ góc trên-trái tem tới góc trên-trái khung, như BarTender) và Rộng, Cao của đối tượng. */
export function boxFieldValues(obj: LabelObject, labelW: number, labelH: number): Record<BoxField, number> {
  const { left, top } = getBoxOrigin(obj, labelW, labelH);
  const r1 = (n: number) => Math.round(n * 10) / 10;
  return { x: r1(left), y: r1(top), width: r1(obj.width), height: r1(obj.height) };
}

/**
 * Đặt một trong X, Y, Rộng, Cao. X, Y đặt góc trên-trái khung; Rộng, Cao giữ nguyên góc trên-trái (khác kéo tay nắm,
 * nơi điểm đối diện đứng yên). Rộng, Cao nhỏ nhất 1 mm, lớn nhất 1000 mm. Trả đúng đối tượng cũ nếu không đổi gì.
 */
export function applyBoxField(obj: LabelObject, field: BoxField, value: number, labelW: number, labelH: number): LabelObject {
  if (!Number.isFinite(value)) return obj;
  const cur = boxFieldValues(obj, labelW, labelH);
  const next = { ...cur };
  if (field === 'width' || field === 'height') next[field] = Math.max(1, Math.min(1000, value));
  else next[field] = value;
  if (next.x === cur.x && next.y === cur.y && next.width === cur.width && next.height === cur.height) return obj;
  const sized: LabelObject = { ...obj, width: next.width, height: next.height };
  const pos = setBoxOrigin(sized, next.x, next.y, labelW, labelH);
  return { ...sized, x: pos.x, y: pos.y };
}
