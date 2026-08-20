import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { WhatsAppService } from '../whatsapp/whatsapp.service';
import { formatMaskedWhatsAppPhone } from '../whatsapp/utils/phone.util';
import {
  checkoutOtpBinding,
  generateCheckoutOtp,
  hashCheckoutOtp,
  verifyCheckoutOtpHash,
} from './checkout-otp.util';
import { CheckoutOtpResponseDto } from './dto/checkout.dto';
import {
  CheckoutOtpIdentity,
  CheckoutOtpRepository,
} from './repositories/checkout-otp.repository';

const DEFAULT_TTL_MINUTES = 5;
const DEFAULT_COOLDOWN_SECONDS = 60;
const DEFAULT_MAX_ATTEMPTS = 5;
const DEFAULT_MAX_PER_HOUR = 8;

@Injectable()
export class CheckoutOtpService {
  private readonly logger = new Logger(CheckoutOtpService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly repository: CheckoutOtpRepository,
    private readonly whatsAppService: WhatsAppService,
  ) {}

  async request(
    identity: CheckoutOtpIdentity,
    phone: string,
  ): Promise<CheckoutOtpResponseDto> {
    this.assertIdentity(identity);

    const ttlMinutes = this.getPositiveInt(
      'checkout.otpTtlMinutes',
      DEFAULT_TTL_MINUTES,
    );
    const cooldownSeconds = this.getPositiveInt(
      'checkout.otpResendCooldownSeconds',
      DEFAULT_COOLDOWN_SECONDS,
    );
    const maxPerHour = this.getPositiveInt(
      'checkout.otpMaxPerHour',
      DEFAULT_MAX_PER_HOUR,
    );

    const latest = await this.repository.findLatest(identity);
    if (latest) {
      const elapsedMs = Date.now() - latest.createdAt.getTime();
      const remainingMs = cooldownSeconds * 1000 - elapsedMs;
      if (remainingMs > 0) {
        throw new HttpException(
          `Please wait ${Math.ceil(remainingMs / 1000)} second(s) before requesting another OTP`,
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }

    const sentLastHour = await this.repository.countCreatedSince({
      identity,
      phone,
      since: new Date(Date.now() - 60 * 60 * 1000),
    });
    if (sentLastHour >= maxPerHour) {
      throw new HttpException(
        'Too many OTP requests. Please try again later',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const otp = generateCheckoutOtp();
    const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000);
    const binding = checkoutOtpBinding({
      userId: identity.userId,
      guestToken: identity.guestToken,
      phone,
    });
    const record = await this.repository.create({
      phone,
      codeHash: hashCheckoutOtp(otp, this.getPepper(), binding),
      expiresAt,
      ...(identity.userId
        ? { user: { connect: { id: identity.userId } } }
        : { guestToken: identity.guestToken }),
    });

    try {
      await this.whatsAppService.sendAuthenticationOtp(phone, otp);
    } catch (error) {
      await this.repository.deleteById(record.id);
      throw error;
    }

    await this.repository.invalidateOthers(identity, record.id);

    const phoneMasked = formatMaskedWhatsAppPhone(phone);
    this.logger.log(`Checkout OTP issued for ${phoneMasked}`);

    return {
      phoneMasked,
      expiresInSeconds: ttlMinutes * 60,
      resendAvailableInSeconds: cooldownSeconds,
    };
  }

  async consume(
    identity: CheckoutOtpIdentity,
    otp: string,
    phone: string,
  ): Promise<void> {
    this.assertIdentity(identity);

    const record = await this.repository.findLatestUnconsumed(identity);
    if (!record) {
      throw new BadRequestException(
        'Please request a WhatsApp OTP before placing your order',
      );
    }

    const maxAttempts = this.getPositiveInt(
      'checkout.otpMaxAttempts',
      DEFAULT_MAX_ATTEMPTS,
    );

    if (record.phone !== phone) {
      throw new BadRequestException(
        'Phone number changed. Please request a new OTP',
      );
    }

    if (record.attempts >= maxAttempts) {
      throw new BadRequestException(
        'Too many invalid attempts. Please request a new OTP',
      );
    }

    if (record.expiresAt.getTime() <= Date.now()) {
      throw new BadRequestException('OTP expired. Please request a new code');
    }

    const matches = verifyCheckoutOtpHash(
      otp,
      record.codeHash,
      this.getPepper(),
      checkoutOtpBinding({
        userId: identity.userId,
        guestToken: identity.guestToken,
        phone: record.phone,
      }),
    );

    if (!matches) {
      await this.repository.incrementAttempts(record.id);
      throw new BadRequestException('Invalid OTP');
    }

    const consumed = await this.repository.consumeIfUnused(record.id);
    if (!consumed) {
      throw new BadRequestException('Invalid OTP');
    }
  }

  async findUserPhone(userId: string): Promise<string | null> {
    const user = await this.repository.findUserPhone(userId);
    return user?.phone ?? null;
  }

  private assertIdentity(identity: CheckoutOtpIdentity): void {
    if (!identity.userId && !identity.guestToken) {
      throw new BadRequestException('Checkout identity is required');
    }
  }

  private getPepper(): string {
    const pepper =
      this.configService.get<string>('checkout.otpPepper')?.trim() ||
      this.configService.get<string>('jwt.accessSecret')?.trim();
    if (!pepper) {
      throw new BadRequestException('Checkout OTP is not configured');
    }
    return pepper;
  }

  private getPositiveInt(key: string, fallback: number): number {
    const value = this.configService.get<number>(key);
    if (!Number.isFinite(value) || (value as number) < 1) {
      return fallback;
    }
    return value as number;
  }
}
