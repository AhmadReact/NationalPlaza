import { Injectable } from '@nestjs/common';
import { CheckoutOtp, Prisma } from '../../../generated/prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';

export type CheckoutOtpIdentity = {
  userId?: string;
  guestToken?: string;
};

@Injectable()
export class CheckoutOtpRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(data: Prisma.CheckoutOtpCreateInput): Promise<CheckoutOtp> {
    return this.prisma.checkoutOtp.create({ data });
  }

  findLatest(identity: CheckoutOtpIdentity): Promise<CheckoutOtp | null> {
    return this.prisma.checkoutOtp.findFirst({
      where: this.identityWhere(identity),
      orderBy: { createdAt: 'desc' },
    });
  }

  findLatestUnconsumed(
    identity: CheckoutOtpIdentity,
  ): Promise<CheckoutOtp | null> {
    return this.prisma.checkoutOtp.findFirst({
      where: {
        ...this.identityWhere(identity),
        consumedAt: null,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  countCreatedSince(params: {
    identity: CheckoutOtpIdentity;
    phone: string;
    since: Date;
  }): Promise<number> {
    const identityWhere = this.identityWhere(params.identity);
    return this.prisma.checkoutOtp.count({
      where: {
        createdAt: { gte: params.since },
        OR: [identityWhere, { phone: params.phone }],
      },
    });
  }

  incrementAttempts(id: string): Promise<CheckoutOtp> {
    return this.prisma.checkoutOtp.update({
      where: { id },
      data: { attempts: { increment: 1 } },
    });
  }

  async consumeIfUnused(id: string): Promise<boolean> {
    const result = await this.prisma.checkoutOtp.updateMany({
      where: { id, consumedAt: null },
      data: { consumedAt: new Date(), verifiedAt: new Date() },
    });
    return result.count === 1;
  }

  invalidateOthers(
    identity: CheckoutOtpIdentity,
    exceptId: string,
  ): Promise<Prisma.BatchPayload> {
    return this.prisma.checkoutOtp.updateMany({
      where: {
        ...this.identityWhere(identity),
        id: { not: exceptId },
        consumedAt: null,
      },
      data: { consumedAt: new Date() },
    });
  }

  deleteById(id: string): Promise<CheckoutOtp> {
    return this.prisma.checkoutOtp.delete({ where: { id } });
  }

  findUserPhone(userId: string): Promise<{ phone: string | null } | null> {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: { phone: true },
    });
  }

  private identityWhere(
    identity: CheckoutOtpIdentity,
  ): Prisma.CheckoutOtpWhereInput {
    if (identity.userId) {
      return { userId: identity.userId };
    }
    return { guestToken: identity.guestToken };
  }
}
