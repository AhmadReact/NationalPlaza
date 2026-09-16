import { Injectable } from '@nestjs/common';
import { LcsCity, Prisma } from '../../../generated/prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';

@Injectable()
export class LcsCityRepository {
  constructor(private readonly prisma: PrismaService) {}

  count(): Promise<number> {
    return this.prisma.lcsCity.count();
  }

  latestSyncedAt(): Promise<{ syncedAt: Date } | null> {
    return this.prisma.lcsCity.findFirst({
      select: { syncedAt: true },
      orderBy: { syncedAt: 'desc' },
    });
  }

  findDestinationByNormalizedName(nameNormalized: string): Promise<LcsCity[]> {
    return this.prisma.lcsCity.findMany({
      where: { nameNormalized, allowAsDestination: true },
      orderBy: { name: 'asc' },
    });
  }

  findDestinationsContaining(nameNormalized: string): Promise<LcsCity[]> {
    return this.prisma.lcsCity.findMany({
      where: {
        allowAsDestination: true,
        nameNormalized: { contains: nameNormalized },
      },
      orderBy: { name: 'asc' },
      take: 8,
    });
  }

  async replaceAll(cities: Prisma.LcsCityCreateManyInput[]): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.lcsCity.deleteMany();
      if (cities.length === 0) {
        return;
      }
      await tx.lcsCity.createMany({ data: cities });
    });
  }
}
