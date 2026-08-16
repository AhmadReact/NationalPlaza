import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CategoryAttribute,
  CategoryAttributeOption,
  Prisma,
  ProductStatus,
} from '../../../generated/prisma/client';
import { BaseRepository } from '../../../common/repositories/base.repository';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  buildCatalogWhere,
  CatalogAttrFilters,
} from '../../products/product-filter.util';

export type CategoryAttributeWithOptions = CategoryAttribute & {
  options: CategoryAttributeOption[];
};

const attributeInclude = {
  options: {
    orderBy: [{ sortOrder: 'asc' as const }, { createdAt: 'asc' as const }],
  },
} satisfies Prisma.CategoryAttributeInclude;

@Injectable()
export class CategoryAttributeRepository extends BaseRepository<
  CategoryAttribute,
  Prisma.CategoryAttributeCreateInput,
  Prisma.CategoryAttributeUpdateInput
> {
  constructor(private readonly prisma: PrismaService) {
    super(CategoryAttributeRepository.name);
  }

  findById(id: string): Promise<CategoryAttributeWithOptions | null> {
    return this.prisma.categoryAttribute.findUnique({
      where: { id },
      include: attributeInclude,
    });
  }

  findByIdForCategory(
    categoryId: string,
    attributeId: string,
  ): Promise<CategoryAttributeWithOptions | null> {
    return this.prisma.categoryAttribute.findFirst({
      where: { id: attributeId, categoryId },
      include: attributeInclude,
    });
  }

  findMany(
    params?: Prisma.CategoryAttributeFindManyArgs,
  ): Promise<CategoryAttribute[]> {
    return this.prisma.categoryAttribute.findMany(params);
  }

  findByCategoryId(
    categoryId: string,
  ): Promise<CategoryAttributeWithOptions[]> {
    return this.prisma.categoryAttribute.findMany({
      where: { categoryId },
      include: attributeInclude,
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
  }

  findFilterableByCategoryId(
    categoryId: string,
  ): Promise<CategoryAttributeWithOptions[]> {
    return this.prisma.categoryAttribute.findMany({
      where: { categoryId, isFilterable: true },
      include: attributeInclude,
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
  }

  create(
    data: Prisma.CategoryAttributeCreateInput,
  ): Promise<CategoryAttributeWithOptions> {
    return this.prisma.categoryAttribute.create({
      data,
      include: attributeInclude,
    });
  }

  update(
    id: string,
    data: Prisma.CategoryAttributeUpdateInput,
  ): Promise<CategoryAttributeWithOptions> {
    return this.prisma.categoryAttribute.update({
      where: { id },
      data,
      include: attributeInclude,
    });
  }

  delete(id: string): Promise<CategoryAttribute> {
    return this.prisma.categoryAttribute.delete({ where: { id } });
  }

  count(params?: Prisma.CategoryAttributeCountArgs): Promise<number> {
    return this.prisma.categoryAttribute.count(params);
  }

  async slugExists(
    categoryId: string,
    slug: string,
    excludeId?: string,
  ): Promise<boolean> {
    const existing = await this.prisma.categoryAttribute.findFirst({
      where: {
        categoryId,
        slug,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true },
    });
    return existing !== null;
  }

  async getNextSortOrder(categoryId: string): Promise<number> {
    const latest = await this.prisma.categoryAttribute.findFirst({
      where: { categoryId },
      orderBy: { sortOrder: 'desc' },
      select: { sortOrder: true },
    });
    return (latest?.sortOrder ?? -1) + 1;
  }

  async reorder(
    categoryId: string,
    items: { id: string; sortOrder: number }[],
  ): Promise<CategoryAttributeWithOptions[]> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.categoryAttribute.findMany({
        where: { categoryId },
        select: { id: true },
      });
      const existingIds = new Set(existing.map((row) => row.id));

      for (const item of items) {
        if (!existingIds.has(item.id)) {
          throw new NotFoundException(
            `Category attribute not found: ${item.id}`,
          );
        }
      }

      await Promise.all(
        items.map((item) =>
          tx.categoryAttribute.update({
            where: { id: item.id },
            data: { sortOrder: item.sortOrder },
          }),
        ),
      );

      return tx.categoryAttribute.findMany({
        where: { categoryId },
        include: attributeInclude,
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      });
    });
  }

  findOptionById(
    optionId: string,
  ): Promise<CategoryAttributeOption | null> {
    return this.prisma.categoryAttributeOption.findUnique({
      where: { id: optionId },
    });
  }

  findOptionForAttribute(
    attributeId: string,
    optionId: string,
  ): Promise<CategoryAttributeOption | null> {
    return this.prisma.categoryAttributeOption.findFirst({
      where: { id: optionId, attributeId },
    });
  }

  async optionValueExists(
    attributeId: string,
    value: string,
    excludeId?: string,
  ): Promise<boolean> {
    const existing = await this.prisma.categoryAttributeOption.findFirst({
      where: {
        attributeId,
        value,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true },
    });
    return existing !== null;
  }

  async getNextOptionSortOrder(attributeId: string): Promise<number> {
    const latest = await this.prisma.categoryAttributeOption.findFirst({
      where: { attributeId },
      orderBy: { sortOrder: 'desc' },
      select: { sortOrder: true },
    });
    return (latest?.sortOrder ?? -1) + 1;
  }

  createOption(
    data: Prisma.CategoryAttributeOptionCreateInput,
  ): Promise<CategoryAttributeOption> {
    return this.prisma.categoryAttributeOption.create({ data });
  }

  updateOption(
    id: string,
    data: Prisma.CategoryAttributeOptionUpdateInput,
  ): Promise<CategoryAttributeOption> {
    return this.prisma.categoryAttributeOption.update({
      where: { id },
      data,
    });
  }

  deleteOption(id: string): Promise<CategoryAttributeOption> {
    return this.prisma.categoryAttributeOption.delete({ where: { id } });
  }

  async reorderOptions(
    attributeId: string,
    items: { id: string; sortOrder: number }[],
  ): Promise<CategoryAttributeOption[]> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.categoryAttributeOption.findMany({
        where: { attributeId },
        select: { id: true },
      });
      const existingIds = new Set(existing.map((row) => row.id));

      for (const item of items) {
        if (!existingIds.has(item.id)) {
          throw new NotFoundException(
            `Attribute option not found: ${item.id}`,
          );
        }
      }

      await Promise.all(
        items.map((item) =>
          tx.categoryAttributeOption.update({
            where: { id: item.id },
            data: { sortOrder: item.sortOrder },
          }),
        ),
      );

      return tx.categoryAttributeOption.findMany({
        where: { attributeId },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      });
    });
  }

  async findPriceRange(params: {
    categoryId: string;
    status?: ProductStatus;
    brandIds?: string[];
    minPrice?: number;
    maxPrice?: number;
    inStock?: boolean;
    attrs?: CatalogAttrFilters;
  }): Promise<{ min: number | null; max: number | null }> {
    const where = buildCatalogWhere(params);
    const rows = await this.prisma.product.findMany({
      where,
      select: { price: true, salePrice: true },
    });

    if (rows.length === 0) {
      return { min: null, max: null };
    }

    let min = Number.POSITIVE_INFINITY;
    let max = Number.NEGATIVE_INFINITY;

    for (const row of rows) {
      const effective = Number(row.salePrice ?? row.price);
      if (effective < min) min = effective;
      if (effective > max) max = effective;
    }

    return { min, max };
  }

  async countBrands(params: {
    categoryId: string;
    status?: ProductStatus;
    brandIds?: string[];
    minPrice?: number;
    maxPrice?: number;
    inStock?: boolean;
    attrs?: CatalogAttrFilters;
  }): Promise<Array<{ id: string; name: string; slug: string; count: number }>> {
    const where = buildCatalogWhere({
      ...params,
      brandIds: undefined,
    });

    const grouped = await this.prisma.product.groupBy({
      by: ['brandId'],
      where,
      _count: { _all: true },
    });

    if (grouped.length === 0) {
      return [];
    }

    const brands = await this.prisma.brand.findMany({
      where: {
        id: { in: grouped.map((row) => row.brandId) },
        deletedAt: null,
      },
      select: { id: true, name: true, slug: true },
      orderBy: { name: 'asc' },
    });

    const countByBrand = new Map(
      grouped.map((row) => [row.brandId, row._count._all]),
    );

    return brands.map((brand) => ({
      ...brand,
      count: countByBrand.get(brand.id) ?? 0,
    }));
  }

  async countInStock(params: {
    categoryId: string;
    status?: ProductStatus;
    brandIds?: string[];
    minPrice?: number;
    maxPrice?: number;
    inStock?: boolean;
    attrs?: CatalogAttrFilters;
  }): Promise<{ inStock: number; outOfStock: number }> {
    const base = buildCatalogWhere({
      ...params,
      inStock: undefined,
    });

    const [inStock, outOfStock] = await Promise.all([
      this.prisma.product.count({
        where: { AND: [base, { stock: { gt: 0 } }] },
      }),
      this.prisma.product.count({
        where: { AND: [base, { stock: { lte: 0 } }] },
      }),
    ]);

    return { inStock, outOfStock };
  }

  async hasMultipleValuesPerProduct(attributeId: string): Promise<boolean> {
    const grouped = await this.prisma.productAttributeValue.groupBy({
      by: ['productId'],
      where: { attributeId },
      _count: { _all: true },
    });

    return grouped.some((row) => row._count._all > 1);
  }

  async countOptionsForAttribute(
    attributeSlug: string,
    optionIds: string[],
    params: {
      categoryId: string;
      status?: ProductStatus;
      brandIds?: string[];
      minPrice?: number;
      maxPrice?: number;
      inStock?: boolean;
      attrs?: CatalogAttrFilters;
    },
  ): Promise<Map<string, number>> {
    const counts = new Map<string, number>(
      optionIds.map((id) => [id, 0]),
    );

    if (optionIds.length === 0) {
      return counts;
    }

    const where = buildCatalogWhere({
      ...params,
      excludeAttrSlug: attributeSlug,
    });

    const grouped = await this.prisma.productAttributeValue.groupBy({
      by: ['optionId'],
      where: {
        optionId: { in: optionIds },
        product: where,
      },
      _count: { _all: true },
    });

    for (const row of grouped) {
      counts.set(row.optionId, row._count._all);
    }

    return counts;
  }

  assertUniqueConstraint(
    error: unknown,
    message: string,
  ): never | void {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new ConflictException(message);
    }
  }
}
