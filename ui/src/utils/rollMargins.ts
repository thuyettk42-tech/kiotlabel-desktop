/**
 * Lề hai bên của cuộn tem nhiệt (mm).
 * `rollSideMargin` là LỀ TRÁI (giữ tên khóa cũ để mẫu tem đã lưu vẫn đúng); `rollMarginRight` là lề phải,
 * không có thì bằng lề trái (cấu hình cũ chỉ có một lề chung cho hai bên).
 */
export function rollMargins(sheet?: { rollSideMargin?: number; rollMarginRight?: number } | null): { left: number; right: number } {
  // Giá trị không hợp lệ (null/NaN/âm) coi như không có: lề trái mặc định 1 mm, lề phải bằng lề trái
  const ok = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
  const left = sheet && ok(sheet.rollSideMargin) ? sheet.rollSideMargin : 1;
  const right = sheet && ok(sheet.rollMarginRight) ? sheet.rollMarginRight : left;
  return { left, right };
}
