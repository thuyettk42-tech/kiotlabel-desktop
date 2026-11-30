/**
 * Lề hai bên của cuộn tem nhiệt (mm).
 * `rollSideMargin` là LỀ TRÁI (giữ tên khóa cũ để mẫu tem đã lưu vẫn đúng); `rollMarginRight` là lề phải,
 * không có thì bằng lề trái (cấu hình cũ chỉ có một lề chung cho hai bên).
 */
export function rollMargins(sheet?: { rollSideMargin?: number; rollMarginRight?: number } | null): { left: number; right: number } {
  const left = sheet && sheet.rollSideMargin !== undefined ? sheet.rollSideMargin : 1;
  const right = sheet && sheet.rollMarginRight !== undefined ? sheet.rollMarginRight : left;
  return { left, right };
}
