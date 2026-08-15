import { Injectable } from '@nestjs/common';
import { Prisma, Product, WishlistItem } from '../../../generated/prisma/client';
import { BaseRepository } from '../../../common/repositories/base.repository';
import { PrismaService } from '../../../prisma/prisma.service';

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

export type WishlistProduct = Pick<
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

export type WishlistItemWithProduct = WishlistItem & {
  product: WishlistProduct;
};

@Injectable()
export class WishlistRepository extends BaseRepository<
  WishlistItem,
  Prisma.WishlistItemCreateInput,
  Prisma.WishlistItemUpdateInput
> {
  constructor(private readonly prisma: PrismaService) {
    super(WishlistRepository.name);
  }

  findById(id: string): Promise<WishlistItem | null> {
    return this.prisma.wishlistItem.findUnique({ where: { id } });
  }

  findMany(params?: Prisma.WishlistItemFindManyArgs): Promise<WishlistItem[]> {
    return this.prisma.wishlistItem.findMany(params);
  }

  create(data: Prisma.WishlistItemCreateInput): Promise<WishlistItem> {
    return this.prisma.wishlistItem.create({ data });
  }

  update(
    id: string,
    data: Prisma.WishlistItemUpdateInput,
  ): Promise<WishlistItem> {
    return this.prisma.wishlistItem.update({ where: { id }, data });
  }

  delete(id: string): Promise<WishlistItem> {
    return this.prisma.wishlistItem.delete({ where: { id } });
  }

  count(params?: Prisma.WishlistItemCountArgs): Promise<number> {
    return this.prisma.wishlistItem.count(params);
  }

  findAllForUser(userId: string): Promise<WishlistItemWithProduct[]> {
    return this.prisma.wishlistItem.findMany({
      where: {
        userId,
        product: { deletedAt: null },
      },
      include: { product: { select: productSelect } },
      orderBy: { createdAt: 'desc' },
    });
  }

  findByUserAndProduct(
    userId: string,
    productId: string,
  ): Promise<WishlistItemWithProduct | null> {
    return this.prisma.wishlistItem.findUnique({
      where: {
        userId_productId: { userId, productId },
      },
      include: { product: { select: productSelect } },
    });
  }

  add(
    userId: string,
    productId: string,
  ): Promise<WishlistItemWithProduct> {
    return this.prisma.wishlistItem.create({
      data: {
        user: { connect: { id: userId } },
        product: { connect: { id: productId } },
      },
      include: { product: { select: productSelect } },
    });
  }

  removeForUser(
    userId: string,
    productId: string,
  ): Promise<Prisma.BatchPayload> {
    return this.prisma.wishlistItem.deleteMany({
      where: { userId, productId },
    });
  }

  clearForUser(userId: string): Promise<Prisma.BatchPayload> {
    return this.prisma.wishlistItem.deleteMany({ where: { userId } });
  }
}
