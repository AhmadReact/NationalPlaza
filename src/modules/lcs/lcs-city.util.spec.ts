import {
  canonicalCityName,
  isLcsSuccessStatus,
  parseLcsAmount,
} from './lcs-city.util';

describe('lcs-city.util', () => {
  it('canonicalizes city names and aliases', () => {
    expect(canonicalCityName('Lahore')).toBe('lahore');
    expect(canonicalCityName('LHR')).toBe('lahore');
    expect(canonicalCityName('  Karachi  City ')).toBe('karachi city');
  });

  it('parses LCS amount strings', () => {
    expect(parseLcsAmount('533.60')).toBe(533.6);
    expect(parseLcsAmount('')).toBe(0);
    expect(parseLcsAmount(undefined)).toBe(0);
  });

  it('treats 1 as a success status', () => {
    expect(isLcsSuccessStatus(1)).toBe(true);
    expect(isLcsSuccessStatus('1')).toBe(true);
    expect(isLcsSuccessStatus(0)).toBe(false);
  });
});
