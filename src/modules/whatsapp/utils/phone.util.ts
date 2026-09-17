const PK_LOCAL_WITH_ZERO = /^03\d{9}$/;
const PK_LOCAL_WITHOUT_ZERO = /^3\d{9}$/;
const PK_E164 = /^923\d{9}$/;
const E164_DIGITS = /^[1-9]\d{7,14}$/;

/**
 * Normalizes a phone number to WhatsApp Cloud API format (digits only, no +).
 *
 * Pakistani mobiles are converted:
 * - 03001234567 → 923001234567
 * - +923001234567 → 923001234567
 * - 923001234567 → 923001234567
 *
 * Other-country numbers are not rewritten to 92. National numbers that still
 * start with 0 after stripping formatting cannot be converted without a
 * country context and return null.
 */
export function normalizePhoneNumber(
  input: string | null | undefined,
): string | null {
  if (!input) {
    return null;
  }

  const digits = input.replace(/[^\d]/g, '');
  if (!digits) {
    return null;
  }

  if (PK_LOCAL_WITH_ZERO.test(digits)) {
    return `92${digits.slice(1)}`;
  }

  if (PK_LOCAL_WITHOUT_ZERO.test(digits)) {
    return `92${digits}`;
  }

  if (PK_E164.test(digits)) {
    return digits;
  }

  if (digits.startsWith('0')) {
    return null;
  }

  if (E164_DIGITS.test(digits)) {
    return digits;
  }

  return null;
}

export function isValidWhatsAppRecipient(phone: string): boolean {
  return E164_DIGITS.test(phone);
}

export function maskPhoneNumber(phone: string): string {
  if (phone.length <= 6) {
    return '***';
  }
  return `${phone.slice(0, 3)}***${phone.slice(-4)}`;
}

/** Display form for checkout UI, e.g. +923***4567 */
export function formatMaskedWhatsAppPhone(phone: string): string {
  return `+${maskPhoneNumber(phone)}`;
}

/**
 * Common stored forms for a normalized WhatsApp recipient (digits, no +).
 * Used to match existing User.phone values without creating duplicates.
 */
export function phoneLookupVariants(normalized: string): string[] {
  const variants = new Set<string>([normalized, `+${normalized}`]);

  if (normalized.startsWith('92') && normalized.length === 12) {
    const national = normalized.slice(2);
    variants.add(national);
    variants.add(`0${national}`);
  }

  return [...variants];
}

/**
 * Parses a comma/semicolon/newline-separated list of admin WhatsApp numbers.
 * Invalid entries are skipped. Duplicates are removed after normalization.
 */
export function parseAdminPhoneList(
  input: string | null | undefined,
): string[] {
  if (!input?.trim()) {
    return [];
  }

  const seen = new Set<string>();
  const phones: string[] = [];

  for (const part of input.split(/[,;\n]+/)) {
    const normalized = normalizePhoneNumber(part.trim());
    if (!normalized || seen.has(normalized)) {
      continue;
    }
    seen.add(normalized);
    phones.push(normalized);
  }

  return phones;
}
