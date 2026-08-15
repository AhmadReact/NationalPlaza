import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, ProductImage } from '../../../generated/prisma/client';
import { BaseRepository } from '../../../common/repositories/base.repository';
import { PrismaService } from '../../../prisma/prisma.service';

@Injectable()
export class ProductImageRepository extends BaseRepository<
  ProductImage,
  Prisma.ProductImageCreateInput,
  Prisma.ProductImageUpdateInput
> {
  constructor(private readonly prisma: PrismaService) {
    super(ProductImageRepository.name);
  }

  findById(id: string): Promise<ProductImage | null> {
    return this.prisma.productImage.findUnique({ where: { id } });
  }

  findByIdForProduct(
    productId: string,
    imageId: string,
  ): Promise<ProductImage | null> {
    return this.prisma.productImage.findFirst({
      where: { id: imageId, productId },
    });
  }

  findMany(params?: Prisma.ProductImageFindManyArgs): Promise<ProductImage[]> {
    return this.prisma.productImage.findMany(params);
  }

  findByProductId(productId: string): Promise<ProductImage[]> {
    return this.prisma.productImage.findMany({
      where: { productId },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
  }

  findThumbnail(productId: string): Promise<ProductImage | null> {
    return this.prisma.productImage.findFirst({
      where: { productId, isThumbnail: true },
    });
  }

  create(data: Prisma.ProductImageCreateInput): Promise<ProductImage> {
    return this.prisma.productImage.create({ data });
  }

  createMany(
    data: Prisma.ProductImageCreateManyInput[],
  ): Promise<Prisma.BatchPayload> {
    return this.prisma.productImage.createMany({ data });
  }

  update(
    id: string,
    data: Prisma.ProductImageUpdateInput,
  ): Promise<ProductImage> {
    return this.prisma.productImage.update({ where: { id }, data });
  }

  delete(id: string): Promise<ProductImage> {
    return this.prisma.productImage.delete({ where: { id } });
  }

  count(params?: Prisma.ProductImageCountArgs): Promise<number> {
    return this.prisma.productImage.count(params);
  }

  countByProductId(productId: string): Promise<number> {
    return this.prisma.productImage.count({ where: { productId } });
  }

  async getNextSortOrder(productId: string): Promise<number> {
    const latest = await this.prisma.productImage.findFirst({
      where: { productId },
      orderBy: { sortOrder: 'desc' },
      select: { sortOrder: true },
    });
    return (latest?.sortOrder ?? -1) + 1;
  }

  async setThumbnail(
    productId: string,
    imageId: string,
  ): Promise<ProductImage> {
    return this.prisma.$transaction(async (tx) => {
      const image = await tx.productImage.findFirst({
        where: { id: imageId, productId },
      });
      if (!image) {
        throw new NotFoundException('Product image not found');
      }

      await tx.productImage.updateMany({
        where: { productId, isThumbnail: true, id: { not: imageId } },
        data: { isThumbnail: false },
      });

      return tx.productImage.update({
        where: { id: imageId },
        data: { isThumbnail: true },
      });
    });
  }

  async reorder(
    productId: string,
    items: { id: string; sortOrder: number }[],
  ): Promise<ProductImage[]> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.productImage.findMany({
        where: { productId },
        select: { id: true },
      });
      const existingIds = new Set(existing.map((row) => row.id));

      for (const item of items) {
        if (!existingIds.has(item.id)) {
          throw new NotFoundException(
            `Product image not found: ${item.id}`,
          );
        }
      }

      await Promise.all(
        items.map((item) =>
          tx.productImage.update({
            where: { id: item.id },
            data: { sortOrder: item.sortOrder },
          }),
        ),
      );

      return tx.productImage.findMany({
        where: { productId },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      });
    });
  }

  async promoteNextThumbnail(
    productId: string,
  ): Promise<ProductImage | null> {
    const next = await this.prisma.productImage.findFirst({
      where: { productId },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });

    if (!next) {
      return null;
    }

    return this.setThumbnail(productId, next.id);
  }
}
