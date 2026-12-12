/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { t } from "../i18n";
import { listQuickFields, type QuickField } from "../utils/quickEntry";
import type { LabelObject } from "../types";

interface Props {
  objects: LabelObject[];
  onFocusField: () => void;
  onChangeField: (id: string, value: string) => void;
  onBlurField: () => void;
}

const fieldLabel = (f: QuickField): string => {
  const n = f.index;
  const many = f.countOfType > 1;
  if (f.type === "text") return many ? t("Văn bản {n}", { n }) : t("Văn bản");
  if (f.type === "barcode") return many ? t("Mã vạch {n}", { n }) : t("Mã vạch");
  return many ? t("Mã QR {n}", { n }) : t("Mã QR");
};

/**
 * Khung "Nhập nhanh" (Bước 4): gõ nội dung từng thành phần trên tem rồi in, không cần Excel.
 * Ô nhập cập nhật tem ngay; lịch sử hoàn tác chỉ ghi MỘT mục cho mỗi lần gõ xong (do App.tsx xử lý ở onFocusField/onBlurField).
 */
export function QuickEntry({ objects, onFocusField, onChangeField, onBlurField }: Props) {
  const fields = listQuickFields(objects);
  return (
    <div className="space-y-2 pb-1.5" data-testid="quick-entry">
      <label className="block font-black text-slate-500 uppercase tracking-wider select-none kl-t-group">
        {t("NHẬP NHANH")}</label>
      <p className="text-slate-500 font-semibold leading-snug kl-t-note">
        {t("Gõ nội dung từng thành phần trên tem rồi in, không cần Excel. Tem xem trước đổi theo ngay.")}</p>
      {fields.length === 0 ? (
        <p className="text-amber-950 font-semibold bg-amber-50 p-1.5 rounded-md border border-amber-200 kl-t-note">
          {t("Chưa có thành phần nào để nhập. Thêm Văn bản, Mã vạch hoặc Mã QR ở Bước 3.")}</p>
      ) : (
        <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
          {fields.map((f) => (
            <div key={f.id}>
              <label className="block text-slate-500 font-bold select-none mb-0.5 kl-t-label" htmlFor={`quick-${f.id}`}>
                {fieldLabel(f)}</label>
              {f.boundColumn ? (
                <div className="px-2 py-1.5 bg-slate-100 border border-slate-200 rounded-lg text-slate-500 font-semibold kl-t-note">
                  {t("Lấy từ cột Excel: {col}", { col: f.boundColumn })}</div>
              ) : f.type === "text" ? (
                <textarea
                  id={`quick-${f.id}`}
                  data-testid="quick-field"
                  rows={f.content.includes("\n") ? 2 : 1}
                  value={f.content}
                  onFocus={onFocusField}
                  onChange={(e) => onChangeField(f.id, e.target.value)}
                  onBlur={onBlurField}
                  className="w-full px-2 py-1.5 bg-white border border-gray-300 rounded-lg text-slate-800 font-bold resize-none focus:border-kiot-cyan focus:ring-1 focus:ring-kiot-cyan outline-none kl-t-value"
                />
              ) : (
                <input
                  id={`quick-${f.id}`}
                  data-testid="quick-field"
                  type="text"
                  value={f.content}
                  onFocus={onFocusField}
                  onChange={(e) => onChangeField(f.id, e.target.value)}
                  onBlur={onBlurField}
                  className="w-full px-2 py-1.5 bg-white border border-gray-300 rounded-lg text-slate-800 font-bold font-mono focus:border-kiot-cyan focus:ring-1 focus:ring-kiot-cyan outline-none kl-t-value"
                />
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default QuickEntry;
