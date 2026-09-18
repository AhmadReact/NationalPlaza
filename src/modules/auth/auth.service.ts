import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { createHash, randomBytes } from 'crypto';
import { ApiResponse } from '../../common/response/api-response.helper';
import { User, UserStatus } from '../../generated/prisma/client';
import { MailService } from '../mail/mail.service';
import { CartService } from '../cart/cart.service';
import { ReviewsService } from '../reviews/reviews.service';
import { RoleRepository } from '../roles/repositories/role.repository';
import {
  UserRepository,
  UserWithRbac,
} from '../users/repositories/user.repository';
import { UsersService } from '../users/users.service';
import { AuthResponseDto, AuthTokensDto } from './dto/auth-response.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { JwtPayload } from './interfaces/jwt-payload.interface';
import { RefreshTokenRepository } from './repositories/refresh-token.repository';

@Injectable()
export class AuthService {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly roleRepository: RoleRepository,
    private readonly usersService: UsersService,
    private readonly refreshTokenRepository: RefreshTokenRepository,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly mailService: MailService,
    private readonly cartService: CartService,
    private readonly reviewsService: ReviewsService,
  ) {}

  async register(dto: RegisterDto) {
    const email = dto.email.toLowerCase().trim();
    const existing = await this.userRepository.findByEmail(email);

    if (existing) {
      throw new ConflictException('Email is already registered');
    }

    const passwordHash = await this.hashPassword(dto.password);
    const emailVerificationToken = this.generateRawToken();
    const emailVerificationExpires = this.addHours(
      this.configService.getOrThrow<number>(
        'auth.emailVerificationExpiresHours',
      ),
    );

    const defaultRole = await this.roleRepository.findDefault();
    if (!defaultRole) {
      throw new BadRequestException('Default role is not configured');
    }

    const user = await this.userRepository.create({
      email,
      passwordHash,
      firstName: dto.firstName.trim(),
      lastName: dto.lastName.trim(),
      phone: dto.phone?.trim() || null,
      role: { connect: { id: defaultRole.id } },
      status: UserStatus.ACTIVE,
      emailVerificationToken: this.hashToken(emailVerificationToken),
      emailVerificationExpires,
    });

    await this.mailService.sendEmailVerification(
      user.email,
      emailVerificationToken,
    );

    const tokens = await this.issueTokens(user);
    await this.cartService.mergeGuestCartQuietly(user.id, dto.guestToken);
    await this.reviewsService.claimGuestReviewsQuietly(user.id, user.email);

    return ApiResponse.created(
      this.toAuthResponse(user, tokens),
      'Registration successful. Please verify your email.',
    );
  }

  async login(dto: LoginDto) {
    const email = dto.email.toLowerCase().trim();
    const user = await this.userRepository.findByEmail(email);

    if (!user || !this.isAccountActive(user)) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const passwordValid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordValid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const tokens = await this.issueTokens(user);
    await this.cartService.mergeGuestCartQuietly(user.id, dto.guestToken);
    await this.reviewsService.claimGuestReviewsQuietly(user.id, user.email);

    return ApiResponse.success(
      this.toAuthResponse(user, tokens),
      'Login successful',
    );
  }

  async refresh(refreshToken: string) {
    const payload = await this.verifyRefreshToken(refreshToken);
    const tokenHash = this.hashToken(refreshToken);
    const stored =
      await this.refreshTokenRepository.findValidByTokenHash(tokenHash);

    if (!stored || stored.userId !== payload.sub) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const user = await this.userRepository.findById(payload.sub);
    if (!user || !this.isAccountActive(user)) {
      throw new UnauthorizedException('User not found or inactive');
    }

    await this.refreshTokenRepository.revoke(stored.id);
    const tokens = await this.issueTokens(user);

    return ApiResponse.success(
      this.toAuthResponse(user, tokens),
      'Token refreshed',
    );
  }

  async logout(userId: string, refreshToken?: string) {
    if (refreshToken) {
      const stored = await this.refreshTokenRepository.findValidByTokenHash(
        this.hashToken(refreshToken),
      );
      if (stored && stored.userId === userId) {
        await this.refreshTokenRepository.revoke(stored.id);
      }
    } else {
      await this.refreshTokenRepository.revokeAllForUser(userId);
    }

    return ApiResponse.message('Logged out successfully');
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    const email = dto.email.toLowerCase().trim();
    const user = await this.userRepository.findByEmail(email);

    // Always succeed to avoid email enumeration
    if (user && this.isAccountActive(user)) {
      const rawToken = this.generateRawToken();
      await this.userRepository.update(user.id, {
        passwordResetToken: this.hashToken(rawToken),
        passwordResetExpires: this.addHours(
          this.configService.getOrThrow<number>(
            'auth.passwordResetExpiresHours',
          ),
        ),
      });
      await this.mailService.sendPasswordReset(user.email, rawToken);
    }

    return ApiResponse.message(
      'If an account exists for that email, a reset link has been sent.',
    );
  }

  async resetPassword(dto: ResetPasswordDto) {
    const tokenHash = this.hashToken(dto.token);
    const user = await this.userRepository.findByPasswordResetToken(tokenHash);

    if (
      !user ||
      !user.passwordResetExpires ||
      user.passwordResetExpires < new Date()
    ) {
      throw new BadRequestException('Invalid or expired reset token');
    }

    const passwordHash = await this.hashPassword(dto.password);

    await this.userRepository.update(user.id, {
      passwordHash,
      passwordResetToken: null,
      passwordResetExpires: null,
    });
    await this.refreshTokenRepository.revokeAllForUser(user.id);

    return ApiResponse.message('Password reset successful');
  }

  async verifyEmail(token: string) {
    const tokenHash = this.hashToken(token);
    const user =
      await this.userRepository.findByEmailVerificationToken(tokenHash);

    if (
      !user ||
      !user.emailVerificationExpires ||
      user.emailVerificationExpires < new Date()
    ) {
      throw new BadRequestException('Invalid or expired verification token');
    }

    await this.userRepository.update(user.id, {
      isEmailVerified: true,
      emailVerificationToken: null,
      emailVerificationExpires: null,
    });

    return ApiResponse.message('Email verified successfully');
  }

  async resendVerification(email: string) {
    const user = await this.userRepository.findByEmail(
      email.toLowerCase().trim(),
    );

    if (!user || user.isEmailVerified) {
      return ApiResponse.message(
        'If an unverified account exists, a verification email has been sent.',
      );
    }

    const rawToken = this.generateRawToken();
    await this.userRepository.update(user.id, {
      emailVerificationToken: this.hashToken(rawToken),
      emailVerificationExpires: this.addHours(
        this.configService.getOrThrow<number>(
          'auth.emailVerificationExpiresHours',
        ),
      ),
    });
    await this.mailService.sendEmailVerification(user.email, rawToken);

    return ApiResponse.message(
      'If an unverified account exists, a verification email has been sent.',
    );
  }

  async getProfile(userId: string) {
    const user = await this.userRepository.findById(userId);
    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    return ApiResponse.success(this.toUserResponse(user), 'Profile fetched');
  }

  private async issueTokens(user: UserWithRbac): Promise<AuthTokensDto> {
    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      role: user.role.slug,
    };

    const accessExpiresIn = this.configService.getOrThrow<string>(
      'jwt.accessExpiresIn',
    );
    const refreshExpiresIn = this.configService.getOrThrow<string>(
      'jwt.refreshExpiresIn',
    );

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(payload, {
        secret: this.configService.getOrThrow<string>('jwt.accessSecret'),
        expiresIn: accessExpiresIn as
          `${number}s` | `${number}m` | `${number}h` | `${number}d`,
      }),
      this.jwtService.signAsync(payload, {
        secret: this.configService.getOrThrow<string>('jwt.refreshSecret'),
        expiresIn: refreshExpiresIn as
          `${number}s` | `${number}m` | `${number}h` | `${number}d`,
      }),
    ]);

    await this.refreshTokenRepository.create({
      tokenHash: this.hashToken(refreshToken),
      expiresAt: this.parseDurationToDate(refreshExpiresIn),
      user: { connect: { id: user.id } },
    });

    return {
      accessToken,
      refreshToken,
      tokenType: 'Bearer',
      expiresIn: this.parseDurationToSeconds(accessExpiresIn),
    };
  }

  private async verifyRefreshToken(token: string): Promise<JwtPayload> {
    try {
      return await this.jwtService.verifyAsync<JwtPayload>(token, {
        secret: this.configService.getOrThrow<string>('jwt.refreshSecret'),
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }
  }

  private async hashPassword(password: string): Promise<string> {
    const rounds = this.configService.getOrThrow<number>(
      'auth.bcryptSaltRounds',
    );
    return bcrypt.hash(password, rounds);
  }

  private generateRawToken(): string {
    return randomBytes(32).toString('hex');
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private addHours(hours: number): Date {
    return new Date(Date.now() + hours * 60 * 60 * 1000);
  }

  private parseDurationToDate(duration: string): Date {
    return new Date(Date.now() + this.parseDurationToSeconds(duration) * 1000);
  }

  private parseDurationToSeconds(duration: string): number {
    const match = /^(\d+)([smhd])$/.exec(duration);
    if (!match) {
      return 900;
    }

    const value = Number(match[1]);
    const unit = match[2];

    switch (unit) {
      case 's':
        return value;
      case 'm':
        return value * 60;
      case 'h':
        return value * 60 * 60;
      case 'd':
        return value * 60 * 60 * 24;
      default:
        return 900;
    }
  }

  private isAccountActive(user: User): boolean {
    return user.status === UserStatus.ACTIVE && user.deletedAt === null;
  }

  private toUserResponse(user: UserWithRbac) {
    return this.usersService.toUserResponse(user);
  }

  private toAuthResponse(
    user: UserWithRbac,
    tokens: AuthTokensDto,
  ): AuthResponseDto {
    return {
      user: this.toUserResponse(user),
      tokens,
    };
  }
}
