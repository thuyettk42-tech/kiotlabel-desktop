import React, { useEffect, useState } from 'react';

type Unit = 'mm' | 'inch';
const fmt = (mm: number, unit: Unit) => String(unit === 'inch' ? parseFloat((mm / 25.4).toFixed(4)) : parseFloat(mm.toFixed(2)));

export interface UnitMmInputProps {
  id: string;
  /** Giá trị chuẩn, luôn tính bằng mm */
  valueMm: number;
  onChangeMm: (mm: number) => void;
  minMm?: number;
  maxMm?: number;
  placeholder?: string;
}

/** Ô nhập số kèm chọn đơn vị mm/inch. Dữ liệu luôn lưu bằng mm. */
export function UnitMmInput({ id, valueMm, onChangeMm, minMm = 0, maxMm = 1000, placeholder }: UnitMmInputProps) {
  const [unit, setUnit] = useState<Unit>('mm');
  const [text, setText] = useState<string>(fmt(valueMm, 'mm'));

  // Đồng bộ khi giá trị đổi từ nơi khác (không ghi đè lúc đang gõ)
  useEffect(() => {
    if (document.activeElement?.id !== id) setText(fmt(valueMm, unit));
  }, [valueMm, unit, id]);

  return (
    <div className="flex border border-gray-300 rounded-lg overflow-hidden bg-white focus-within:ring-1 focus-within:ring-kiot-cyan focus-within:border-kiot-cyan">
      <input
        id={id}
        type="text"
        inputMode="decimal"
        value={text}
        placeholder={placeholder}
        onChange={(e) => {
          const raw = e.target.value;
          setText(raw);
          const v = raw.trim() === '' ? 0 : parseFloat(raw.replace(',', '.'));
          if (!isFinite(v) || v < 0) return;
          const mm = unit === 'inch' ? v * 25.4 : v;
          if (mm < minMm) return;
          onChangeMm(Math.round(Math.min(mm, maxMm) * 1000) / 1000);
        }}
        onBlur={() => setText(fmt(Math.max(minMm, Math.min(valueMm, maxMm)), unit))}
        className="min-w-0 flex-1 pl-2 pr-1 py-1.5 text-[13.5px] font-bold font-mono text-black bg-white outline-none"
      />
      <select
        aria-label="unit"
        value={unit}
        onChange={(e) => setUnit(e.target.value as Unit)}
        className="bg-gray-50 border-l border-gray-300 px-1.5 py-1.5 text-xs font-extrabold outline-none text-slate-600 hover:text-slate-900 cursor-pointer"
      >
        <option value="mm">mm</option>
        <option value="inch">inch</option>
      </select>
    </div>
  );
}

export default UnitMmInput;
