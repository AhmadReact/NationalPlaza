const CITY_ALIASES: Record<string, string> = {
  lhr: 'lahore',
  khi: 'karachi',
  isb: 'islamabad',
  rwp: 'rawalpindi',
  fsd: 'faisalabad',
  pew: 'peshawar',
  hyd: 'hyderabad',
  mux: 'multan',
  qta: 'quetta',
};

export function normalizeCityName(value: string): string {
  return value
    .replace(/[\r\n]+/g, ' ')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export function canonicalCityName(value: string): string {
  const normalized = normalizeCityName(value);
  return CITY_ALIASES[normalized] ?? normalized;
}

export function parseLcsAmount(value: string | number | undefined): number {
  if (value === undefined || value === null || value === '') {
    return 0;
  }
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed)) {
    return 0;
  }
  return Number(parsed.toFixed(2));
}

export function isLcsSuccessStatus(status: number | string | undefined): boolean {
  return status === 1 || status === '1';
}
