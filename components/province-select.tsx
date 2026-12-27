"use client";

import {
  DEFAULT_PROVINCE,
  provinceSelectOptions,
  resolveProvince,
} from "@/lib/provinces";

type ProvinceSelectProps = {
  id?: string;
  value?: string | null;
  onChange: (value: string) => void;
  required?: boolean;
  className?: string;
};

export function ProvinceSelect({
  id,
  value,
  onChange,
  required = false,
  className = "mt-1 w-full rounded-xl border-2 border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-brand-600",
}: ProvinceSelectProps) {
  const selected = resolveProvince(value);

  return (
    <select
      id={id}
      required={required}
      value={selected}
      autoComplete="address-level1"
      onChange={(event) => onChange(event.target.value || DEFAULT_PROVINCE)}
      className={className}
    >
      {provinceSelectOptions(selected).map((province) => (
        <option key={province} value={province}>
          {province}
        </option>
      ))}
    </select>
  );
}
