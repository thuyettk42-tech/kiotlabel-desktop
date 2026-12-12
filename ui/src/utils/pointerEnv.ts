/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';

// Điện thoại/máy tính bảng: con trỏ thô (ngón tay) hoặc màn hình hẹp (<768 px, cùng ngưỡng chia khung của App).
export const TOUCH_QUERY = '(pointer: coarse), (max-width: 767px)';

export function useTouchLayout(): boolean {
  const get = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(TOUCH_QUERY).matches;
  const [on, setOn] = useState<boolean>(get);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(TOUCH_QUERY);
    const h = () => setOn(mq.matches);
    h();
    mq.addEventListener('change', h);
    return () => mq.removeEventListener('change', h);
  }, []);
  return on;
}
