/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { LabelObject } from '../types';

// Dịch các đối tượng đang chọn một khoảng (mm) bằng nút trên màn hình (cảm ứng, D121). Hàm thuần, test được bằng node.

export const NUDGE_STEPS_MM = [0.1, 0.5, 1] as const;
export type NudgeStep = (typeof NUDGE_STEPS_MM)[number];

const r1 = (n: number) => Math.round(n * 10) / 10;

/** Dịch (dx, dy) mm cho các đối tượng có id trong `ids`; đối tượng khác giữ nguyên (cùng tham chiếu). Không có gì đổi thì trả đúng mảng cũ. */
export function nudgeObjects(objects: LabelObject[], ids: string[], dx: number, dy: number): LabelObject[] {
  if (!ids.length || (!dx && !dy)) return objects;
  const set = new Set(ids);
  let changed = false;
  const next = objects.map((o) => {
    if (!set.has(o.id)) return o;
    changed = true;
    return { ...o, x: r1(o.x + dx), y: r1(o.y + dy) };
  });
  return changed ? next : objects;
}
