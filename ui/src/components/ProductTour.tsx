/**
 * Product tour: lớp làm tối (spotlight) chỉ chừa sáng đúng vùng cần chú ý trên giao diện thật,
 * kèm hộp chú thích (coach mark) có nút Quay lại / Tiếp tục / Bỏ qua.
 * Không dùng thư viện ngoài. Vẽ qua portal ra <body> (ngoài vùng CSS zoom của ứng dụng) nên tọa độ
 * lấy trực tiếp từ getBoundingClientRect. Vùng được làm sáng vẫn bấm được để người dùng thử thật.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { t } from "../i18n";

export interface TourStep {
  id: string;
  /** Bộ chọn CSS của phần tử cần làm sáng; bỏ trống thì hiện hộp ở giữa màn hình. */
  target?: string;
  /** Tùy chọn: làm sáng cả vùng từ `target` đến phần tử này (khung bao chung của hai phần tử). */
  to?: string;
  title: string;
  body: string;
  placement?: "auto" | "top" | "bottom" | "left" | "right";
  /** Chuẩn bị giao diện (mở tab, mở mục...) trước khi tìm phần tử. */
  prepare?: () => void;
}

interface Rect { x: number; y: number; w: number; h: number }

const PAD = 6;       // viền chừa quanh vùng sáng
const GAP = 14;      // khoảng cách hộp chú thích tới vùng sáng
const MARGIN = 12;   // lề tối thiểu so với mép màn hình
const FIND_TIMEOUT_MS = 1600;

