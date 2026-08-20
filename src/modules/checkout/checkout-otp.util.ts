import { createHmac, randomInt, timingSafeEqual } from 'crypto';

export const CHECKOUT_OTP_LENGTH = 6;

export function generateCheckoutOtp(): string {
  return randomInt(0, 1_000_000).toString().padStart(CHECKOUT_OTP_LENGTH, '0');
}

export function hashCheckoutOtp(
  otp: string,
  pepper: string,
  binding: string,
): string {
  return createHmac('sha256', pepper)
    .update(`${binding}:${otp}`)
    .digest('hex');
}

export function verifyCheckoutOtpHash(
  otp: string,
  storedHash: string,
  pepper: string,
  binding: string,
): boolean {
  const computed = hashCheckoutOtp(otp, pepper, binding);
  const actual = Buffer.from(computed, 'hex');
  const expected = Buffer.from(storedHash, 'hex');
  if (actual.length === 0 || actual.length !== expected.length) {
    return false;
  }
  return timingSafeEqual(actual, expected);
}

export function checkoutOtpBinding(params: {
  userId?: string | null;
  guestToken?: string | null;
  phone: string;
}): string {
  const subject = params.userId
    ? `user:${params.userId}`
    : `guest:${params.guestToken ?? ''}`;
  return `${subject}:${params.phone}`;
}
