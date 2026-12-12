/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { LabelObject } from '../types';
import { sanitizeObjects } from '../utils';
import { normalizeBarcodeFormat } from './barcodeFormats';

// Chuyển danh sách đối tượng do AI nhận diện (Gemini) thành LabelObject an toàn (hàm thuần, test được bằng node).
// Tọa độ x, y của AI đã là tọa độ tương đối TÂM tem (do geminiClient quy đổi). Trước đây phần ánh xạ ở App.tsx
// ép mọi màu về đen (bỏ màu AI nhận diện) và không qua `sanitizeObjects` (loại lạ hay phần tử hỏng vẫn lọt vào bàn thiết kế).

/** Nhận màu dạng #RGB hoặc #RRGGBB (có hoặc không có #); khác thì dùng `fallback`. */
export function safeHexColor(v: unknown, fallback: string): string {
  if (typeof v !== 'string') return fallback;
  const s = v.trim();
  return /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(s) ? (s.startsWith('#') ? s : `#${s}`) : fallback;
}

const num = (v: unknown, fallback: number): number => {
  const n = typeof v === 'number' ? v : parseFloat(String(v));
  return Number.isFinite(n) ? n : fallback;
};

export function mapAiObjects(list: unknown, idPrefix: string): LabelObject[] {
  if (!Array.isArray(list)) return [];
  const mapped = list.map((obj: any, idx: number) => {
    if (!obj || typeof obj !== 'object') return null;
    const m: any = {
      id: `${idPrefix}-${idx}`,
      type: obj.type,
      x: num(obj.x, 0),
      y: num(obj.y, 0),
      width: num(obj.width, 15),
      height: num(obj.height, 10),
      content: typeof obj.content === 'string' ? obj.content : obj.content == null ? '' : String(obj.content),
    };
    if (obj.type === 'text') {
      m.fontSize = num(obj.fontSize, 10);
      m.fontWeight = obj.fontWeight || 'normal';
      m.textAlign = obj.textAlign || 'center';
      m.textFlowOrigin = obj.textFlowOrigin || 'center';
      m.fontFamily = 'Inter';
      m.color = safeHexColor(obj.color, '#000000');
    } else if (obj.type === 'barcode') {
      m.barcodeFormat = normalizeBarcodeFormat(obj.barcodeFormat);
      m.displayValue = obj.displayValue !== undefined ? !!obj.displayValue : true;
      m.barcodeWidth = num(obj.barcodeWidth, 1.5);
      m.barcodeHeight = num(obj.barcodeHeight, 10);
      m.color = safeHexColor(obj.color, '#000000');
      m.barcodeTextColor = safeHexColor(obj.barcodeTextColor ?? obj.color, '#000000');
    } else if (obj.type === 'qrcode') {
      m.qrErrorCorrection = 'M';
      m.color = safeHexColor(obj.color, '#000000');
    } else if (obj.type === 'shape') {
      m.shapeType = obj.shapeType || 'rect';
      m.shapeStrokeWidth = num(obj.shapeStrokeWidth, 1);
      m.shapeStrokeColor = safeHexColor(obj.shapeStrokeColor ?? obj.color, '#000000');
      m.shapeStrokeStyle = obj.shapeStrokeStyle || 'solid';
      m.shapeFillColor = 'transparent';
    }
    return m;
  });
  return sanitizeObjects(mapped.filter(Boolean));
}
