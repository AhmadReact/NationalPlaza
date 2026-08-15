import { Injectable } from '@nestjs/common';
import {
  CustomerPreference,
  Prisma,
} from '../../../generated/prisma/client';
import { BaseRepository } from '../../../common/repositories/base.repository';
import { PrismaService } from '../../../prisma/prisma.service';

@Injectable()
export class PreferenceRepository extends BaseRepository<
  CustomerPreference,
  Prisma.CustomerPreferenceCreateInput,
  Prisma.CustomerPreferenceUpdateInput
> {
  constructor(private readonly prisma: PrismaService) {
    super(PreferenceRepository.name);
  }

  findById(id: string): Promise<CustomerPreference | null> {
    return this.prisma.customerPreference.findUnique({ where: { id } });
  }

  findMany(
    params?: Prisma.CustomerPreferenceFindManyArgs,
  ): Promise<CustomerPreference[]> {
    return this.prisma.customerPreference.findMany(params);
  }

  create(
    data: Prisma.CustomerPreferenceCreateInput,
  ): Promise<CustomerPreference> {
    return this.prisma.customerPreference.create({ data });
  }

  update(
    id: string,
    data: Prisma.CustomerPreferenceUpdateInput,
  ): Promise<CustomerPreference> {
    return this.prisma.customerPreference.update({ where: { id }, data });
  }

  delete(id: string): Promise<CustomerPreference> {
    return this.prisma.customerPreference.delete({ where: { id } });
  }

  count(params?: Prisma.CustomerPreferenceCountArgs): Promise<number> {
    return this.prisma.customerPreference.count(params);
  }

  findByUserId(userId: string): Promise<CustomerPreference | null> {
    return this.prisma.customerPreference.findUnique({ where: { userId } });
  }

  async getOrCreate(userId: string): Promise<CustomerPreference> {
    const existing = await this.findByUserId(userId);
    if (existing) {
      return existing;
    }

    return this.prisma.customerPreference.create({
      data: {
        user: { connect: { id: userId } },
      },
    });
  }

  updateForUser(
    userId: string,
    data: Prisma.CustomerPreferenceUpdateInput,
  ): Promise<CustomerPreference> {
    return this.prisma.customerPreference.update({
      where: { userId },
      data,
    });
  }
}
