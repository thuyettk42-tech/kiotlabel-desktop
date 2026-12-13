/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { LabelObject } from './types';
import QRCode from 'qrcode';
import { barcodeModuleCount, barcodeNeedsBitmap, encodeExtraBarcode, normalizeBarcodeFormat, type ExtraBarcodeFormat } from './utils/barcodeFormats';

// Sizing conversion helpers
// 1 inch = 25.4 millimeters
// 1 px = 0.264583 mm => 1 mm = 1 / 0.264583 px = 3.779532169... px (3.779532 px)
export const BASE_DPI_SCALE = 3.779532;
export const PX_TO_MM_FACTOR = 0.264583;
export const PT_TO_MM_FACTOR = 0.3528;

/**
 * Convert millimeters to pixels with a adjustable zoom factor
 */
export function mmToPx(mm: number, scale: number): number {
  return mm * scale;
}

/**
 * Convert pixels to millimeters with adjustable scale, rounded to nearest 0.000001mm
 */
export function pxToMm(px: number, scale: number): number {
  return Math.round((px / scale) * 1000000) / 1000000;
}

/**
 * Guarantee the object stays within the physical label boundaries
 */
export function constrainCoordinates(
  x: number,
  y: number,
  width: number,
  height: number,
  canvasWidth: number,
  canvasHeight: number,
  snapSize: number = 0, // 0 means no snapping
  angle: number = 0
): { x: number; y: number } {
  let finalX = x;
  let finalY = y;

  // Grid Snapping
  if (snapSize > 0) {
    finalX = Math.round(finalX / snapSize) * snapSize;
    finalY = Math.round(finalY / snapSize) * snapSize;
  }

  // Rotated Bounding Box support
  if (angle && angle !== 0) {
    const rad = (angle * Math.PI) / 180;
    const cosVal = Math.abs(Math.cos(rad));
    const sinVal = Math.abs(Math.sin(rad));

    // Dynamic dimensions of the rotated rectangle bounding box
    const rotatedW = width * cosVal + height * sinVal;
    const rotatedH = width * sinVal + height * cosVal;

    // Minimum and maximum allowable coordinates for the base unrotated origin
    // to keep the rotated box strictly inside the label canvas
    const minX = (rotatedW - width) / 2;
    const maxX = canvasWidth - (rotatedW + width) / 2;

    const minY = (rotatedH - height) / 2;
    const maxY = canvasHeight - (rotatedH + height) / 2;

    if (finalX < minX) finalX = minX;
    if (finalX > maxX) finalX = maxX;

    if (finalY < minY) finalY = minY;
    if (finalY > maxY) finalY = maxY;
  } else {
    // Bound limits for unrotated object
    if (finalX < 0) finalX = 0;
    if (finalX + width > canvasWidth) {
      finalX = canvasWidth - width;
    }
    if (finalX < 0) finalX = 0; // Check again in case width is wider than canvas

    if (finalY < 0) finalY = 0;
    if (finalY + height > canvasHeight) {
      finalY = canvasHeight - height;
    }
    if (finalY < 0) finalY = 0;
  }

  return { 
    x: Math.round(finalX * 10) / 10, 
    y: Math.round(finalY * 10) / 10 
  };
}

/**
 * Compresses and resizes a base64 image or image URL to have a maximum dimension,
 * returning a compressed JPEG base64 data URL.
 * This reduces payload size by 10x-100x and drastically speeds up Gemini API analysis.
 */
export function resizeImage(src: string, maxDimension: number = 1024): Promise<string> {
  return new Promise((resolve) => {
    // If the src is not a data URL and not a valid URL, resolve immediately
    if (!src || (!src.startsWith("data:") && !src.startsWith("http://") && !src.startsWith("https://"))) {
      resolve(src);
      return;
    }

    const img = new Image();
    img.crossOrigin = "anonymous";
    
    img.onload = () => {
      let width = img.width;
      let height = img.height;

      // Only resize if one of the dimensions exceeds the maximum
      if (width > maxDimension || height > maxDimension) {
        if (width > height) {
          height = Math.round((height * maxDimension) / width);
          width = maxDimension;
        } else {
          width = Math.round((width * maxDimension) / height);
          height = maxDimension;
        }
      } else {
        // If it's already smaller, but we want to compress it as a JPEG to reduce size anyway, we can proceed
      }

      try {
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(src);
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        
        // Convert to JPEG with 0.8 quality (highly compressed but visually almost identical for text/labels)
        const dataUrl = canvas.toDataURL("image/jpeg", 0.8);
        resolve(dataUrl);
      } catch (err) {
        console.warn("Error scaling image on canvas, falling back to original", err);
        resolve(src);
      }
    };

    img.onerror = (err) => {
      console.warn("Failed to load image for resizing, falling back to original", err);
      resolve(src);
    };

    img.src = src;
  });
}

