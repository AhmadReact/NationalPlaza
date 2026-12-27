export const DEFAULT_PROVINCE = "Punjab";

export const PAKISTAN_PROVINCES = [
  "Punjab",
  "Sindh",
  "Khyber Pakhtunkhwa",
  "Balochistan",
  "Islamabad Capital Territory",
  "Gilgit-Baltistan",
  "Azad Jammu and Kashmir",
] as const;

export type PakistanProvince = (typeof PAKISTAN_PROVINCES)[number];

export function isPakistanProvince(value: string): value is PakistanProvince {
  return (PAKISTAN_PROVINCES as readonly string[]).includes(value);
}

export function provinceSelectOptions(current?: string | null): string[] {
  const value = current?.trim() ?? "";
  if (value && !isPakistanProvince(value)) {
    return [value, ...PAKISTAN_PROVINCES];
  }
  return [...PAKISTAN_PROVINCES];
}

export function resolveProvince(value?: string | null): string {
  const trimmed = value?.trim() ?? "";
  return trimmed || DEFAULT_PROVINCE;
}
