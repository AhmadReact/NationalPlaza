import {
  checkoutOtpBinding,
  generateCheckoutOtp,
  hashCheckoutOtp,
  verifyCheckoutOtpHash,
} from './checkout-otp.util';

describe('checkout-otp.util', () => {
  it('generates a 6-digit numeric code', () => {
    const otp = generateCheckoutOtp();
    expect(otp).toMatch(/^\d{6}$/);
  });

  it('hashes and verifies an OTP with a binding', () => {
    const pepper = 'test-pepper';
    const binding = checkoutOtpBinding({
      userId: 'user-1',
      phone: '923001234567',
    });
    const hash = hashCheckoutOtp('123456', pepper, binding);

    expect(hash).not.toBe('123456');
    expect(hash).toHaveLength(64);
    expect(verifyCheckoutOtpHash('123456', hash, pepper, binding)).toBe(true);
    expect(verifyCheckoutOtpHash('000000', hash, pepper, binding)).toBe(false);
    expect(
      verifyCheckoutOtpHash(
        '123456',
        hash,
        pepper,
        checkoutOtpBinding({ userId: 'user-2', phone: '923001234567' }),
      ),
    ).toBe(false);
  });
});
