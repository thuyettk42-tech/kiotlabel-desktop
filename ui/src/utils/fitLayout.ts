/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { LabelObject } from '../types';
import { getBoxOrigin, setBoxOrigin } from '../utils';

// Đưa các đối tượng vào trong khổ tem (hàm thuần). (x, y) là ĐIỂM NEO tính từ TÂM tem (xem utils.ts, "HỆ TỌA ĐỘ CỦA ĐỐI TƯỢNG"):
// văn bản neo theo textFlowOrigin, loại khác neo ở góc trên-trái. Mọi phép tính hình học dùng `getBoxOrigin`/`setBoxOrigin`
// để quy về GÓC TRÊN-TRÁI của khung (trước đây coi (x, y) luôn là góc nên chữ neo tâm/phải bị lệch nửa khung). Bỏ qua góc xoay.

const r1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Khi đổi khổ tem: kéo các khung đang tràn ra ngoài khổ MỚI vào trong (khung to hơn tem thì căn theo cạnh trái/trên).
 * Khung đã nằm trong tem thì giữ nguyên, không đổi gì.
 */
export function clampObjectsIntoLabel(objects: LabelObject[], labelW: number, labelH: number): LabelObject[] {
  return objects.map((obj) => {
    const { left, top } = getBoxOrigin(obj, labelW, labelH);
    const newLeft = Math.max(0, Math.min(left, labelW - obj.width));
    const newTop = Math.max(0, Math.min(top, labelH - obj.height));
    if (Math.abs(newLeft - left) < 1e-9 && Math.abs(newTop - top) < 1e-9) return obj;
    const p = setBoxOrigin(obj, newLeft, newTop, labelW, labelH);
    return { ...obj, x: p.x, y: p.y };
  });
}

/**
 * "Vừa khít": thu/phóng đều toàn bộ nhóm đối tượng để nằm gọn trong tem với lề `margin` mm, căn giữa nhóm.
 * Trả null nếu không làm được (không có đối tượng, nhóm không có diện tích, hoặc tem quá nhỏ so với lề).
 */
export function fitObjectsToLabel(objects: LabelObject[], labelW: number, labelH: number, margin = 2): LabelObject[] | null {
  if (objects.length === 0) return null;

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const obj of objects) {
    const { left, top } = getBoxOrigin(obj, labelW, labelH);
    minX = Math.min(minX, left);
    minY = Math.min(minY, top);
    maxX = Math.max(maxX, left + obj.width);
    maxY = Math.max(maxY, top + obj.height);
  }
  const gW = maxX - minX;
  const gH = maxY - minY;
  if (!(gW > 0) || !(gH > 0)) return null;

  const fitW = labelW - margin * 2;
  const fitH = labelH - margin * 2;
  if (fitW <= 1 || fitH <= 1) return null;

  const scale = Math.min(fitW / gW, fitH / gH);
  const newMinX = margin + (fitW - gW * scale) / 2;
  const newMinY = margin + (fitH - gH * scale) / 2;

  return objects.map((obj) => {
    const { left, top } = getBoxOrigin(obj, labelW, labelH);
    const scaled: LabelObject = { ...obj, width: r1(obj.width * scale), height: r1(obj.height * scale) };
    const p = setBoxOrigin(scaled, newMinX + (left - minX) * scale, newMinY + (top - minY) * scale, labelW, labelH);
    scaled.x = p.x;
    scaled.y = p.y;
    if (obj.fontSize) scaled.fontSize = r1(obj.fontSize * scale);
    if (obj.barcodeFontSize) scaled.barcodeFontSize = r1(obj.barcodeFontSize * scale);
    return scaled;
  });
}
