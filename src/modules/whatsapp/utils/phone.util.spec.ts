import {
  formatMaskedWhatsAppPhone,
  isValidWhatsAppRecipient,
  maskPhoneNumber,
  normalizePhoneNumber,
  phoneLookupVariants,
} from './phone.util';

describe('normalizePhoneNumber', () => {
  it('normalizes Pakistani local numbers with leading zero', () => {
    expect(normalizePhoneNumber('03001234567')).toBe('923001234567');
  });

  it('normalizes Pakistani numbers with plus and country code', () => {
    expect(normalizePhoneNumber('+923001234567')).toBe('923001234567');
  });

  it('normalizes Pakistani numbers that already include 92', () => {
    expect(normalizePhoneNumber('923001234567')).toBe('923001234567');
  });

  it('normalizes formatted Pakistani numbers', () => {
    expect(normalizePhoneNumber('+92 300 1234567')).toBe('923001234567');
    expect(normalizePhoneNumber('0300-1234567')).toBe('923001234567');
  });

  it('normalizes Pakistani mobiles without the leading zero', () => {
    expect(normalizePhoneNumber('3001234567')).toBe('923001234567');
  });

  it('does not rewrite other-country E.164 numbers to 92', () => {
    expect(normalizePhoneNumber('+14155552671')).toBe('14155552671');
    expect(normalizePhoneNumber('447911123456')).toBe('447911123456');
  });

  it('does not guess country for other national numbers starting with 0', () => {
    expect(normalizePhoneNumber('02079460123')).toBeNull();
  });

  it('returns null for empty or invalid input', () => {
    expect(normalizePhoneNumber(null)).toBeNull();
    expect(normalizePhoneNumber('')).toBeNull();
    expect(normalizePhoneNumber('abc')).toBeNull();
    expect(normalizePhoneNumber('123')).toBeNull();
  });
});

describe('phoneLookupVariants', () => {
  it('includes common Pakistani stored forms', () => {
    expect(phoneLookupVariants('923001234567')).toEqual(
      expect.arrayContaining([
        '923001234567',
        '+923001234567',
        '3001234567',
        '03001234567',
      ]),
    );
  });
});

describe('isValidWhatsAppRecipient', () => {
  it('accepts E.164 digits without plus', () => {
    expect(isValidWhatsAppRecipient('923001234567')).toBe(true);
  });

  it('rejects local 0-prefixed numbers', () => {
    expect(isValidWhatsAppRecipient('03001234567')).toBe(false);
  });
});

describe('maskPhoneNumber', () => {
  it('masks the middle digits', () => {
    expect(maskPhoneNumber('923001234567')).toBe('923***4567');
  });
});

describe('formatMaskedWhatsAppPhone', () => {
  it('prefixes the masked number with plus', () => {
    expect(formatMaskedWhatsAppPhone('923001234567')).toBe('+923***4567');
  });
});
