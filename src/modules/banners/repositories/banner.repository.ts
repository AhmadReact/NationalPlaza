import { Injectable } from '@nestjs/common';
import {
  Banner,
  BannerPlacement,
  Prisma,
  ProductStatus,
} from '../../../generated/prisma/client';
import { BaseRepository } from '../../../common/repositories/base.repository';
import { PrismaService } from '../../../prisma/prisma.service';

const bannerInclude = {
  product: {
    select: {
      id: true,
      name: true,
      slug: true,
      status: true,
      deletedAt: true,
    },
  },
  category: {
    select: {
      id: true,
      name: true,
      slug: true,
      isActive: true,
      deletedAt: true,
    },
  },
} satisfies Prisma.BannerInclude;

export type BannerProductRef = {
  id: string;
  name: string;
  slug: string;
  status: ProductStatus;
  deletedAt: Date | null;
};

export type BannerCategoryRef = {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
  deletedAt: Date | null;
};

export type BannerWithRelations = Banner & {
  product: BannerProductRef | null;
  category: BannerCategoryRef | null;
};

@Injectable()
export class BannerRepository extends BaseRepository<
  Banner,
  Prisma.BannerCreateInput,
  Prisma.BannerUpdateInput
> {
  constructor(private readonly prisma: PrismaService) {
    super(BannerRepository.name);
  }

  findById(id: string): Promise<BannerWithRelations | null> {
    return this.prisma.banner.findUnique({
      where: { id },
      include: bannerInclude,
    });
  }

  findMany(
    params?: Prisma.BannerFindManyArgs,
  ): Promise<BannerWithRelations[]> {
    return this.prisma.banner.findMany({
      ...params,
      include: bannerInclude,
    });
  }

  findAdmin(filters: {
    placement?: Prisma.BannerWhereInput['placement'];
    isActive?: boolean;
  }): Promise<BannerWithRelations[]> {
    return this.prisma.banner.findMany({
      where: {
        ...(filters.placement ? { placement: filters.placement } : {}),
        ...(filters.isActive !== undefined
          ? { isActive: filters.isActive }
          : {}),
      },
      include: bannerInclude,
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    });
  }

  findPublic(params: {
    placement: BannerPlacement;
    categoryId?: string;
    productId?: string;
    now: Date;
  }): Promise<BannerWithRelations[]> {
    return this.prisma.banner.findMany({
      where: {
        isActive: true,
        placement: params.placement,
        imageUrl: { not: null },
        AND: [
          { OR: [{ startsAt: null }, { startsAt: { lte: params.now } }] },
          { OR: [{ endsAt: null }, { endsAt: { gte: params.now } }] },
        ],
        ...(params.categoryId ? { categoryId: params.categoryId } : {}),
        ...(params.productId ? { productId: params.productId } : {}),
      },
      include: bannerInclude,
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    });
  }

  create(data: Prisma.BannerCreateInput): Promise<BannerWithRelations> {
    return this.prisma.banner.create({
      data,
      include: bannerInclude,
    });
  }

  update(
    id: string,
    data: Prisma.BannerUpdateInput,
  ): Promise<BannerWithRelations> {
    return this.prisma.banner.update({
      where: { id },
      data,
      include: bannerInclude,
    });
  }

  delete(id: string): Promise<BannerWithRelations> {
    return this.prisma.banner.delete({
      where: { id },
      include: bannerInclude,
    });
  }

  count(params?: Prisma.BannerCountArgs): Promise<number> {
    return this.prisma.banner.count(params);
  }

  async reorder(
    items: { id: string; sortOrder: number }[],
  ): Promise<BannerWithRelations[]> {
    await this.prisma.$transaction(
      items.map((item) =>
        this.prisma.banner.update({
          where: { id: item.id },
          data: { sortOrder: item.sortOrder },
        }),
      ),
    );

    return this.findMany({
      where: { id: { in: items.map((item) => item.id) } },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    });
  }

  findProductRef(id: string): Promise<{ id: string } | null> {
    return this.prisma.product.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });
  }

  findCategoryRef(id: string): Promise<{ id: string } | null> {
    return this.prisma.category.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });
  }
}
