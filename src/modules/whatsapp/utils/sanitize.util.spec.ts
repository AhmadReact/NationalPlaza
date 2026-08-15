import {
  formatOrderDate,
  formatOrderTotal,
  sanitizeErrorMessage,
  sanitizeTemplateParam,
} from './sanitize.util';

describe('sanitizeTemplateParam', () => {
  it('strips newlines and collapses whitespace', () => {
    expect(sanitizeTemplateParam('Ali\nKhan\t  test')).toBe('Ali Khan test');
  });

  it('never returns an empty string', () => {
    expect(sanitizeTemplateParam('   ')).toBe('-');
  });
});

describe('sanitizeErrorMessage', () => {
  const token = 'EAAG-super-secret-access-token';

  it('redacts the access token and bearer header', () => {
    const raw = `Bearer ${token} failed; token=${token}`;
    const sanitized = sanitizeErrorMessage(raw, token);

    expect(sanitized).not.toContain(token);
    expect(sanitized).toContain('[REDACTED]');
    expect(sanitized).toContain('Bearer [REDACTED]');
  });

  it('redacts access_token query parameters', () => {
    const sanitized = sanitizeErrorMessage(
      'https://graph.facebook.com/v21.0/x?access_token=EAAGSECRET',
    );
    expect(sanitized).toContain('access_token=[REDACTED]');
    expect(sanitized).not.toContain('EAAGSECRET');
  });
});

describe('format helpers', () => {
  it('formats order totals', () => {
    expect(formatOrderTotal(15000)).toBe('15,000');
    expect(formatOrderTotal('1500.5')).toBe('1,500.5');
  });

  it('formats order dates as ISO dates', () => {
    expect(formatOrderDate(new Date('2026-08-14T10:00:00.000Z'))).toBe(
      '2026-08-14',
    );
  });
});