/**
 * Safely wraps localStorage to prevent crashing in sandboxed iframes or environments where localStorage is disabled
 */
export const safeLocalStorage = {
  getItem(key: string): string | null {
    try {
      return typeof window !== "undefined" && window.localStorage ? localStorage.getItem(key) : null;
    } catch (e) {
      console.warn(`[Storage] Failed to read key "${key}" from localStorage:`, e);
      return null;
    }
  },
  /** Trả về false khi không ghi được (đầy bộ nhớ, bị chặn...) để nơi gọi báo lỗi thay vì báo thành công giả. */
  setItem(key: string, value: string): boolean {
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        localStorage.setItem(key, value);
        return true;
      }
      return false;
    } catch (e) {
      console.warn(`[Storage] Failed to write key "${key}" to localStorage:`, e);
      return false;
    }
  },
  removeItem(key: string): void {
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        localStorage.removeItem(key);
      }
    } catch (e) {
      console.warn(`[Storage] Failed to remove key "${key}" from localStorage:`, e);
    }
  }
};



/**
 * HỆ TỌA ĐỘ CỦA ĐỐI TƯỢNG
 * - obj.x / obj.y (lưu trong mẫu, file .kvl, localStorage) tính bằng mm so với TÂM của tem.
 * - Văn bản: (x, y) là "điểm neo" theo textFlowOrigin (vd. center = tâm khung chữ).
 * - Mã vạch, QR, ảnh, hình khối: (x, y) luôn là GÓC TRÊN-TRÁI của khung (điểm neo không có tác dụng).
 * Các hàm dưới đây quy đổi sang tọa độ người dùng: mm tính từ GÓC TRÊN-TRÁI của tem
 * tới GÓC TRÊN-TRÁI của khung đối tượng (giống BarTender).
 */
export function anchorMultipliers(origin?: string): { mx: number; my: number } {
  const o = origin || 'center';
  let mx = 0;
  let my = 0;
  if (o === 'center' || o.endsWith('center')) mx = 0.5;
  if (o.endsWith('right')) mx = 1;
  if (o === 'center' || o.startsWith('center')) my = 0.5;
  if (o.startsWith('bottom')) my = 1;
  return { mx, my };
}

/** Chỉ văn bản dùng điểm neo; các loại khác luôn neo ở góc trên-trái. */
export function usesAnchor(obj: Pick<LabelObject, 'type'>): boolean {
  return obj.type === 'text';
}

export function getBoxOrigin(
  obj: LabelObject,
  labelW: number,
  labelH: number
): { left: number; top: number } {
  const { mx, my } = usesAnchor(obj) ? anchorMultipliers(obj.textFlowOrigin) : { mx: 0, my: 0 };
  return {
    left: labelW / 2 + obj.x - mx * obj.width,
    top: labelH / 2 + obj.y - my * obj.height
  };
}

/** Ngược lại: đặt góc trên-trái của khung tại (left, top) tính từ góc trên-trái tem. */
export function setBoxOrigin(
  obj: LabelObject,
  left: number,
  top: number,
  labelW: number,
  labelH: number
): { x: number; y: number } {
  const { mx, my } = usesAnchor(obj) ? anchorMultipliers(obj.textFlowOrigin) : { mx: 0, my: 0 };
  return {
    x: Math.round((left - labelW / 2 + mx * obj.width) * 10) / 10,
    y: Math.round((top - labelH / 2 + my * obj.height) * 10) / 10
  };
}

/** Khung đối tượng có chạm ra ngoài phôi tem không (bỏ qua góc xoay). */
export function isOutsideLabel(obj: LabelObject, labelW: number, labelH: number): boolean {
  const { left, top } = getBoxOrigin(obj, labelW, labelH);
  const eps = 0.05;
  return left < -eps || top < -eps || left + obj.width > labelW + eps || top + obj.height > labelH + eps;
}

/** Ép số về khoảng [min, max]; giá trị không hợp lệ trả về fallback. */
export function clampNumber(v: number, min: number, max: number, fallback: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.min(max, Math.max(min, v));
}

/**
 * Ước lượng số "module" (vạch hẹp nhất) của mã vạch để chọn độ rộng vạch khi xuất lệnh máy in,
 * sao cho mã vừa khít với bề rộng khung đối tượng giống bản xem trước.
 */
