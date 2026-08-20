import {
  BadRequestException,
  HttpStatus,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CheckoutOtp } from '../../generated/prisma/client';
import { WhatsAppService } from '../whatsapp/whatsapp.service';
import { CheckoutOtpService } from './checkout-otp.service';
import * as otpUtil from './checkout-otp.util';
import { CheckoutOtpRepository } from './repositories/checkout-otp.repository';

const USER_ID = '11111111-1111-1111-1111-111111111111';
const PHONE = '923001234567';
const OTP = '123456';
const PEPPER = 'test-pepper';

function makeRecord(
  overrides: Partial<CheckoutOtp> = {},
): CheckoutOtp {
  const now = new Date();
  return {
    id: 'otp-1',
    userId: USER_ID,
    guestToken: null,
    phone: PHONE,
    codeHash: otpUtil.hashCheckoutOtp(
      OTP,
      PEPPER,
      otpUtil.checkoutOtpBinding({ userId: USER_ID, phone: PHONE }),
    ),
    expiresAt: new Date(now.getTime() + 5 * 60 * 1000),
    attempts: 0,
    verifiedAt: null,
    consumedAt: null,
    createdAt: new Date(now.getTime() - 70_000),
    updatedAt: now,
    ...overrides,
  };
}

describe('CheckoutOtpService', () => {
  let service: CheckoutOtpService;
  let repository: jest.Mocked<CheckoutOtpRepository>;
  let whatsAppService: jest.Mocked<Pick<WhatsAppService, 'sendAuthenticationOtp'>>;
  const config: Record<string, string | number | undefined> = {
    'checkout.otpTtlMinutes': 5,
    'checkout.otpResendCooldownSeconds': 60,
    'checkout.otpMaxAttempts': 5,
    'checkout.otpMaxPerHour': 8,
    'checkout.otpPepper': PEPPER,
  };

  beforeEach(() => {
    repository = {
      create: jest.fn(),
      findLatest: jest.fn().mockResolvedValue(null),
      findLatestUnconsumed: jest.fn(),
      countCreatedSince: jest.fn().mockResolvedValue(0),
      incrementAttempts: jest.fn(),
      consumeIfUnused: jest.fn().mockResolvedValue(true),
      invalidateOthers: jest.fn(),
      deleteById: jest.fn(),
      findUserPhone: jest.fn(),
    } as unknown as jest.Mocked<CheckoutOtpRepository>;

    whatsAppService = {
      sendAuthenticationOtp: jest.fn().mockResolvedValue(undefined),
    };

    service = new CheckoutOtpService(
      { get: (key: string) => config[key] } as unknown as ConfigService,
      repository,
      whatsAppService as unknown as WhatsAppService,
    );

    jest.spyOn(otpUtil, 'generateCheckoutOtp').mockReturnValue(OTP);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('request', () => {
    it('stores a hash, sends WhatsApp OTP, and returns a masked number', async () => {
      repository.create.mockResolvedValue(makeRecord());

      const result = await service.request({ userId: USER_ID }, PHONE);

      expect(result).toEqual({
        phoneMasked: '+923***4567',
        expiresInSeconds: 300,
        resendAvailableInSeconds: 60,
      });
      expect(whatsAppService.sendAuthenticationOtp).toHaveBeenCalledWith(
        PHONE,
        OTP,
      );

      const created = repository.create.mock.calls[0][0];
      expect(created.phone).toBe(PHONE);
      expect(created.codeHash).not.toBe(OTP);
      expect(created.codeHash).toBe(
        otpUtil.hashCheckoutOtp(
          OTP,
          PEPPER,
          otpUtil.checkoutOtpBinding({ userId: USER_ID, phone: PHONE }),
        ),
      );
      expect(repository.invalidateOthers).toHaveBeenCalledWith(
        { userId: USER_ID },
        'otp-1',
      );
    });

    it('deletes the OTP row when WhatsApp send fails', async () => {
      repository.create.mockResolvedValue(makeRecord());
      whatsAppService.sendAuthenticationOtp.mockRejectedValue(
        new BadRequestException('WhatsApp OTP could not be sent'),
      );

      await expect(
        service.request({ userId: USER_ID }, PHONE),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(repository.deleteById).toHaveBeenCalledWith('otp-1');
      expect(repository.invalidateOthers).not.toHaveBeenCalled();
    });

    it('enforces resend cooldown', async () => {
      repository.findLatest.mockResolvedValue(
        makeRecord({ createdAt: new Date() }),
      );

      await expect(
        service.request({ userId: USER_ID }, PHONE),
      ).rejects.toMatchObject({
        status: HttpStatus.TOO_MANY_REQUESTS,
      });
      expect(whatsAppService.sendAuthenticationOtp).not.toHaveBeenCalled();
    });
  });

  describe('consume', () => {
    it('accepts a valid OTP and consumes it', async () => {
      repository.findLatestUnconsumed.mockResolvedValue(makeRecord());

      await expect(
        service.consume({ userId: USER_ID }, OTP, PHONE),
      ).resolves.toBeUndefined();
      expect(repository.consumeIfUnused).toHaveBeenCalledWith('otp-1');
    });

    it('rejects an invalid OTP', async () => {
      repository.findLatestUnconsumed.mockResolvedValue(makeRecord());

      await expect(
        service.consume({ userId: USER_ID }, '000000', PHONE),
      ).rejects.toThrow(new BadRequestException('Invalid OTP'));
      expect(repository.incrementAttempts).toHaveBeenCalledWith('otp-1');
      expect(repository.consumeIfUnused).not.toHaveBeenCalled();
    });

    it('rejects an expired OTP', async () => {
      repository.findLatestUnconsumed.mockResolvedValue(
        makeRecord({ expiresAt: new Date(Date.now() - 1000) }),
      );

      await expect(
        service.consume({ userId: USER_ID }, OTP, PHONE),
      ).rejects.toThrow(
        new BadRequestException('OTP expired. Please request a new code'),
      );
    });
  });
});
