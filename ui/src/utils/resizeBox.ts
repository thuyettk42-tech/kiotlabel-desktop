/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Đổi kích thước một đối tượng bằng tay nắm, giữ NGUYÊN điểm đối diện (hàm thuần, test được bằng node).
//
// Quy ước tọa độ (xem utils.ts, "HỆ TỌA ĐỘ CỦA ĐỐI TƯỢNG"): (x, y) là ĐIỂM NEO của đối tượng, mm so với tâm tem.
// - Mã vạch, QR, ảnh, hình khối: điểm neo là góc trên-trái của khung (mx = my = 0).
// - Văn bản: điểm neo theo textFlowOrigin (mx, my thuộc {0, 0.5, 1}: 0.5/0.5 là tâm khung chữ, mặc định).
// Trên màn hình đối tượng được vẽ với góc trên-trái khung layout đặt tại điểm neo, rồi áp
// `rotate(góc) translate(-mx*100%, -my*100%)` quanh TÂM khung layout. Do đó TÂM nhìn thấy của khung là
//     c = A + (w/2, h/2) - R(góc) * (mx*w, my*h)
// và ngược lại A = c - (w/2, h/2) + R(góc) * (mx*w, my*h).
// (Trước đây phép đổi kích thước coi (x, y) luôn là góc trên-trái nên chữ có điểm neo khác góc trên-trái bị "nhảy khung":
// cạnh đối diện dịch chuyển và cạnh kéo không đi theo con trỏ.)

export type ResizeHandle =
  | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'
  | 'top-center' | 'bottom-center' | 'left-center' | 'right-center';

export interface ResizeInput {
  x: number; y: number; width: number; height: number;
  /** Hệ số điểm neo (0, 0.5 hoặc 1); đối tượng không dùng điểm neo thì 0, 0. */
  mx: number; my: number;
  /** Góc xoay (độ). */
  angle: number;
  handle: ResizeHandle;
  /** Độ dời con trỏ so với lúc bắt đầu kéo, mm trong hệ tọa độ tem (đã chia zoom). */
  deltaXmm: number; deltaYmm: number;
  minSize?: number;
  /** > 0: làm tròn kích thước theo lưới (mm). */
  gridSnap?: number;
}

export interface ResizeOutput { x: number; y: number; width: number; height: number }

const sideX = (h: ResizeHandle): -1 | 0 | 1 => (h.endsWith('right') || h === 'right-center' ? 1 : h.endsWith('left') || h === 'left-center' ? -1 : 0);
const sideY = (h: ResizeHandle): -1 | 0 | 1 => (h.startsWith('bottom') ? 1 : h.startsWith('top') ? -1 : 0);

export function computeResize(i: ResizeInput): ResizeOutput {
  const min = i.minSize ?? 3;
  const rad = ((i.angle || 0) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const rot = (px: number, py: number) => ({ x: px * cos - py * sin, y: px * sin + py * cos });
  const sx = sideX(i.handle); // +1: tay nắm ở cạnh phải, -1: cạnh trái
  const sy = sideY(i.handle); // +1: cạnh dưới, -1: cạnh trên

  // Tâm nhìn thấy của khung lúc bắt đầu kéo
  const sOrig = rot(i.mx * i.width, i.my * i.height);
  const cx = i.x + i.width / 2 - sOrig.x;
  const cy = i.y + i.height / 2 - sOrig.y;

  // Điểm đối diện đứng yên (theo trục địa phương của khung đã xoay)
  const opp = rot(-sx * i.width / 2, -sy * i.height / 2);
  const pFixedX = cx + opp.x;
  const pFixedY = cy + opp.y;

  // Độ dời con trỏ quy về trục địa phương của khung
  const ldx = i.deltaXmm * cos + i.deltaYmm * sin;
  const ldy = -i.deltaXmm * sin + i.deltaYmm * cos;

  let w = i.width + sx * ldx;
  let h = i.height + sy * ldy;
  if (w < min) w = min;
  if (h < min) h = min;
  const g = i.gridSnap ?? 0;
  if (g > 0) {
    w = Math.max(g, Math.round(w / g) * g);
    h = Math.max(g, Math.round(h / g) * g);
  }

  // Tâm mới sao cho điểm đối diện vẫn đứng yên, rồi quy về điểm neo
  const oppNew = rot(-sx * w / 2, -sy * h / 2);
  const cxNew = pFixedX - oppNew.x;
  const cyNew = pFixedY - oppNew.y;
  const sNew = rot(i.mx * w, i.my * h);
  return {
    x: cxNew - w / 2 + sNew.x,
    y: cyNew - h / 2 + sNew.y,
    width: w,
    height: h,
  };
}

export interface ScaleInput {
  x: number; y: number; width: number; height: number;
  /** Hệ số điểm neo như ResizeInput (đối tượng không dùng điểm neo thì 0, 0). */
  mx: number; my: number;
  angle: number;
  /** Tỉ lệ phóng (> 0): 1 giữ nguyên, 1,5 to gấp rưỡi. */
  ratio: number;
  minSize?: number;
  maxSize?: number;
}

/**
 * Phóng/thu cả khung quanh TÂM NHÌN THẤY của nó (chụm hai ngón, D121): tâm đứng yên, rộng và cao nhân cùng `ratio`
 * (kẹp trong [minSize, maxSize]), rồi quy về điểm neo giống computeResize.
 */
export function computeScale(i: ScaleInput): ResizeOutput {
  const min = i.minSize ?? 3;
  const max = i.maxSize ?? 1000;
  const r = Number.isFinite(i.ratio) && i.ratio > 0 ? i.ratio : 1;
  const rad = ((i.angle || 0) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const rot = (px: number, py: number) => ({ x: px * cos - py * sin, y: px * sin + py * cos });
  // Tỉ lệ thực sau khi kẹp: giữ nguyên tỉ lệ khung (không méo) bằng cách kẹp theo cạnh ngắn/dài nhất
  // (chỉ chặn khi THU nhỏ dưới min hoặc PHÓNG quá max; khung vốn đã nhỏ/to hơn giới hạn không bị ép đổi khi ratio = 1)
  const lo = Math.min(1, min / Math.min(i.width, i.height));
  const hi = Math.max(1, max / Math.max(i.width, i.height));
  const k = Math.max(lo, Math.min(hi, r));
  const w = i.width * k;
  const h = i.height * k;
  const s0 = rot(i.mx * i.width, i.my * i.height);
  const cx = i.x + i.width / 2 - s0.x;
  const cy = i.y + i.height / 2 - s0.y;
  const s1 = rot(i.mx * w, i.my * h);
  return { x: cx - w / 2 + s1.x, y: cy - h / 2 + s1.y, width: w, height: h };
}

/** Góc xoay mới (độ, 0 đến 359) khi xoay hai ngón (D125): góc gốc cộng độ lệch hướng của đường nối hai ngón, dính vào bội của 90° khi lệch dưới 4°. */
export function pinchRotation(baseAngle: number, a0Rad: number, a1Rad: number): number {
  let d = ((a1Rad - a0Rad) * 180) / Math.PI;
  d = ((((d + 180) % 360) + 360) % 360) - 180; // về khoảng -180..180 để không nhảy khi vượt ±180°
  let deg = Math.round(baseAngle + d);
  deg = ((deg % 360) + 360) % 360;
  const nearest = Math.round(deg / 90) * 90;
  if (Math.abs(deg - nearest) < 4) deg = ((nearest % 360) + 360) % 360;
  return deg;
}
