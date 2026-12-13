/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Lock, Maximize2, Unlock } from "lucide-react";
import { t } from "../i18n";
import type { LabelObject } from "../types";
import { NUDGE_STEPS_MM } from "../utils/nudge";
import { applyBoxField, boxFieldValues, parseMmInput, type BoxField } from "../utils/touchEdit";

interface Props {
  /** Đối tượng đang chọn khi chỉ chọn MỘT (ô số X/Y/Rộng/Cao chỉ có ở trường hợp này). */
  obj: LabelObject | null;
  /** Có ít nhất một đối tượng được chọn (nút dịch chuyển hoạt động). */
  hasSelection: boolean;
  labelW: number;
  labelH: number;
  onUpdate: (o: LabelObject) => void;
  /** Dịch (dx, dy) mm; được gọi lặp khi giữ nút. onStart/onEnd bao quanh một lần bấm/giữ để App gộp thành MỘT mục hoàn tác. */
  onNudgeMove: (dx: number, dy: number) => void;
  onNudgeStart: () => void;
  onNudgeEnd: () => void;
  onFit: () => void;
  locked: boolean;
  onToggleLock: () => void;
  /** Chế độ Chọn nhiều bằng cảm ứng (D125): chạm từng đối tượng để thêm/bớt khỏi nhóm chọn. */
  multiSelect: boolean;
  onToggleMultiSelect: () => void;
}

const STEP_KEY = "kiotlabel_nudge_step";
const fmt = (n: number) => String(n).replace(".", ",");
// Kích thước nút luôn đủ to cho ngón tay dù "Zoom giao diện" đang thu nhỏ: --kl-z do App đặt trên khung ngoài cùng
const U = (n: number) => `calc(${n}px / var(--kl-z, 1))`;

function MmField({ id, label, value, disabled, onCommit }: { id: string; label: string; value: number | null; disabled: boolean; onCommit: (n: number) => void }) {
  const show = (v: number | null) => (v === null ? "" : String(v));
  const [text, setText] = useState<string>(show(value));
  const latest = useRef<number | null>(value);
  latest.current = value;
  useEffect(() => { setText(show(value)); }, [value]);
  const commit = () => {
    const n = parseMmInput(text);
    if (n !== null && !disabled) onCommit(n);
    // Giá trị bị kẹp hoặc không đổi thì ô vẫn phải hiện giá trị THẬT sau khi áp dụng
    window.setTimeout(() => setText(show(latest.current)), 0);
  };
  return (
    <label className="flex flex-col gap-0.5 min-w-0" htmlFor={id}>
      <span className="text-slate-500 font-bold kl-t-note">{label}</span>
      <input
        id={id}
        data-testid={id}
        type="text"
        inputMode="decimal"
        disabled={disabled}
        value={disabled ? "" : text}
        placeholder="–"
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); e.stopPropagation(); }}
        onFocus={(e) => e.target.select()}
        style={{ height: U(40) }}
        className="w-full min-w-0 px-2 rounded-lg border border-slate-300 bg-white text-slate-800 font-mono font-bold text-center disabled:bg-slate-100 disabled:text-slate-300 focus:border-kiot-cyan focus:ring-1 focus:ring-kiot-cyan outline-none kl-t-value"
      />
    </label>
  );
}

/**
 * Thanh chỉnh sửa cho cảm ứng (D121, D122), nằm dưới bàn thiết kế (không phủ lên tem):
 *  - hàng 1: nút dịch chuyển ← ↑ ↓ → với bước 0,1/0,5/1 mm (giữ để lặp), Vừa khung, Khóa cuộn;
 *  - hàng 2: ô số X, Y, Rộng, Cao (mm) của đối tượng đang chọn.
 * Luôn hiện đủ hai hàng (khi chưa chọn thì mờ) để chiều cao không đổi và tem "Vừa khung" không bị che hay nhảy.
 */