function readRect(sel: string, to?: string): Rect | null {
  const el = document.querySelector(sel) as HTMLElement | null;
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return null;
  let x1 = r.left, y1 = r.top, x2 = r.right, y2 = r.bottom;
  if (to) {
    const el2 = document.querySelector(to) as HTMLElement | null;
    const r2 = el2 ? el2.getBoundingClientRect() : null;
    if (r2 && r2.width > 1 && r2.height > 1) {
      x1 = Math.min(x1, r2.left); y1 = Math.min(y1, r2.top); x2 = Math.max(x2, r2.right); y2 = Math.max(y2, r2.bottom);
    }
  }
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

export function ProductTour({ steps, onClose }: { steps: TourStep[]; onClose: () => void }) {
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const [searching, setSearching] = useState(true);
  const [vp, setVp] = useState({ w: window.innerWidth, h: window.innerHeight });
  const [tipSize, setTipSize] = useState({ w: 320, h: 200 });
  const tipRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const step = steps[index];
  const last = index === steps.length - 1;

  const go = useCallback((i: number) => setIndex(Math.max(0, Math.min(steps.length - 1, i))), [steps.length]);
  const next = useCallback(() => { if (index >= steps.length - 1) onClose(); else go(index + 1); }, [index, steps.length, go, onClose]);
  const back = useCallback(() => go(index - 1), [index, go]);

  // Vào bước mới: chuẩn bị giao diện rồi chờ phần tử xuất hiện (tối đa ~1,6 giây), cuộn tới giữa màn hình
  useEffect(() => {
    let cancelled = false;
    setSearching(true);
    setRect(null);
    try { step.prepare?.(); } catch (e) { console.error("tour prepare:", e); }
    if (!step.target) { setSearching(false); return; }
    const start = Date.now();
    const sel = step.target;
    const tick = () => {
      if (cancelled) return;
      const el = document.querySelector(sel) as HTMLElement | null;
      if (el && el.getBoundingClientRect().width > 1) {
        try { el.scrollIntoView({ block: "center", inline: "nearest" }); } catch { /* bỏ qua */ }
        setRect(readRect(sel, step.to));
        setSearching(false);
        return;
      }
      if (Date.now() - start > FIND_TIMEOUT_MS) { setSearching(false); return; } // không thấy: hiện hộp giữa màn hình
      window.setTimeout(tick, 80);
    };
    tick();
    return () => { cancelled = true; };
  }, [index]); // eslint-disable-line react-hooks/exhaustive-deps

  // Theo dõi vị trí phần tử (cuộn, đổi cỡ, bố cục đổi khi người dùng thao tác).
  // Dùng cả rAF (mượt khi đang cuộn) lẫn bộ đếm 120 ms (rAF bị trình duyệt tạm dừng khi cửa sổ bị ẩn/nền).
  useEffect(() => {
    if (!step.target || searching) return;
    let raf = 0;
    const sel = step.target;
    const toSel = step.to;
    const update = () => {
      const r = readRect(sel, toSel);
      setRect((prev) => {
        if (!r) return prev ? null : prev;
        if (prev && Math.abs(prev.x - r.x) < 0.5 && Math.abs(prev.y - r.y) < 0.5 && Math.abs(prev.w - r.w) < 0.5 && Math.abs(prev.h - r.h) < 0.5) return prev;
        return r;
      });
    };
    const loop = () => { update(); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    const timer = window.setInterval(update, 120);
    update();
    return () => { cancelAnimationFrame(raf); window.clearInterval(timer); };
  }, [index, searching, step.target, step.to]);

  useEffect(() => {
    const onResize = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Phím tắt: Esc đóng, ← → Enter điều hướng. Chặn không cho phím lọt xuống trình thiết kế (vd. mũi tên dịch đối tượng đang chọn)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const a = document.activeElement as HTMLElement | null;
      const typing = !!a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA" || a.tagName === "SELECT" || a.isContentEditable);
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onClose(); return; }
      if (typing) return;
      if (e.key === "ArrowRight" || e.key === "Enter") {
        if (e.key === "Enter" && a && a.tagName === "BUTTON" && a !== nextRef.current) return; // để nút khác tự xử lý Enter
        e.preventDefault(); e.stopPropagation(); next();
      } else if (e.key === "ArrowLeft") { e.preventDefault(); e.stopPropagation(); back(); }
      else if (["ArrowUp", "ArrowDown", "Delete", "Backspace"].includes(e.key)) { e.stopPropagation(); }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [next, back, onClose]);

  // Đo hộp chú thích để định vị chính xác; đưa tiêu điểm vào nút "Tiếp tục"
  useLayoutEffect(() => {
    const el = tipRef.current;
    if (el) {
      const r = el.getBoundingClientRect();
      if (Math.abs(r.width - tipSize.w) > 1 || Math.abs(r.height - tipSize.h) > 1) setTipSize({ w: r.width, h: r.height });
    }
  });
  useEffect(() => { nextRef.current?.focus({ preventScroll: true }); }, [index, searching]);

  const hole = rect && step.target
    ? { x: Math.max(0, rect.x - PAD), y: Math.max(0, rect.y - PAD), w: Math.min(vp.w, rect.w + PAD * 2), h: Math.min(vp.h, rect.h + PAD * 2) }
    : null;

  // Vị trí hộp chú thích
  const tw = Math.min(340, vp.w - MARGIN * 2);
  let tipLeft = (vp.w - tw) / 2;
  let tipTop = Math.max(MARGIN, (vp.h - tipSize.h) / 2);
  let side: "top" | "bottom" | "left" | "right" | null = null;
  let arrowOffset = 0;
  if (hole) {
    const room = {
      bottom: vp.h - (hole.y + hole.h) - GAP,
      top: hole.y - GAP,
      right: vp.w - (hole.x + hole.w) - GAP,
      left: hole.x - GAP,
    };
    const want = step.placement && step.placement !== "auto" ? step.placement : null;
    const fits = (s: "top" | "bottom" | "left" | "right") => (s === "top" || s === "bottom" ? room[s] >= tipSize.h : room[s] >= tw);
    const order: Array<"bottom" | "top" | "right" | "left"> = ["bottom", "top", "right", "left"];
    side = want && fits(want) ? want : order.find(fits) || (Object.keys(room) as Array<keyof typeof room>).sort((a, b) => room[b] - room[a])[0];
    const cx = hole.x + hole.w / 2, cy = hole.y + hole.h / 2;
    if (side === "bottom") { tipTop = hole.y + hole.h + GAP; tipLeft = cx - tw / 2; }
    else if (side === "top") { tipTop = hole.y - GAP - tipSize.h; tipLeft = cx - tw / 2; }
    else if (side === "right") { tipLeft = hole.x + hole.w + GAP; tipTop = cy - tipSize.h / 2; }
    else { tipLeft = hole.x - GAP - tw; tipTop = cy - tipSize.h / 2; }
    tipLeft = Math.max(MARGIN, Math.min(vp.w - tw - MARGIN, tipLeft));
    tipTop = Math.max(MARGIN, Math.min(vp.h - tipSize.h - MARGIN, tipTop));
    arrowOffset = side === "top" || side === "bottom"
      ? Math.max(18, Math.min(tw - 18, cx - tipLeft))
      : Math.max(18, Math.min(tipSize.h - 18, cy - tipTop));
  }

  const dark = "rgba(15,23,42,0.64)";
  const blocker = { position: "fixed" as const, background: dark, backdropFilter: "blur(1.5px)", zIndex: 100000 };

  return createPortal(
    <div data-product-tour="true" className="no-print">
      {/* Lớp tối: 4 mảnh quanh vùng sáng, vùng sáng để trống nên vẫn bấm được vào giao diện thật */}
      {hole ? (
        <>
          <div style={{ ...blocker, left: 0, top: 0, width: vp.w, height: hole.y }} />
          <div style={{ ...blocker, left: 0, top: hole.y + hole.h, width: vp.w, height: Math.max(0, vp.h - hole.y - hole.h) }} />
          <div style={{ ...blocker, left: 0, top: hole.y, width: hole.x, height: hole.h }} />
          <div style={{ ...blocker, left: hole.x + hole.w, top: hole.y, width: Math.max(0, vp.w - hole.x - hole.w), height: hole.h }} />
          <div
            aria-hidden="true"
            style={{ position: "fixed", left: hole.x, top: hole.y, width: hole.w, height: hole.h, zIndex: 100001, pointerEvents: "none", borderRadius: 10, border: "2px solid #22b8ec", boxShadow: "0 0 0 4px rgba(34,184,236,0.28)", transition: "all 160ms ease-out" }}
          />
        </>
      ) : (
        <div style={{ ...blocker, left: 0, top: 0, width: vp.w, height: vp.h }} />
      )}

      {/* Hộp chú thích */}
      <div
        ref={tipRef}
        role="dialog"
        aria-live="polite"
        aria-label={step.title}
        style={{ position: "fixed", left: tipLeft, top: tipTop, width: tw, zIndex: 100002, opacity: searching ? 0 : 1, transition: "opacity 120ms" }}
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 p-4 font-sans text-slate-800"
      >
        {side && (
          <span
            aria-hidden="true"
            style={{
              position: "absolute", width: 14, height: 14, background: "#fff", transform: "rotate(45deg)",
              ...(side === "bottom" ? { top: -7, left: arrowOffset - 7, borderLeft: "1px solid #e2e8f0", borderTop: "1px solid #e2e8f0" } : {}),
              ...(side === "top" ? { bottom: -7, left: arrowOffset - 7, borderRight: "1px solid #e2e8f0", borderBottom: "1px solid #e2e8f0" } : {}),
              ...(side === "right" ? { left: -7, top: arrowOffset - 7, borderLeft: "1px solid #e2e8f0", borderBottom: "1px solid #e2e8f0" } : {}),
              ...(side === "left" ? { right: -7, top: arrowOffset - 7, borderRight: "1px solid #e2e8f0", borderTop: "1px solid #e2e8f0" } : {}),
            }}
          />
        )}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-2.5 right-2.5 p-1 rounded-lg text-slate-400 hover:text-red-500 hover:bg-slate-100 cursor-pointer"
          title={t("Đóng hướng dẫn (Esc)")}
          aria-label={t("Đóng hướng dẫn (Esc)")}
        >
          <X className="w-4 h-4" />
        </button>
        <div className="flex items-center gap-2 mb-1 pr-6">
          <span className="text-[10.5px] font-black uppercase tracking-widest text-kiot-cyan whitespace-nowrap">{t("Bước {i}/{n}", { i: index + 1, n: steps.length })}</span>
          <span className="flex items-center gap-1" aria-hidden="true">
            {steps.map((s, i) => (
              <span key={s.id} className={`h-1.5 rounded-full transition-all ${i === index ? "w-3.5 bg-kiot-cyan" : "w-1.5 bg-slate-300"}`} />
            ))}
          </span>
        </div>
        <h3 className="text-[15px] font-extrabold text-slate-900 pr-6 leading-snug">{step.title}</h3>
        <p className="mt-1.5 text-[13px] leading-relaxed text-slate-600 font-medium whitespace-pre-line">{step.body}</p>
        <div className="mt-3 flex items-center justify-end gap-2">
          <div className="flex items-center gap-1.5">
            {!last && (
              <button type="button" onClick={onClose} className="px-2 py-1.5 whitespace-nowrap text-[12px] font-bold text-slate-500 hover:text-slate-800 cursor-pointer">
                {t("Bỏ qua")}
              </button>
            )}
            {index > 0 && (
              <button type="button" onClick={back} className="px-3 py-1.5 whitespace-nowrap rounded-lg border border-slate-300 text-[12px] font-extrabold text-slate-700 hover:bg-slate-50 cursor-pointer">
                {t("Quay lại")}
              </button>
            )}
            <button
              ref={nextRef}
              type="button"
              onClick={next}
              className="px-3.5 py-1.5 whitespace-nowrap rounded-lg bg-kiot-cyan hover:bg-sky-600 text-white text-[12px] font-extrabold shadow-sm cursor-pointer focus:outline-none focus:ring-2 focus:ring-sky-300"
            >
              {last ? t("Đã hiểu") : t("Tiếp tục")}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

export default ProductTour;
