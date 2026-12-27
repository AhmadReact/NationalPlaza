export type ParcelSize = {
  weightGrams?: number | null;
  lengthCm?: number | null;
  widthCm?: number | null;
  heightCm?: number | null;
};

const DEFAULT_WEIGHT_GRAMS = 500;
const VOLUMETRIC_DIVISOR = 5000;

export function hasCartonSize(parcel: ParcelSize): boolean {
  return (
    parcel.lengthCm != null &&
    parcel.widthCm != null &&
    parcel.heightCm != null &&
    parcel.lengthCm > 0 &&
    parcel.widthCm > 0 &&
    parcel.heightCm > 0
  );
}

export function volumetricWeightKg(parcel: ParcelSize): number | null {
  if (!hasCartonSize(parcel)) return null;
  return Number(
    (
      (parcel.lengthCm! * parcel.widthCm! * parcel.heightCm!) /
      VOLUMETRIC_DIVISOR
    ).toFixed(3),
  );
}

export function chargeableWeightKg(parcel: ParcelSize): number {
  const actualKg =
    (parcel.weightGrams && parcel.weightGrams > 0
      ? parcel.weightGrams
      : DEFAULT_WEIGHT_GRAMS) / 1000;
  const volumetricKg = volumetricWeightKg(parcel) ?? 0;
  return Number(Math.max(actualKg, volumetricKg).toFixed(3));
}

export function formatCartonSize(parcel: ParcelSize): string | null {
  if (!hasCartonSize(parcel)) return null;
  return `${parcel.lengthCm} × ${parcel.widthCm} × ${parcel.heightCm} cm`;
}

export function parcelShippingSummary(parcel: ParcelSize): string {
  const parts: string[] = [];
  if (parcel.weightGrams && parcel.weightGrams > 0) {
    parts.push(`${parcel.weightGrams} g packed`);
  }
  const carton = formatCartonSize(parcel);
  if (carton) parts.push(`carton ${carton}`);
  parts.push(`chargeable ${chargeableWeightKg(parcel)} kg`);
  return parts.join(" · ");
}

export function productShippingCopy(parcel: ParcelSize): string {
  return `${parcelShippingSummary(parcel)}. Shipping is quoted at checkout from packed weight and carton size.`;
}