export function estimateBarcodeModules(format: string | undefined, content: string): number {
  const len = Math.max(1, (content || '').length);
  // Chuẩn mới (EAN-8, UPC-A, ITF-14, Codabar): đếm bằng chính jsbarcode trên dữ liệu đã chuẩn hóa
  if (barcodeNeedsBitmap(format)) {
    const nf = normalizeBarcodeFormat(format);
    const enc = encodeExtraBarcode(content || '', nf as ExtraBarcodeFormat);
    const n = enc.valid ? barcodeModuleCount(nf, enc.encodedContent) : null;
    if (n) return n;
    return nf === 'EAN8' ? 67 : nf === 'UPCA' ? 95 : nf === 'ITF14' ? 135 : nf === 'GS1128' ? (len + 2) * 11 + 13 : nf === 'CODE93' ? (len + 3) * 9 + 1 : nf === 'MSI' ? (len + 2) * 12 + 11 : (len + 2) * 10;
  }
  if (format === 'EAN13') return 95;
  // Mỗi ký tự CODE39 = 6 vạch/khoảng hẹp + 3 rộng + 1 khoảng nối: với tỉ lệ rộng:hẹp 3:1 (TSPL ép wide = 3 x narrow, ZPL ^BY mặc định 3.0) là 16 module
  if (format === 'CODE39') return (len + 2) * 16 - 1;
  return (len + 2) * 11 + 13; // CODE128: start + dữ liệu + checksum + stop (ước lượng thận trọng, chưa tính nén bộ C)
}

/** Độ rộng 1 module (đơn vị chấm in) để mã vạch không vượt quá bề rộng khung. */
export function barcodeModuleDots(obj: LabelObject, widthDots: number): number {
  const modules = estimateBarcodeModules(obj.barcodeFormat, obj.content);
  return Math.max(1, Math.min(10, Math.floor(widthDots / modules)));
}

/** Mức sửa lỗi QR dùng CHUNG cho màn hình, PDF, ảnh in và lệnh ZPL/TSPL (mặc định H như ô chọn ở thuộc tính). */
export type QrLevel = 'L' | 'M' | 'Q' | 'H';
export const DEFAULT_QR_LEVEL: QrLevel = 'H';
export function qrLevel(obj: { qrErrorCorrection?: string }): QrLevel {
  const v = obj.qrErrorCorrection;
  return v === 'L' || v === 'M' || v === 'Q' || v === 'H' ? v : DEFAULT_QR_LEVEL;
}

/** Kích thước 1 ô vuông QR (chấm in) để QR vừa khung; lấy số ô thật từ thư viện qrcode. */
export function qrCellDots(obj: LabelObject, widthDots: number): number {
  try {
    const level = qrLevel(obj);
    const size = (QRCode as any).create(obj.content || ' ', { errorCorrectionLevel: level }).modules.size as number;
    return Math.max(1, Math.min(10, Math.floor(widthDots / size)));
  } catch {
    return Math.max(2, Math.min(10, Math.round(widthDots / 40)));
  }
}


/**
 * Làm sạch danh sách đối tượng đọc từ bản nháp, tệp .kvl hay mẫu đã lưu: bỏ phần tử không phải đối tượng hoặc có loại lạ,
 * bảo đảm có id DUY NHẤT, nội dung là chuỗi, vị trí/kích thước là số hữu hạn (thiếu thì lấy mặc định để các phép tính
 * như đổi sang tọa độ tương đối không ra NaN). Dữ liệu hỏng không làm sập giao diện.
 */
const VALID_OBJECT_TYPES = ['text', 'barcode', 'qrcode', 'image', 'shape'];
const OBJECT_DEFAULTS: Record<string, number> = { x: 0, y: 0, width: 20, height: 10 };
/**
 * Bản offline (desktop) không được tự gọi ra Internet: ảnh trỏ tới http(s) trong tệp .kvl hoặc mẫu bị bỏ
 * (ảnh nhúng dạng data: vẫn giữ). Trả về danh sách mới, không sửa danh sách gốc.
 */
export const isRemoteUrl = (v: unknown): boolean => typeof v === "string" && /^\s*(https?:)?\/\//i.test(v);

export function dropRemoteImages(list: LabelObject[]): LabelObject[] {
  return list.map((o) => (o.type === "image" && isRemoteUrl(o.content) ? { ...o, content: "" } : o));
}

/**
 * Hệ tọa độ của danh sách đối tượng: "center" = x,y tính từ TÂM tem (hiện hành), "topleft" = từ góc trên trái (tệp rất cũ).
 * - Có BẤT KỲ đối tượng nào mang cờ isCenterRelative thì cả danh sách là "center" (thiết kế lưu bởi bản cũ chỉ gắn cờ
 *   cho đối tượng đến từ mẫu, còn đối tượng người dùng thêm/mặc định thì thiếu cờ dù đã là tọa độ tâm).
 * - Không có cờ nào: so xem cách hiểu nào làm nhiều đối tượng nằm TRONG khổ tem hơn; hòa thì chọn "center".
 */
