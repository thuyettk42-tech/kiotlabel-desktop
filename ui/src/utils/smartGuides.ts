/**
 * Đường gióng thông minh (Smart Guides): khi kéo / dịch phím một hoặc nhiều đối tượng,
 * tìm các đường thẳng đứng và nằm ngang mà mép trái/giữa/phải (hoặc trên/giữa/dưới) của đối tượng
 * trùng với mép/tâm của đối tượng khác hoặc của phôi tem.
 * Hàm thuần (không phụ thuộc React), tọa độ mm tính từ góc trên-trái của tem.
 */
import type { LabelObject } from '../types';
import { getVisualBounds, type Bounds } from './arrange';

export interface GuideLines {
  /** Vị trí x (mm) của các đường gióng dọc */
  v: number[];
  /** Vị trí y (mm) của các đường gióng ngang */
  h: number[];
}

export interface SnapResult {
  dx: number;
  dy: number;
  guides: GuideLines;
}

/** Sai số coi là "trùng nhau" khi vẽ đường gióng (mm). */
export const GUIDE_EPS = 0.05;

function axisSnap(
  moving: number[],
  targets: number[],
  threshold: number
): { delta: number; lines: number[] } {
  let best: number | null = null;
  for (const m of moving) {
    for (const t of targets) {
      const d = t - m;
      if (Math.abs(d) <= threshold && (best === null || Math.abs(d) < Math.abs(best))) best = d;
    }
  }
  if (best === null) return { delta: 0, lines: [] };
  const lines: number[] = [];
  for (const m of moving) {
    for (const t of targets) {
      if (Math.abs(m + best - t) <= GUIDE_EPS && !lines.some(l => Math.abs(l - t) <= GUIDE_EPS)) lines.push(t);
    }
  }
  return { delta: best, lines };
}

function xLines(b: Bounds): number[] {
  return [b.left, (b.left + b.right) / 2, b.right];
}
function yLines(b: Bounds): number[] {
  return [b.top, (b.top + b.bottom) / 2, b.bottom];
}

/** Các khung đích: phôi tem (mép + tâm) và các đối tượng khác. */
export function buildTargets(
  objects: LabelObject[],
  excludeIds: string[],
  labelW: number,
  labelH: number
): { xs: number[]; ys: number[] } {
  const xs = [0, labelW / 2, labelW];
  const ys = [0, labelH / 2, labelH];
  for (const o of objects) {
    if (excludeIds.includes(o.id)) continue;
    const b = getVisualBounds(o, labelW, labelH);
    xs.push(...xLines(b));
    ys.push(...yLines(b));
  }
  return { xs, ys };
}

/**
 * Tính độ dịch cần thêm để khung `moving` hút vào đường gióng gần nhất (trong ngưỡng `threshold` mm)
 * và danh sách đường gióng sau khi hút.
 */
export function computeSnap(
  moving: Bounds,
  targets: { xs: number[]; ys: number[] },
  threshold: number
): SnapResult {
  const sx = axisSnap(xLines(moving), targets.xs, threshold);
  const sy = axisSnap(yLines(moving), targets.ys, threshold);
  return { dx: sx.delta, dy: sy.delta, guides: { v: sx.lines, h: sy.lines } };
}

/** Chỉ tìm các đường gióng đang trùng (không hút), dùng khi dịch bằng phím mũi tên. */
export function findAlignedGuides(
  moving: Bounds,
  targets: { xs: number[]; ys: number[] }
): GuideLines {
  const sx = axisSnap(xLines(moving), targets.xs, GUIDE_EPS);
  const sy = axisSnap(yLines(moving), targets.ys, GUIDE_EPS);
  return { v: sx.lines, h: sy.lines };
}

/** Khung bao chung của nhóm đối tượng, mỗi đối tượng có thể bị dịch (dx, dy) mm. */
export function movingBounds(
  objects: LabelObject[],
  positions: Array<{ id: string; x: number; y: number }>,
  labelW: number,
  labelH: number
): Bounds | null {
  const list: Bounds[] = [];
  for (const p of positions) {
    const o = objects.find(ob => ob.id === p.id);
    if (!o) continue;
    list.push(getVisualBounds({ ...o, x: p.x, y: p.y }, labelW, labelH));
  }
  if (list.length === 0) return null;
  return {
    left: Math.min(...list.map(b => b.left)),
    top: Math.min(...list.map(b => b.top)),
    right: Math.max(...list.map(b => b.right)),
    bottom: Math.max(...list.map(b => b.bottom))
  };
}
