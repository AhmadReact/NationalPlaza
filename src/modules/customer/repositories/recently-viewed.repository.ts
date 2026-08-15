import { Injectable } from '@nestjs/common';
import {
  Prisma,
  Product,
  RecentlyViewedItem,
} from '../../../generated/prisma/client';
import { BaseRepository } from '../../../common/repositories/base.repository';
import { PrismaService } from '../../../prisma/prisma.service';

const MAX_RECENTLY_VIEWED = 20;

const productSelect = {
  id: true,
  name: true,
  slug: true,
  sku: true,
  price: true,
  salePrice: true,
  stock: true,
  isFeatured: true,
  status: true,
  deletedAt: true,
} satisfies Prisma.ProductSelect;

export type RecentlyViewedProduct = Pick<
  Product,
  | 'id'
  | 'name'
  | 'slug'
  | 'sku'
  | 'price'
  | 'salePrice'
  | 'stock'
  | 'isFeatured'
  | 'status'
  | 'deletedAt'
>;

export type RecentlyViewedWithProduct = RecentlyViewedItem & {
  product: RecentlyViewedProduct;
};

@Injectable()
export class RecentlyViewedRepository extends BaseRepository<
  RecentlyViewedItem,
  Prisma.RecentlyViewedItemCreateInput,
  Prisma.RecentlyViewedItemUpdateInput
> {
  constructor(private readonly prisma: PrismaService) {
    super(RecentlyViewedRepository.name);
  }

  findById(id: string): Promise<RecentlyViewedItem | null> {
    return this.prisma.recentlyViewedItem.findUnique({ where: { id } });
  }

  findMany(
    params?: Prisma.RecentlyViewedItemFindManyArgs,
  ): Promise<RecentlyViewedItem[]> {
    return this.prisma.recentlyViewedItem.findMany(params);
  }

  create(
    data: Prisma.RecentlyViewedItemCreateInput,
  ): Promise<RecentlyViewedItem> {
    return this.prisma.recentlyViewedItem.create({ data });
  }

  update(
    id: string,
    data: Prisma.RecentlyViewedItemUpdateInput,
  ): Promise<RecentlyViewedItem> {
    return this.prisma.recentlyViewedItem.update({ where: { id }, data });
  }

  delete(id: string): Promise<RecentlyViewedItem> {
    return this.prisma.recentlyViewedItem.delete({ where: { id } });
  }

  count(params?: Prisma.RecentlyViewedItemCountArgs): Promise<number> {
    return this.prisma.recentlyViewedItem.count(params);
  }

  findAllForUser(
    userId: string,
    limit = MAX_RECENTLY_VIEWED,
  ): Promise<RecentlyViewedWithProduct[]> {
    return this.prisma.recentlyViewedItem.findMany({
      where: {
        userId,
        product: { deletedAt: null },
      },
      include: { product: { select: productSelect } },
      orderBy: { viewedAt: 'desc' },
      take: limit,
    });
  }

  async track(
    userId: string,
    productId: string,
  ): Promise<RecentlyViewedWithProduct> {
    const item = await this.prisma.$transaction(async (tx) => {
      const upserted = await tx.recentlyViewedItem.upsert({
        where: {
          userId_productId: { userId, productId },
        },
        create: {
          user: { connect: { id: userId } },
          product: { connect: { id: productId } },
          viewedAt: new Date(),
        },
        update: {
          viewedAt: new Date(),
        },
        include: { product: { select: productSelect } },
      });

      const extras = await tx.recentlyViewedItem.findMany({
        where: { userId },
        orderBy: { viewedAt: 'desc' },
        skip: MAX_RECENTLY_VIEWED,
        select: { id: true },
      });

      if (extras.length > 0) {
        await tx.recentlyViewedItem.deleteMany({
          where: { id: { in: extras.map((row) => row.id) } },
        });
      }

      return upserted;
    });

    return item;
  }

  clearForUser(userId: string): Promise<Prisma.BatchPayload> {
    return this.prisma.recentlyViewedItem.deleteMany({ where: { userId } });
  }

  removeForUser(
    userId: string,
    productId: string,
  ): Promise<Prisma.BatchPayload> {
    return this.prisma.recentlyViewedItem.deleteMany({
      where: { userId, productId },
    });
  }
}
