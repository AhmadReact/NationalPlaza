import { sanitizeErrorMessage } from './sanitize';

describe('email sanitizeErrorMessage', () => {
  it('redacts Resend API keys and bearer tokens', () => {
    const key = 're_secret_test_key_value';
    const sanitized = sanitizeErrorMessage(
      `Unauthorized Bearer ${key} using ${key}`,
      key,
    );
    expect(sanitized).not.toContain(key);
    expect(sanitized).toContain('[REDACTED]');
  });
});