export function detectCoordinateMode(objs: LabelObject[], labelW: number, labelH: number): "center" | "topleft" {
  if (objs.some((o) => o.isCenterRelative === true)) return "center";
  const tol = 1; // mm
  let center = 0;
  let topleft = 0;
  for (const o of objs) {
    const w = Number(o.width) || 0;
    const h = Number(o.height) || 0;
    if (o.x >= -labelW / 2 - tol && o.y >= -labelH / 2 - tol && o.x + w <= labelW / 2 + tol && o.y + h <= labelH / 2 + tol) center++;
    if (o.x >= -tol && o.y >= -tol && o.x + w <= labelW + tol && o.y + h <= labelH + tol) topleft++;
  }
  return topleft > center ? "topleft" : "center";
}

/** Đưa danh sách đối tượng về tọa độ tâm (chỉ đổi khi phát hiện là tọa độ góc trên trái) và gắn cờ isCenterRelative cho tất cả. */
export function normalizeToCenterRelative(objs: LabelObject[], labelW: number, labelH: number): LabelObject[] {
  const mode = detectCoordinateMode(objs, labelW, labelH);
  return objs.map((obj) => {
    const x = mode === "topleft" ? Math.round((obj.x - labelW / 2) * 10) / 10 : obj.x;
    const y = mode === "topleft" ? Math.round((obj.y - labelH / 2) * 10) / 10 : obj.y;
    return {
      ...obj,
      x,
      y,
      isCenterRelative: true,
      textFlowOrigin: obj.textFlowOrigin || "center",
      textAlign: obj.type === "text" ? (obj.textAlign || "center") : obj.textAlign,
    };
  });
}

/** Gắn cờ isCenterRelative cho mọi đối tượng trước khi lưu/xuất, để mở lại không bị đổi tọa độ lần nữa. */
export function markCenterRelative(objs: LabelObject[]): LabelObject[] {
  return objs.map((o) => (o.isCenterRelative === true ? o : { ...o, isCenterRelative: true }));
}

export function sanitizeObjects(list: unknown): LabelObject[] {
  if (!Array.isArray(list)) return [];
  const out: LabelObject[] = [];
  const seen = new Set<string>();
  list.forEach((raw, i) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return;
    const o: any = { ...(raw as object) };
    if (!VALID_OBJECT_TYPES.includes(o.type)) return;
    if (typeof o.id !== 'string' || !o.id || seen.has(o.id)) o.id = `fix-${i}-${Math.random().toString(36).slice(2, 8)}`;
    seen.add(o.id);
    if (typeof o.content !== 'string') o.content = o.content == null ? '' : String(o.content);
    if (o.datetimeOffsetDays !== undefined) { const n = Number(o.datetimeOffsetDays); if (Number.isFinite(n) && n !== 0) o.datetimeOffsetDays = Math.max(-3650, Math.min(3650, Math.trunc(n))); else delete o.datetimeOffsetDays; }
    if (o.hideWhenEmpty !== undefined && typeof o.hideWhenEmpty !== 'boolean') delete o.hideWhenEmpty;
    if (o.type === 'barcode' && o.barcodeFormat !== undefined) o.barcodeFormat = normalizeBarcodeFormat(o.barcodeFormat); // chuẩn lạ trong tệp/bản nháp: về CODE128
    for (const k of ['x', 'y', 'width', 'height', 'angle']) {
      if (typeof o[k] === 'number' && Number.isFinite(o[k])) continue;
      const n = o[k] === undefined || o[k] === null ? NaN : parseFloat(o[k]);
      if (Number.isFinite(n)) o[k] = n;
      else if (k in OBJECT_DEFAULTS) o[k] = OBJECT_DEFAULTS[k];
      else delete o[k]; // angle: không có thì coi là 0
    }
    out.push(o as LabelObject);
  });
  return out;
}

/** Khổ tem đọc từ bản nháp / tệp: chỉ nhận số hữu hạn trong 1..1000 mm (khổ Tomy nhỏ nhất ~7 mm), ngoài ra dùng mặc định. */
export function sanitizeLabelConfig<T extends { width?: unknown; height?: unknown }>(cfg: T): T & { width: number; height: number } {
  const fix = (v: unknown, def: number) => {
    const n = typeof v === 'number' ? v : parseFloat(String(v));
    return Number.isFinite(n) ? Math.min(1000, Math.max(1, n)) : def;
  };
  return { ...(cfg as object), width: fix(cfg?.width, 65), height: fix(cfg?.height, 45) } as T & { width: number; height: number };
}
