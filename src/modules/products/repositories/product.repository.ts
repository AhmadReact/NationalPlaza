import { Injectable, NotFoundException } from '@nestjs/common';
import {
  Prisma,
  Product,
  ProductImage,
  ProductSpecification,
  ProductStatus,
} from '../../../generated/prisma/client';
import { BaseRepository } from '../../../common/repositories/base.repository';
import { softDeletedSlug } from '../../../common/utils/slug.util';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  buildCatalogWhere,
  CatalogAttrFilters,
} from '../product-filter.util';
import { ProductAttributeValueWithRelations } from './product-attribute-value.repository';

const notDeleted: Prisma.ProductWhereInput = { deletedAt: null };

const productInclude = {
  brand: {
    select: { id: true, name: true, slug: true },
  },
  category: {
    select: { id: true, name: true, slug: true },
  },
  images: {
    orderBy: [{ sortOrder: 'asc' as const }, { createdAt: 'asc' as const }],
  },
  specifications: {
    orderBy: [{ sortOrder: 'asc' as const }, { createdAt: 'asc' as const }],
  },
  attributeValues: {
    include: {
      attribute: {
        select: {
          id: true,
          name: true,
          slug: true,
          inputType: true,
          isRequired: true,
          categoryId: true,
        },
      },
      option: {
        select: {
          id: true,
          label: true,
          value: true,
          attributeId: true,
        },
      },
    },
    orderBy: [
      { attribute: { sortOrder: 'asc' as const } },
      { option: { sortOrder: 'asc' as const } },
    ],
  },
} satisfies Prisma.ProductInclude;

export type ProductWithRelations = Product & {
  brand: { id: string; name: string; slug: string };
  category: { id: string; name: string; slug: string };
  images: ProductImage[];
  specifications: ProductSpecification[];
  attributeValues: ProductAttributeValueWithRelations[];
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

  /**
   * Creates a product and, when stock > 0, seeds the default warehouse so
   * checkout (which deducts warehouse stock) stays in sync with product.stock.
   */
  async createWithWarehouseStock(
    data: Prisma.ProductCreateInput,
  ): Promise<ProductWithRelations> {
    return this.prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data,
        include: productInclude,
      });

      if (product.stock > 0) {
        const defaultWarehouse = await this.requireDefaultWarehouseTx(tx);
        await tx.warehouseStock.create({
          data: {
            warehouseId: defaultWarehouse.id,
            productId: product.id,
            quantity: product.stock,
          },
        });
      }

      return product;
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

  /**
   * Updates a product and, when stock is provided, adjusts default-warehouse
   * quantity so aggregate warehouse stock matches product.stock.
   */
  async updateWithWarehouseStock(
    id: string,
    data: Prisma.ProductUpdateInput,
    nextStock: number,
  ): Promise<ProductWithRelations> {
    return this.prisma.$transaction(async (tx) => {
      const defaultWarehouse = await this.requireDefaultWarehouseTx(tx);

      const otherWarehouses = await tx.warehouseStock.aggregate({
        where: {
          productId: id,
          warehouseId: { not: defaultWarehouse.id },
        },
        _sum: { quantity: true },
      });
      const otherQty = otherWarehouses._sum.quantity ?? 0;
      if (nextStock < otherQty) {
        throw new Error('STOCK_BELOW_OTHER_WAREHOUSES');
      }

      const defaultQty = nextStock - otherQty;
      await tx.warehouseStock.upsert({
        where: {
          warehouseId_productId: {
            warehouseId: defaultWarehouse.id,
            productId: id,
          },
        },
        create: {
          warehouseId: defaultWarehouse.id,
          productId: id,
          quantity: defaultQty,
        },
        update: { quantity: defaultQty },
      });

      return tx.product.update({
        where: { id },
        data: {
          ...data,
          stock: nextStock,
        },
        include: productInclude,
      });
    });
  }

  private async requireDefaultWarehouseTx(
    tx: Prisma.TransactionClient,
  ): Promise<{ id: string }> {
    const warehouse = await tx.warehouse.findFirst({
      where: { isDefault: true, isActive: true, deletedAt: null },
      select: { id: true },
    });
    if (!warehouse) {
      throw new Error('NO_DEFAULT_WAREHOUSE');
    }
    return warehouse;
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

  async barcodeExists(barcode: string, excludeId?: string): Promise<boolean> {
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
    brandIds?: string[];
    categoryId?: string;
    isFeatured?: boolean;
    lowStockOnly?: boolean;
    minPrice?: number;
    maxPrice?: number;
    inStock?: boolean;
    attrs?: CatalogAttrFilters;
  }): Promise<{ items: ProductWithRelations[]; total: number }> {
    const { page, limit, lowStockOnly, ...filters } = params;

    const where: Prisma.ProductWhereInput = buildCatalogWhere(filters);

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

  /**
   * Catalog search for the AI product_search tool.
   * Filters by keywords, brand/category name, and max budget (salePrice ?? price).
   */
  async searchCatalog(params: {
    keywords?: string;
    brand?: string;
    category?: string;
    maxBudget?: number;
    limit?: number;
  }): Promise<ProductWithRelations[]> {
    const limit = Math.min(Math.max(params.limit ?? 8, 1), 20);
    const keywords = params.keywords?.trim();
    const brand = params.brand?.trim();
    const category = params.category?.trim();
    const maxBudget =
      params.maxBudget !== undefined && Number.isFinite(params.maxBudget)
        ? params.maxBudget
        : undefined;

    const and: Prisma.ProductWhereInput[] = [
      notDeleted,
      { status: ProductStatus.ACTIVE },
    ];

    if (brand) {
      and.push({
        brand: {
          deletedAt: null,
          OR: [
            { name: { contains: brand, mode: 'insensitive' } },
            { slug: { contains: brand, mode: 'insensitive' } },
          ],
        },
      });
    }

    if (category) {
      and.push({
        category: {
          deletedAt: null,
          OR: [
            { name: { contains: category, mode: 'insensitive' } },
            { slug: { contains: category, mode: 'insensitive' } },
          ],
        },
      });
    }

    if (keywords) {
      const terms = keywords
        .split(/[\s,]+/)
        .map((term) => term.trim())
        .filter((term) => term.length >= 2)
        .slice(0, 6);

      const searchTerms = terms.length > 0 ? terms : [keywords];
      and.push({
        AND: searchTerms.map((term) => ({
          OR: [
            { name: { contains: term, mode: 'insensitive' as const } },
            { description: { contains: term, mode: 'insensitive' as const } },
            { sku: { contains: term, mode: 'insensitive' as const } },
            {
              brand: {
                name: { contains: term, mode: 'insensitive' as const },
              },
            },
            {
              category: {
                name: { contains: term, mode: 'insensitive' as const },
              },
            },
          ],
        })),
      });
    }

    if (maxBudget !== undefined) {
      and.push({
        OR: [
          {
            AND: [
              { salePrice: { not: null } },
              { salePrice: { lte: maxBudget } },
            ],
          },
          {
            AND: [{ salePrice: null }, { price: { lte: maxBudget } }],
          },
        ],
      });
    }

    const items = await this.prisma.product.findMany({
      where: { AND: and },
      take: limit,
      orderBy: [{ isFeatured: 'desc' }, { createdAt: 'desc' }],
      include: productInclude,
    });

    if (maxBudget === undefined) {
      return items;
    }

    // Prefer lower effective price within budget
    return [...items].sort((a, b) => {
      const priceA = Number(a.salePrice ?? a.price);
      const priceB = Number(b.salePrice ?? b.price);
      return priceA - priceB;
    });
  }
}
