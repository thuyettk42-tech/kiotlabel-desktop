// Làm sạch dữ liệu thiết kế đọc từ bản nháp (localStorage), tab, mẫu đã lưu hay tệp .kvl: dữ liệu hỏng/thiếu trường
// không được làm sập giao diện, không sinh NaN và không làm nhập dở dang. Hàm thuần, không gọi t() ở mức module.
import type { DesignerTab, LabelConfig, LabelObject, SheetLayoutConfig } from '../types';
import { sanitizeLabelConfig, sanitizeObjects } from '../utils';

export const DEFAULT_SHEET_CONFIG: SheetLayoutConfig = {
  mode: 'thermal',
  paperSize: 'A4',
  customWidth: 210,
  customHeight: 297,
  orientation: 'portrait',
  marginTop: 10,
  marginBottom: 10,
  marginLeft: 10,
  marginRight: 10,
  rows: 8,
  cols: 1,
  rowGap: 0,
  colGap: 0,
  showBorder: false,
  borderWidth: 1,
  borderRadius: 2,
  borderColor: '#9ca3af',
  rollSideMargin: 1,
};

const isPlainObject = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v);

function num(v: unknown, min: number, max: number, def: number): number {
  const n = typeof v === 'number' ? v : parseFloat(String(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
}
const oneOf = <T extends string>(v: unknown, allowed: readonly T[], def: T): T => (allowed as readonly string[]).includes(v as string) ? (v as T) : def;

/** Cấu hình tờ in: trường thiếu lấy mặc định, số ép vào khoảng hợp lý, giá trị rời rạc phải thuộc danh sách cho phép. */
export function sanitizeSheetConfig(raw: unknown): SheetLayoutConfig {
  if (!isPlainObject(raw)) return { ...DEFAULT_SHEET_CONFIG }; // không có gì dùng được: lấy toàn bộ mặc định
  const r: any = raw;
  const d = DEFAULT_SHEET_CONFIG;
  const out: SheetLayoutConfig = {
    ...r,
    mode: oneOf(r.mode, ['thermal', 'office'] as const, d.mode),
    paperSize: oneOf(r.paperSize, ['A4', 'A5', 'custom'] as const, d.paperSize),
    customWidth: num(r.customWidth, 10, 2000, d.customWidth),
    customHeight: num(r.customHeight, 10, 2000, d.customHeight),
    orientation: oneOf(r.orientation, ['portrait', 'landscape'] as const, d.orientation),
    marginTop: num(r.marginTop, 0, 500, d.marginTop),
    marginBottom: num(r.marginBottom, 0, 500, d.marginBottom),
    marginLeft: num(r.marginLeft, 0, 500, d.marginLeft),
    marginRight: num(r.marginRight, 0, 500, d.marginRight),
    rows: Math.round(num(r.rows, 1, 200, d.rows)),
    cols: Math.round(num(r.cols, 1, 50, d.cols)),
    rowGap: num(r.rowGap, 0, 200, d.rowGap),
    colGap: num(r.colGap, 0, 200, d.colGap),
    showBorder: typeof r.showBorder === 'boolean' ? r.showBorder : d.showBorder,
    borderWidth: num(r.borderWidth, 0, 50, d.borderWidth),
    borderRadius: num(r.borderRadius, 0, 200, d.borderRadius),
    borderColor: typeof r.borderColor === 'string' && r.borderColor ? r.borderColor : d.borderColor,
  };
  // Hai lề cuộn là tùy chọn: cấu hình cũ không có thì giữ nguyên "không có" (cách tính cũ dùng chung hai bên)
  if (r.rollSideMargin !== undefined) out.rollSideMargin = num(r.rollSideMargin, 0, 200, d.rollSideMargin ?? 1);
  if (r.rollMarginRight !== undefined) out.rollMarginRight = num(r.rollMarginRight, 0, 200, d.rollSideMargin ?? 1);
  return out;
}

const MAX_EXCEL_COLUMNS = 1000;

/** Tên cột Excel: chỉ nhận mảng, mỗi phần tử ép thành chuỗi không rỗng, bỏ trùng. */
export function sanitizeExcelColumns(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const c of raw) {
    if (c === null || c === undefined || typeof c === 'object') continue;
    const s = String(c);
    if (!s || seen.has(s)) continue;
    seen.add(s);
    out.push(s);
    if (out.length >= MAX_EXCEL_COLUMNS) break;
  }
  return out;
}

/** Dòng dữ liệu Excel dạng đối tượng {tên cột: giá trị}: bỏ dòng không phải đối tượng. */
export function sanitizeExcelData(raw: unknown): any[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(isPlainObject);
}

/** Dòng Excel nén (mảng giá trị theo thứ tự cột) về dạng đối tượng; dòng không phải mảng bị bỏ, giá trị thiếu thành chuỗi rỗng. */
export function compactRowsToObjects(rows: unknown, cols: string[]): Record<string, string>[] {
  if (!Array.isArray(rows)) return [];
  const out: Record<string, string>[] = [];
  for (const row of rows) {
    if (!Array.isArray(row)) continue;
    const item: Record<string, string> = {};
    cols.forEach((name, i) => { item[name] = row[i] === undefined || row[i] === null ? '' : String(row[i]); });
    out.push(item);
  }
  return out;
}

const MAX_HISTORY = 100;
const str = (v: unknown, def = '') => (typeof v === 'string' ? v : def);

/** Một tab đọc từ localStorage: bảo đảm đủ mọi trường đúng kiểu. */
export function sanitizeTab(raw: unknown, index: number, fallbackName: string): DesignerTab | null {
  if (!isPlainObject(raw)) return null;
  const labelRaw = isPlainObject(raw.labelConfig) ? raw.labelConfig : { name: fallbackName };
  const labelConfig = sanitizeLabelConfig(labelRaw) as LabelConfig;
  if (typeof labelConfig.name !== 'string') labelConfig.name = fallbackName;
  const excelData = sanitizeExcelData(raw.excelData);
  const rowIndex = Number.isInteger(raw.currentExcelRowIndex) ? raw.currentExcelRowIndex : 0;
  const history = (v: unknown): LabelObject[][] => Array.isArray(v) ? v.slice(-MAX_HISTORY).map((h) => sanitizeObjects(h)) : [];
  return {
    id: str(raw.id) || `tab-fix-${index}-${Math.random().toString(36).slice(2, 8)}`,
    name: str(raw.name) || labelConfig.name || fallbackName,
    labelConfig,
    sheetConfig: sanitizeSheetConfig(raw.sheetConfig),
    objects: sanitizeObjects(raw.objects),
    excelData,
    excelColumns: sanitizeExcelColumns(raw.excelColumns),
    excelFileName: str(raw.excelFileName),
    excelFileBase64: str(raw.excelFileBase64),
    excelFilePath: typeof raw.excelFilePath === 'string' ? raw.excelFilePath : null,
    currentExcelRowIndex: Math.min(Math.max(0, rowIndex), Math.max(0, excelData.length - 1)),
    past: history(raw.past),
    future: history(raw.future),
    selectedId: typeof raw.selectedId === 'string' ? raw.selectedId : null,
    selectedIds: Array.isArray(raw.selectedIds) ? raw.selectedIds.filter((x: unknown) => typeof x === 'string') : [],
    officePreviewMode: raw.officePreviewMode === 'sheet' ? 'sheet' : 'design',
    printCopies: Math.round(num(raw.printCopies, 1, 9999, 24)),
    printQuantityMode: raw.printQuantityMode === 'excel_column' ? 'excel_column' : 'constant',
    printQuantityColumn: str(raw.printQuantityColumn),
  };
}

/** Danh sách mẫu đã lưu: phải là mảng, mỗi phần tử là đối tượng có tên; tối đa 20 mẫu (giới hạn của ứng dụng). */
export function sanitizeSavedDesigns(raw: unknown): any[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((d) => isPlainObject(d) && typeof d.name === 'string').slice(0, 20);
}
