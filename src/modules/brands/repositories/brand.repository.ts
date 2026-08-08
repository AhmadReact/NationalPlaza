import { Injectable, NotFoundException } from '@nestjs/common';
import { Brand, BrandStatus, Prisma } from '../../../generated/prisma/client';
import { BaseRepository } from '../../../common/repositories/base.repository';
import { softDeletedSlug } from '../../../common/utils/slug.util';
import { PrismaService } from '../../../prisma/prisma.service';

const notDeleted: Prisma.BrandWhereInput = { deletedAt: null };

@Injectable()
export class BrandRepository extends BaseRepository<
  Brand,
  Prisma.BrandCreateInput,
  Prisma.BrandUpdateInput
> {
  constructor(private readonly prisma: PrismaService) {
    super(BrandRepository.name);
  }

  findById(id: string): Promise<Brand | null> {
    return this.prisma.brand.findFirst({
      where: { id, ...notDeleted },
    });
  }

  findByIdIncludingDeleted(id: string): Promise<Brand | null> {
    return this.prisma.brand.findUnique({ where: { id } });
  }

  findBySlug(slug: string): Promise<Brand | null> {
    return this.prisma.brand.findFirst({
      where: { slug, ...notDeleted },
    });
  }

  findMany(params?: Prisma.BrandFindManyArgs): Promise<Brand[]> {
    return this.prisma.brand.findMany({
      ...params,
      where: {
        ...notDeleted,
        ...params?.where,
      },
    });
  }

  create(data: Prisma.BrandCreateInput): Promise<Brand> {
    return this.prisma.brand.create({ data });
  }

  update(id: string, data: Prisma.BrandUpdateInput): Promise<Brand> {
    return this.prisma.brand.update({ where: { id }, data });
  }

  delete(id: string): Promise<Brand> {
    return this.softDelete(id);
  }

  async softDelete(id: string): Promise<Brand> {
    const brand = await this.prisma.brand.findUnique({ where: { id } });
    if (!brand) {
      throw new NotFoundException('Brand not found');
    }

    return this.prisma.brand.update({
      where: { id },
      data: {
        deletedAt: new Date(),
        status: BrandStatus.INACTIVE,
        slug: softDeletedSlug(brand.slug, brand.id),
      },
    });
  }

  restore(id: string, data: Prisma.BrandUpdateInput = {}): Promise<Brand> {
    return this.prisma.brand.update({
      where: { id },
      data: {
        deletedAt: null,
        status: BrandStatus.ACTIVE,
        ...data,
      },
    });
  }

  count(params?: Prisma.BrandCountArgs): Promise<number> {
    return this.prisma.brand.count({
      ...params,
      where: {
        ...notDeleted,
        ...params?.where,
      },
    });
  }

  async slugExists(slug: string, excludeId?: string): Promise<boolean> {
    const existing = await this.prisma.brand.findFirst({
      where: {
        slug,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true },
    });
    return existing !== null;
  }

  async findPaginated(params: {
    page: number;
    limit: number;
    search?: string;
    status?: BrandStatus;
  }): Promise<{ items: Brand[]; total: number }> {
    const { page, limit, search, status } = params;

    const where: Prisma.BrandWhereInput = {
      ...notDeleted,
      ...(status ? { status } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { slug: { contains: search, mode: 'insensitive' } },
              { description: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.brand.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.brand.count({ where }),
    ]);

    return { items, total };
  }
}
