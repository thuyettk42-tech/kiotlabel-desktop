import type { LabelObject } from '../types';

export type BarcodeTextAlign = 'left' | 'center' | 'right';

/**
 * Căn lề chữ nhãn của mã vạch. Nếu người dùng đã chọn (barcodeTextAlign) thì dùng đúng lựa chọn đó;
 * chưa chọn thì suy ra từ "điểm gốc chữ" (textFlowOrigin) như trước đây, để tem đã lưu không bị đổi hình.
 */
export function resolveBarcodeTextAlign(
  align: BarcodeTextAlign | undefined,
  origin: LabelObject['textFlowOrigin'] | undefined,
): BarcodeTextAlign {
  if (align === 'left' || align === 'center' || align === 'right') return align;
  const o = origin || 'center';
  if (o.endsWith('left')) return 'left';
  if (o.endsWith('right')) return 'right';
  return 'center';
}
