import { Injectable } from '@nestjs/common';
import {
  HomeSection,
  HomeSectionType,
  Prisma,
  ProductStatus,
  ReviewStatus,
} from '../../../generated/prisma/client';
import { BaseRepository } from '../../../common/repositories/base.repository';
import { PrismaService } from '../../../prisma/prisma.service';

const homeSectionInclude = {
  category: {
    select: {
      id: true,
      name: true,
      slug: true,
      isActive: true,
      deletedAt: true,
    },
  },
} satisfies Prisma.HomeSectionInclude;

export type HomeSectionCategoryRef = {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
  deletedAt: Date | null;
};

export type HomeSectionWithRelations = HomeSection & {
  category: HomeSectionCategoryRef | null;
};

export type HomeCategoryCardRecord = {
  id: string;
  name: string;
  slug: string;
  image: string | null;
};

export type HomeProductRecord = {
  id: string;
  name: string;
  slug: string;
  price: Prisma.Decimal;
  salePrice: Prisma.Decimal | null;
  stock: number;
  brand: { id: string; name: string; slug: string };
  category: { id: string; name: string; slug: string };
  images: Array<{ url: string; alt: string | null }>;
};

export type HomeReviewSummary = {
  productId: string;
  averageRating: number;
  reviewCount: number;
};

@Injectable()
export class HomeSectionRepository extends BaseRepository<
  HomeSection,
  Prisma.HomeSectionCreateInput,
  Prisma.HomeSectionUpdateInput
> {
  constructor(private readonly prisma: PrismaService) {
    super(HomeSectionRepository.name);
  }

  findById(id: string): Promise<HomeSectionWithRelations | null> {
    return this.prisma.homeSection.findUnique({
      where: { id },
      include: homeSectionInclude,
    });
  }

  findMany(
    params?: Prisma.HomeSectionFindManyArgs,
  ): Promise<HomeSectionWithRelations[]> {
    return this.prisma.homeSection.findMany({
      ...params,
      include: homeSectionInclude,
    });
  }

  findAdmin(filters: {
    type?: HomeSectionType;
    isActive?: boolean;
  }): Promise<HomeSectionWithRelations[]> {
    return this.prisma.homeSection.findMany({
      where: {
        ...(filters.type ? { type: filters.type } : {}),
        ...(filters.isActive !== undefined
          ? { isActive: filters.isActive }
          : {}),
      },
      include: homeSectionInclude,
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    });
  }

  findPublic(): Promise<HomeSectionWithRelations[]> {
    return this.prisma.homeSection.findMany({
      where: { isActive: true },
      include: homeSectionInclude,
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    });
  }

  findHomeCategories(): Promise<HomeCategoryCardRecord[]> {
    return this.prisma.category.findMany({
      where: {
        deletedAt: null,
        isActive: true,
        showOnHome: true,
      },
      select: { id: true, name: true, slug: true, image: true },
      orderBy: [{ homeSortOrder: 'asc' }, { sortOrder: 'asc' }, { name: 'asc' }],
    });
  }

  findActiveCategoryParents(): Promise<
    Array<{ id: string; parentId: string | null }>
  > {
    return this.prisma.category.findMany({
      where: { deletedAt: null, isActive: true },
      select: { id: true, parentId: true },
    });
  }

  findHomeProducts(params: {
    categoryIds?: string[];
    featuredOnly?: boolean;
    limit: number;
  }): Promise<HomeProductRecord[]> {
    if (params.categoryIds && params.categoryIds.length === 0) {
      return Promise.resolve([]);
    }

    return this.prisma.product.findMany({
      where: {
        deletedAt: null,
        status: ProductStatus.ACTIVE,
        ...(params.featuredOnly ? { isFeatured: true } : {}),
        ...(params.categoryIds
          ? { categoryId: { in: params.categoryIds } }
          : {}),
      },
      select: {
        id: true,
        name: true,
        slug: true,
        price: true,
        salePrice: true,
        stock: true,
        brand: { select: { id: true, name: true, slug: true } },
        category: { select: { id: true, name: true, slug: true } },
        images: {
          select: { url: true, alt: true },
          orderBy: [{ isThumbnail: 'desc' }, { sortOrder: 'asc' }],
          take: 1,
        },
      },
      orderBy: [{ isFeatured: 'desc' }, { createdAt: 'desc' }],
      take: params.limit,
    });
  }

  async findReviewSummaries(
    productIds: string[],
  ): Promise<Map<string, HomeReviewSummary>> {
    const summaries = new Map<string, HomeReviewSummary>();
    if (productIds.length === 0) {
      return summaries;
    }

    const groups = await this.prisma.productReview.groupBy({
      by: ['productId', 'rating'],
      where: {
        productId: { in: productIds },
        status: ReviewStatus.APPROVED,
        deletedAt: null,
      },
      _count: { rating: true },
    });

    const totals = new Map<string, { sum: number; count: number }>();
    for (const group of groups) {
      const current = totals.get(group.productId) ?? { sum: 0, count: 0 };
      current.sum += group.rating * group._count.rating;
      current.count += group._count.rating;
      totals.set(group.productId, current);
    }

    for (const productId of productIds) {
      const total = totals.get(productId);
      summaries.set(productId, {
        productId,
        averageRating:
          total && total.count > 0
            ? Math.round((total.sum / total.count) * 10) / 10
            : 0,
        reviewCount: total?.count ?? 0,
      });
    }

    return summaries;
  }

  create(
    data: Prisma.HomeSectionCreateInput,
  ): Promise<HomeSectionWithRelations> {
    return this.prisma.homeSection.create({
      data,
      include: homeSectionInclude,
    });
  }

  update(
    id: string,
    data: Prisma.HomeSectionUpdateInput,
  ): Promise<HomeSectionWithRelations> {
    return this.prisma.homeSection.update({
      where: { id },
      data,
      include: homeSectionInclude,
    });
  }

  delete(id: string): Promise<HomeSectionWithRelations> {
    return this.prisma.homeSection.delete({
      where: { id },
      include: homeSectionInclude,
    });
  }

  count(params?: Prisma.HomeSectionCountArgs): Promise<number> {
    return this.prisma.homeSection.count(params);
  }

  async reorder(
    items: { id: string; sortOrder: number }[],
  ): Promise<HomeSectionWithRelations[]> {
    await this.prisma.$transaction(
      items.map((item) =>
        this.prisma.homeSection.update({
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

  findCategoryRef(id: string): Promise<{ id: string } | null> {
    return this.prisma.category.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });
  }
}
