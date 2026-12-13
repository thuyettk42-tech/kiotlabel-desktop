/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { rollMargins } from './rollMargins';

/**
 * Cuộn tem nhiều cột cho lệnh ZPL/TSPL (D130).
 *
 * Bố cục lấy CÙNG hình học với PDF cuộn (`vectorPdf/pages.ts`): một "hàng" = một lần in rộng
 * `cols * rộng tem + (cols - 1) * khoảng cách cột + lề trái + lề phải`, cao đúng một tem; ô thứ c của hàng
 * đặt tại `lề trái + c * (rộng tem + khoảng cách cột)`; thứ tự ô theo thứ tự tem trong lô (hết hàng này xuống hàng kế).
 */

export interface RollColumns {
  /** Số cột (>= 1). */
  cols: number;
  /** Bề rộng toàn cuộn (mm): đây là `^PW` của ZPL và `SIZE` của TSPL. */
  totalWidthMm: number;
  /** Vị trí x (mm) của mép trái từng ô so với mép trái cuộn. */
  offsetsMm: number[];
}

/** Hình học cuộn nhiều cột từ khổ tem và cấu hình cuộn; cols < 1 hoặc không hợp lệ thì coi như 1 cột. */
export function rollColumns(
  labelWidthMm: number,
  sheet?: { cols?: number; colGap?: number; rollSideMargin?: number; rollMarginRight?: number } | null,
): RollColumns {
  const cols = Math.max(1, Math.min(20, Math.floor(Number(sheet?.cols)) || 1));
  const gap = Number.isFinite(sheet?.colGap) && (sheet!.colGap as number) > 0 ? (sheet!.colGap as number) : 0;
  const { left, right } = rollMargins(sheet);
  // Một cột: giữ nguyên hành vi cũ (mỗi lệnh = một tem rộng đúng khổ tem, không cộng lề)
  if (cols === 1) return { cols: 1, totalWidthMm: labelWidthMm, offsetsMm: [0] };
  const offsetsMm = Array.from({ length: cols }, (_, c) => left + c * (labelWidthMm + gap));
  const totalWidthMm = cols * labelWidthMm + (cols - 1) * gap + left + right;
  return { cols, totalWidthMm: Math.round(totalWidthMm * 1000) / 1000, offsetsMm };
}

export interface RollRow {
  /** Chỉ số "lô tem" (job) của từng ô trong hàng, từ trái sang phải; hàng cuối có thể ít ô hơn số cột. */
  cells: number[];
  /** Số lần in liên tiếp đúng hàng này (^PQ / PRINT). */
  copies: number;
}

/** ^PQ và PRINT nhận tối đa 9999. */
export const MAX_ROW_COPIES = 9999;

/**
 * Xếp các lô tem vào hàng. `counts[i]` là số bản của lô i (thứ tự giữ nguyên). Các hàng đầy giống hệt nhau
 * được gộp thành một hàng với `copies` (không bung từng tem ra nên lô lớn vẫn nhẹ).
 */
export function planRollRows(counts: number[], cols: number): RollRow[] {
  const n = Math.max(1, Math.floor(cols) || 1);
  const rows: RollRow[] = [];
  let cur: number[] = [];
  const pushFull = (job: number, copies: number) => {
    let left = copies;
    while (left > 0) {
      const c = Math.min(left, MAX_ROW_COPIES);
      rows.push({ cells: Array(n).fill(job), copies: c });
      left -= c;
    }
  };
  counts.forEach((count, job) => {
    let k = Math.max(0, Math.floor(count) || 0);
    while (k > 0) {
      if (cur.length === 0 && k >= n) {
        const f = Math.floor(k / n);
        pushFull(job, f);
        k -= f * n;
      } else {
        const take = Math.min(n - cur.length, k);
        for (let i = 0; i < take; i++) cur.push(job);
        k -= take;
        if (cur.length === n) { rows.push({ cells: cur, copies: 1 }); cur = []; }
      }
    }
  });
  if (cur.length > 0) rows.push({ cells: cur, copies: 1 });
  return rows;
}

/** Tổng số tem trong kế hoạch (để kiểm: phải bằng tổng số bản của các lô). */
export function rollTotalLabels(rows: RollRow[]): number {
  return rows.reduce((s, r) => s + r.cells.length * r.copies, 0);
}
