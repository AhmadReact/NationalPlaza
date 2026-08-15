import { Injectable } from '@nestjs/common';
import { Coupon, Prisma } from '../../../generated/prisma/client';
import { BaseRepository } from '../../../common/repositories/base.repository';
import { PrismaService } from '../../../prisma/prisma.service';

@Injectable()
export class CouponRepository extends BaseRepository<
  Coupon,
  Prisma.CouponCreateInput,
  Prisma.CouponUpdateInput
> {
  constructor(private readonly prisma: PrismaService) {
    super(CouponRepository.name);
  }

  findById(id: string): Promise<Coupon | null> {
    return this.prisma.coupon.findUnique({ where: { id } });
  }

  findByCode(code: string): Promise<Coupon | null> {
    return this.prisma.coupon.findUnique({ where: { code } });
  }

  findMany(params?: Prisma.CouponFindManyArgs): Promise<Coupon[]> {
    return this.prisma.coupon.findMany(params);
  }

  findAll(): Promise<Coupon[]> {
    return this.prisma.coupon.findMany({
      orderBy: { createdAt: 'desc' },
    });
  }

  create(data: Prisma.CouponCreateInput): Promise<Coupon> {
    return this.prisma.coupon.create({ data });
  }

  update(id: string, data: Prisma.CouponUpdateInput): Promise<Coupon> {
    return this.prisma.coupon.update({ where: { id }, data });
  }

  delete(id: string): Promise<Coupon> {
    return this.prisma.coupon.delete({ where: { id } });
  }

  count(params?: Prisma.CouponCountArgs): Promise<number> {
    return this.prisma.coupon.count(params);
  }
}
