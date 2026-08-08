import { Injectable, NotFoundException } from '@nestjs/common';
import {
  Prisma,
  Product,
  ProductStatus,
} from '../../../generated/prisma/client';
import { BaseRepository } from '../../../common/repositories/base.repository';
import { softDeletedSlug } from '../../../common/utils/slug.util';
import { PrismaService } from '../../../prisma/prisma.service';

const notDeleted: Prisma.ProductWhereInput = { deletedAt: null };

const productInclude = {
  brand: {
    select: { id: true, name: true, slug: true },
  },
  category: {
    select: { id: true, name: true, slug: true },
  },
} satisfies Prisma.ProductInclude;

export type ProductWithRelations = Product & {
  brand: { id: string; name: string; slug: string };
  category: { id: string; name: string; slug: string };
};

@Injectable()
export class ProductRepository extends BaseRepository<
  Product,
  Prisma.ProductCreateInput,
  Prisma.ProductUpdateInput
> {
  constructor(private readonly prisma: PrismaService) {
    super(ProductRepository.name);
  }

  findById(id: string): Promise<ProductWithRelations | null> {
    return this.prisma.product.findFirst({
      where: { id, ...notDeleted },
      include: productInclude,
    });
  }

  findByIdIncludingDeleted(id: string): Promise<Product | null> {
    return this.prisma.product.findUnique({ where: { id } });
  }

  findBySlug(slug: string): Promise<ProductWithRelations | null> {
    return this.prisma.product.findFirst({
      where: { slug, ...notDeleted },
      include: productInclude,
    });
  }

  findBySku(sku: string): Promise<ProductWithRelations | null> {
    return this.prisma.product.findFirst({
      where: { sku, ...notDeleted },
      include: productInclude,
    });
  }

  findMany(params?: Prisma.ProductFindManyArgs): Promise<Product[]> {
    return this.prisma.product.findMany({
      ...params,
      where: {
        ...notDeleted,
        ...params?.where,
      },
    });
  }

  create(data: Prisma.ProductCreateInput): Promise<ProductWithRelations> {
    return this.prisma.product.create({
      data,
      include: productInclude,
    });
  }

  update(
    id: string,
    data: Prisma.ProductUpdateInput,
  ): Promise<ProductWithRelations> {
    return this.prisma.product.update({
      where: { id },
      data,
      include: productInclude,
    });
  }

  delete(id: string): Promise<Product> {
    return this.softDelete(id);
  }

  async softDelete(id: string): Promise<Product> {
    const product = await this.prisma.product.findUnique({ where: { id } });
    if (!product) {
      throw new NotFoundException('Product not found');
    }

    return this.prisma.product.update({
      where: { id },
      data: {
        deletedAt: new Date(),
        status: ProductStatus.INACTIVE,
        slug: softDeletedSlug(product.slug, product.id),
        sku: softDeletedSlug(product.sku, product.id),
        barcode: product.barcode
          ? softDeletedSlug(product.barcode, product.id)
          : null,
      },
    });
  }

  restore(
    id: string,
    data: Prisma.ProductUpdateInput = {},
  ): Promise<ProductWithRelations> {
    return this.prisma.product.update({
      where: { id },
      data: {
        deletedAt: null,
        status: ProductStatus.ACTIVE,
        ...data,
      },
      include: productInclude,
    });
  }

  count(params?: Prisma.ProductCountArgs): Promise<number> {
    return this.prisma.product.count({
      ...params,
      where: {
        ...notDeleted,
        ...params?.where,
      },
    });
  }

  async slugExists(slug: string, excludeId?: string): Promise<boolean> {
    const existing = await this.prisma.product.findFirst({
      where: {
        slug,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true },
    });
    return existing !== null;
  }

  async skuExists(sku: string, excludeId?: string): Promise<boolean> {
    const existing = await this.prisma.product.findFirst({
      where: {
        sku,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true },
    });
    return existing !== null;
  }

  async barcodeExists(
    barcode: string,
    excludeId?: string,
  ): Promise<boolean> {
    const existing = await this.prisma.product.findFirst({
      where: {
        barcode,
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
    status?: ProductStatus;
    brandId?: string;
    categoryId?: string;
    isFeatured?: boolean;
    lowStockOnly?: boolean;
  }): Promise<{ items: ProductWithRelations[]; total: number }> {
    const {
      page,
      limit,
      search,
      status,
      brandId,
      categoryId,
      isFeatured,
      lowStockOnly,
    } = params;

    const where: Prisma.ProductWhereInput = {
      ...notDeleted,
      ...(status ? { status } : {}),
      ...(brandId ? { brandId } : {}),
      ...(categoryId ? { categoryId } : {}),
      ...(isFeatured !== undefined ? { isFeatured } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { slug: { contains: search, mode: 'insensitive' } },
              { sku: { contains: search, mode: 'insensitive' } },
              { barcode: { contains: search, mode: 'insensitive' } },
              { description: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    if (lowStockOnly) {
      const lowStockRows = await this.prisma.$queryRaw<{ id: string }[]>`
        SELECT id
        FROM products
        WHERE deleted_at IS NULL
          AND stock <= low_stock
      `;

      if (lowStockRows.length === 0) {
        return { items: [], total: 0 };
      }

      where.id = { in: lowStockRows.map((row) => row.id) };
    }

    const [items, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: productInclude,
      }),
      this.prisma.product.count({ where }),
    ]);

    return { items, total };
  }
}