export function TouchEditBar({ obj, hasSelection, labelW, labelH, onUpdate, onNudgeMove, onNudgeStart, onNudgeEnd, onFit, locked, onToggleLock, multiSelect, onToggleMultiSelect }: Props) {
  const [stepIdx, setStepIdx] = useState<number>(() => {
    try {
      const v = parseFloat(localStorage.getItem(STEP_KEY) || "");
      const i = (NUDGE_STEPS_MM as readonly number[]).indexOf(v);
      return i >= 0 ? i : 1;
    } catch {
      return 1;
    }
  });
  const step = NUDGE_STEPS_MM[stepIdx];
  const timers = useRef<{ delay: number | null; rep: number | null }>({ delay: null, rep: null });
  const active = useRef(false);

  const stop = () => {
    if (timers.current.delay !== null) { clearTimeout(timers.current.delay); timers.current.delay = null; }
    if (timers.current.rep !== null) { clearInterval(timers.current.rep); timers.current.rep = null; }
    if (active.current) { active.current = false; onNudgeEnd(); }
  };
  useEffect(() => stop, []); // eslint-disable-line react-hooks/exhaustive-deps

  const begin = (dx: number, dy: number) => (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!hasSelection) return;
    stop();
    active.current = true;
    onNudgeStart();
    onNudgeMove(dx * step, dy * step);
    timers.current.delay = window.setTimeout(() => {
      timers.current.rep = window.setInterval(() => onNudgeMove(dx * step, dy * step), 70);
    }, 350);
  };
  const arrow = (dx: number, dy: number) => ({
    onPointerDown: begin(dx, dy),
    onPointerUp: stop,
    onPointerCancel: stop,
    onPointerLeave: stop,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });

  const btn = "flex items-center justify-center rounded-xl bg-white border border-slate-300 text-slate-700 active:bg-sky-100 active:border-kiot-cyan shadow-sm cursor-pointer select-none disabled:opacity-40 disabled:cursor-default";
  const vals = obj ? boxFieldValues(obj, labelW, labelH) : null;
  const commitField = (f: BoxField) => (n: number) => { if (obj) { const next = applyBoxField(obj, f, n, labelW, labelH); if (next !== obj) onUpdate(next); } };

  return (
    <div
      className="shrink-0 no-print bg-white/95 border-t border-slate-200 px-2 py-1.5 space-y-1.5 select-none"
      style={{ touchAction: "manipulation" }}
      data-testid="touch-edit-bar"
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div className="flex items-center gap-1.5 flex-wrap">
        <button type="button" disabled={!hasSelection} aria-label={t("Dịch sang trái")} data-testid="nudge-left" style={{ width: U(44), height: U(44) }} className={btn} {...arrow(-1, 0)}><ArrowLeft className="w-5 h-5" /></button>
        <div className="flex flex-col gap-1">
          <button type="button" disabled={!hasSelection} aria-label={t("Dịch lên")} data-testid="nudge-up" style={{ width: U(44), height: U(20) }} className={`${btn} !rounded-lg`} {...arrow(0, -1)}><ArrowUp className="w-4 h-4" /></button>
          <button type="button" disabled={!hasSelection} aria-label={t("Dịch xuống")} data-testid="nudge-down" style={{ width: U(44), height: U(20) }} className={`${btn} !rounded-lg`} {...arrow(0, 1)}><ArrowDown className="w-4 h-4" /></button>
        </div>
        <button type="button" disabled={!hasSelection} aria-label={t("Dịch sang phải")} data-testid="nudge-right" style={{ width: U(44), height: U(44) }} className={btn} {...arrow(1, 0)}><ArrowRight className="w-5 h-5" /></button>
        <button
          type="button"
          data-testid="nudge-step"
          title={t("Bước dịch mỗi lần bấm")}
          onClick={() => {
            const next = (stepIdx + 1) % NUDGE_STEPS_MM.length;
            setStepIdx(next);
            try { localStorage.setItem(STEP_KEY, String(NUDGE_STEPS_MM[next])); } catch { /* bỏ qua */ }
          }}
          style={{ height: U(44), minWidth: U(58) }}
          className="px-2 rounded-xl bg-slate-100 border border-slate-300 text-slate-700 font-extrabold cursor-pointer select-none kl-t-btn"
        >
          {fmt(step)} {t("mm")}
        </button>
        <div className="flex items-center gap-1.5 ml-auto">
          <button
            type="button"
            data-testid="touch-multi"
            aria-pressed={multiSelect}
            onClick={onToggleMultiSelect}
            title={t("Chọn nhiều: chạm từng đối tượng để thêm hoặc bớt khỏi nhóm chọn")}
            style={{ height: U(44) }}
            className={`px-2.5 rounded-xl border font-extrabold flex items-center gap-1 cursor-pointer select-none kl-t-btn ${multiSelect ? "bg-kiot-cyan text-white border-kiot-cyan" : "bg-white text-slate-700 border-slate-300"}`}
          >
            <span>{t("Chọn nhiều")}</span>
          </button>
          <button type="button" data-testid="touch-fit" onClick={onFit} title={t("Thu phóng để cả tem vừa khung nhìn")} style={{ height: U(44) }} className="px-2.5 rounded-xl bg-white border border-slate-300 text-slate-700 font-extrabold flex items-center gap-1 cursor-pointer select-none active:bg-sky-100 kl-t-btn">
            <Maximize2 className="w-4 h-4 shrink-0" /><span>{t("Vừa khung")}</span>
          </button>
          <button
            type="button"
            data-testid="touch-lock"
            aria-pressed={locked}
            onClick={onToggleLock}
            title={locked ? t("Đang khóa cuộn: bấm để mở khóa") : t("Khóa cuộn bàn thiết kế khi chỉnh tem")}
            style={{ height: U(44), width: U(44) }}
            className={`rounded-xl border flex items-center justify-center cursor-pointer select-none ${locked ? "bg-kiot-cyan text-white border-kiot-cyan" : "bg-white text-slate-700 border-slate-300"}`}
          >
            {locked ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
          </button>
        </div>
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        <MmField id="touch-field-x" label="X (mm)" value={vals ? vals.x : null} disabled={!obj} onCommit={commitField("x")} />
        <MmField id="touch-field-y" label="Y (mm)" value={vals ? vals.y : null} disabled={!obj} onCommit={commitField("y")} />
        <MmField id="touch-field-width" label={t("Rộng (mm)")} value={vals ? vals.width : null} disabled={!obj} onCommit={commitField("width")} />
        <MmField id="touch-field-height" label={t("Cao (mm)")} value={vals ? vals.height : null} disabled={!obj} onCommit={commitField("height")} />
      </div>
    </div>
  );
}

export default TouchEditBar;
