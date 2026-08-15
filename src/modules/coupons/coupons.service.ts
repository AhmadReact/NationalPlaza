import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Coupon, CouponType, Prisma } from '../../generated/prisma/client';
import { ApiResponse } from '../../common/response/api-response.helper';
import {
  CouponResponseDto,
  CreateCouponDto,
  UpdateCouponDto,
  ValidateCouponDto,
} from './dto/coupon.dto';
import { CouponRepository } from './repositories/coupon.repository';

export type AppliedCoupon = {
  coupon: Coupon;
  discountAmount: number;
};

@Injectable()
export class CouponsService {
  constructor(private readonly couponRepository: CouponRepository) {}

  async list() {
    const coupons = await this.couponRepository.findAll();
    return ApiResponse.success(
      coupons.map((coupon) => this.toResponse(coupon)),
      'Coupons fetched successfully',
    );
  }

  async create(dto: CreateCouponDto) {
    if (dto.type === CouponType.PERCENT && dto.value > 100) {
      throw new BadRequestException('Percent coupon value cannot exceed 100');
    }

    const code = dto.code.trim().toUpperCase();
    const existing = await this.couponRepository.findByCode(code);
    if (existing) {
      throw new ConflictException('Coupon code already exists');
    }

    const coupon = await this.couponRepository.create({
      code,
      type: dto.type,
      value: new Prisma.Decimal(dto.value),
      minSubtotal:
        dto.minSubtotal !== undefined
          ? new Prisma.Decimal(dto.minSubtotal)
          : null,
      maxDiscount:
        dto.maxDiscount !== undefined
          ? new Prisma.Decimal(dto.maxDiscount)
          : null,
      startsAt: dto.startsAt ? new Date(dto.startsAt) : null,
      endsAt: dto.endsAt ? new Date(dto.endsAt) : null,
      usageLimit: dto.usageLimit ?? null,
      isActive: dto.isActive ?? true,
    });

    return ApiResponse.created(
      this.toResponse(coupon),
      'Coupon created successfully',
    );
  }

  async update(id: string, dto: UpdateCouponDto) {
    await this.requireCoupon(id);

    if (
      dto.type === CouponType.PERCENT &&
      dto.value !== undefined &&
      dto.value > 100
    ) {
      throw new BadRequestException('Percent coupon value cannot exceed 100');
    }

    const data: Prisma.CouponUpdateInput = {};
    if (dto.type !== undefined) data.type = dto.type;
    if (dto.value !== undefined) data.value = new Prisma.Decimal(dto.value);
    if (dto.minSubtotal !== undefined) {
      data.minSubtotal =
        dto.minSubtotal === null ? null : new Prisma.Decimal(dto.minSubtotal);
    }
    if (dto.maxDiscount !== undefined) {
      data.maxDiscount =
        dto.maxDiscount === null ? null : new Prisma.Decimal(dto.maxDiscount);
    }
    if (dto.startsAt !== undefined) {
      data.startsAt = dto.startsAt ? new Date(dto.startsAt) : null;
    }
    if (dto.endsAt !== undefined) {
      data.endsAt = dto.endsAt ? new Date(dto.endsAt) : null;
    }
    if (dto.usageLimit !== undefined) data.usageLimit = dto.usageLimit;
    if (dto.isActive !== undefined) data.isActive = dto.isActive;

    const coupon = await this.couponRepository.update(id, data);
    return ApiResponse.updated(
      this.toResponse(coupon),
      'Coupon updated successfully',
    );
  }

  async remove(id: string) {
    await this.requireCoupon(id);
    await this.couponRepository.delete(id);
    return ApiResponse.deleted('Coupon deleted successfully');
  }

  async validate(dto: ValidateCouponDto) {
    const applied = await this.applyCoupon(dto.code, dto.subtotal ?? 0);
    return ApiResponse.success(
      {
        ...this.toResponse(applied.coupon),
        discountAmount: applied.discountAmount,
      },
      'Coupon is valid',
    );
  }

  /**
   * Validate coupon against a cart subtotal and return discount amount.
   */
  async applyCoupon(code: string, subtotal: number): Promise<AppliedCoupon> {
    const normalized = code.trim().toUpperCase();
    const coupon = await this.couponRepository.findByCode(normalized);
    if (!coupon) {
      throw new NotFoundException('Coupon not found');
    }

    this.assertCouponUsable(coupon, subtotal);

    const discountAmount = this.calculateDiscount(coupon, subtotal);
    return { coupon, discountAmount };
  }

  calculateDiscount(coupon: Coupon, subtotal: number): number {
    let discount = 0;

    if (coupon.type === CouponType.PERCENT) {
      discount = (subtotal * Number(coupon.value)) / 100;
    } else {
      discount = Number(coupon.value);
    }

    if (coupon.maxDiscount !== null) {
      discount = Math.min(discount, Number(coupon.maxDiscount));
    }

    discount = Math.min(discount, subtotal);
    return Number(discount.toFixed(2));
  }

  assertCouponUsable(coupon: Coupon, subtotal: number): void {
    if (!coupon.isActive) {
      throw new BadRequestException('Coupon is inactive');
    }

    const now = new Date();
    if (coupon.startsAt && coupon.startsAt > now) {
      throw new BadRequestException('Coupon is not active yet');
    }
    if (coupon.endsAt && coupon.endsAt < now) {
      throw new BadRequestException('Coupon has expired');
    }
    if (
      coupon.usageLimit !== null &&
      coupon.usedCount >= coupon.usageLimit
    ) {
      throw new BadRequestException('Coupon usage limit reached');
    }
    if (
      coupon.minSubtotal !== null &&
      subtotal < Number(coupon.minSubtotal)
    ) {
      throw new BadRequestException(
        `Minimum subtotal of ${Number(coupon.minSubtotal)} required for this coupon`,
      );
    }
  }

  private async requireCoupon(id: string): Promise<Coupon> {
    const coupon = await this.couponRepository.findById(id);
    if (!coupon) {
      throw new NotFoundException('Coupon not found');
    }
    return coupon;
  }

  private toResponse(coupon: Coupon): CouponResponseDto {
    return {
      id: coupon.id,
      code: coupon.code,
      type: coupon.type,
      value: Number(coupon.value),
      minSubtotal:
        coupon.minSubtotal === null ? null : Number(coupon.minSubtotal),
      maxDiscount:
        coupon.maxDiscount === null ? null : Number(coupon.maxDiscount),
      startsAt: coupon.startsAt,
      endsAt: coupon.endsAt,
      usageLimit: coupon.usageLimit,
      usedCount: coupon.usedCount,
      isActive: coupon.isActive,
      createdAt: coupon.createdAt,
      updatedAt: coupon.updatedAt,
    };
  }
}
