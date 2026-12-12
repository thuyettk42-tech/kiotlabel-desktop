/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Nghe thao tác kéo trên window cho CẢ chuột lẫn cảm ứng/bút (D121).
// - Chuột: mousemove/mouseup như trước.
// - Cảm ứng và bút: pointermove/pointerup/pointercancel (cảm ứng KHÔNG sinh mousemove khi kéo ngón tay).
// Sự kiện pointer của chuột bị bỏ qua để mỗi thao tác chỉ xử lý MỘT lần. PointerEvent là MouseEvent nên cùng một hàm xử lý dùng được.
// `target` mặc định là window; tham số này để test được bằng node.
export function listenDrag(
  onMove: (e: MouseEvent) => void,
  onUp: () => void,
  target: EventTarget = window,
): () => void {
  const isMouse = (e: Event) => (e as PointerEvent).pointerType === 'mouse';
  const move = (e: Event) => { if (!isMouse(e)) onMove(e as MouseEvent); };
  const up = (e: Event) => { if (!isMouse(e)) onUp(); };
  const mouseMove = (e: Event) => onMove(e as MouseEvent);
  const mouseUp = () => onUp();
  target.addEventListener('mousemove', mouseMove);
  target.addEventListener('mouseup', mouseUp);
  target.addEventListener('pointermove', move);
  target.addEventListener('pointerup', up);
  target.addEventListener('pointercancel', up);
  return () => {
    target.removeEventListener('mousemove', mouseMove);
    target.removeEventListener('mouseup', mouseUp);
    target.removeEventListener('pointermove', move);
    target.removeEventListener('pointerup', up);
    target.removeEventListener('pointercancel', up);
  };
}

/** Chỉ xử lý nếu là cảm ứng hoặc bút (chuột đã có onMouseDown riêng). */
export function isTouchOrPen(e: { pointerType?: string }): boolean {
  return e.pointerType === 'touch' || e.pointerType === 'pen';
}
