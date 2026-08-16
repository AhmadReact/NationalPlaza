import { Injectable, NotFoundException } from '@nestjs/common';
import { Address, Prisma } from '../../../generated/prisma/client';
import { BaseRepository } from '../../../common/repositories/base.repository';
import { PrismaService } from '../../../prisma/prisma.service';

const notDeleted: Prisma.AddressWhereInput = { deletedAt: null };

@Injectable()
export class AddressRepository extends BaseRepository<
  Address,
  Prisma.AddressCreateInput,
  Prisma.AddressUpdateInput
> {
  constructor(private readonly prisma: PrismaService) {
    super(AddressRepository.name);
  }

  findById(id: string): Promise<Address | null> {
    return this.prisma.address.findFirst({
      where: { id, ...notDeleted },
    });
  }

  findByIdForUser(id: string, userId: string): Promise<Address | null> {
    return this.prisma.address.findFirst({
      where: { id, userId, ...notDeleted },
    });
  }

  findMany(params?: Prisma.AddressFindManyArgs): Promise<Address[]> {
    return this.prisma.address.findMany({
      ...params,
      where: {
        ...notDeleted,
        ...params?.where,
      },
    });
  }

  findAllForUser(userId: string): Promise<Address[]> {
    return this.prisma.address.findMany({
      where: { userId, ...notDeleted },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
  }

  create(data: Prisma.AddressCreateInput): Promise<Address> {
    return this.prisma.address.create({ data });
  }

  update(id: string, data: Prisma.AddressUpdateInput): Promise<Address> {
    return this.prisma.address.update({ where: { id }, data });
  }

  delete(id: string): Promise<Address> {
    return this.softDelete(id);
  }

  softDelete(id: string): Promise<Address> {
    return this.prisma.address.update({
      where: { id },
      data: { deletedAt: new Date(), isDefault: false },
    });
  }

  count(params?: Prisma.AddressCountArgs): Promise<number> {
    return this.prisma.address.count({
      ...params,
      where: {
        ...notDeleted,
        ...params?.where,
      },
    });
  }

  countForUser(userId: string): Promise<number> {
    return this.prisma.address.count({
      where: { userId, ...notDeleted },
    });
  }

  clearDefaultForUser(userId: string): Promise<Prisma.BatchPayload> {
    return this.prisma.address.updateMany({
      where: { userId, isDefault: true, ...notDeleted },
      data: { isDefault: false },
    });
  }

  async setDefault(userId: string, addressId: string): Promise<Address> {
    return this.prisma.$transaction(async (tx) => {
      const address = await tx.address.findFirst({
        where: { id: addressId, userId, ...notDeleted },
      });
      if (!address) {
        throw new NotFoundException('Address not found');
      }

      await tx.address.updateMany({
        where: {
          userId,
          isDefault: true,
          id: { not: addressId },
          ...notDeleted,
        },
        data: { isDefault: false },
      });

      return tx.address.update({
        where: { id: addressId },
        data: { isDefault: true },
      });
    });
  }

  async promoteLatestDefault(userId: string): Promise<Address | null> {
    const next = await this.prisma.address.findFirst({
      where: { userId, ...notDeleted },
      orderBy: { createdAt: 'desc' },
    });
    if (!next) {
      return null;
    }
    return this.setDefault(userId, next.id);
  }
}
