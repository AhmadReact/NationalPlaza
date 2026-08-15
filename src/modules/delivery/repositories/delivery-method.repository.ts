import { Injectable, NotFoundException } from '@nestjs/common';
import {
  DeliveryMethod,
  Prisma,
} from '../../../generated/prisma/client';
import { BaseRepository } from '../../../common/repositories/base.repository';
import { PrismaService } from '../../../prisma/prisma.service';

@Injectable()
export class DeliveryMethodRepository extends BaseRepository<
  DeliveryMethod,
  Prisma.DeliveryMethodCreateInput,
  Prisma.DeliveryMethodUpdateInput
> {
  constructor(private readonly prisma: PrismaService) {
    super(DeliveryMethodRepository.name);
  }

  findById(id: string): Promise<DeliveryMethod | null> {
    return this.prisma.deliveryMethod.findUnique({ where: { id } });
  }

  findByCode(code: string): Promise<DeliveryMethod | null> {
    return this.prisma.deliveryMethod.findUnique({ where: { code } });
  }

  findMany(
    params?: Prisma.DeliveryMethodFindManyArgs,
  ): Promise<DeliveryMethod[]> {
    return this.prisma.deliveryMethod.findMany(params);
  }

  findActive(): Promise<DeliveryMethod[]> {
    return this.prisma.deliveryMethod.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
  }

  findAll(): Promise<DeliveryMethod[]> {
    return this.prisma.deliveryMethod.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
  }

  create(data: Prisma.DeliveryMethodCreateInput): Promise<DeliveryMethod> {
    return this.prisma.deliveryMethod.create({ data });
  }

  update(
    id: string,
    data: Prisma.DeliveryMethodUpdateInput,
  ): Promise<DeliveryMethod> {
    return this.prisma.deliveryMethod.update({ where: { id }, data });
  }

  delete(id: string): Promise<DeliveryMethod> {
    return this.prisma.deliveryMethod.delete({ where: { id } });
  }

  count(params?: Prisma.DeliveryMethodCountArgs): Promise<number> {
    return this.prisma.deliveryMethod.count(params);
  }

  async requireActive(id: string): Promise<DeliveryMethod> {
    const method = await this.prisma.deliveryMethod.findFirst({
      where: { id, isActive: true },
    });
    if (!method) {
      throw new NotFoundException('Delivery method not found');
    }
    return method;
  }
}
