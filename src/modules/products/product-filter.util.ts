import { Prisma, ProductStatus } from '../../generated/prisma/client';

export type CatalogAttrFilters = Record<string, string[]>;

export interface CatalogFilterParams {
  search?: string;
  status?: ProductStatus;
  brandIds?: string[];
  categoryId?: string;
  isFeatured?: boolean;
  minPrice?: number;
  maxPrice?: number;
  inStock?: boolean;
  attrs?: CatalogAttrFilters;
  excludeAttrSlug?: string;
}

const notDeleted: Prisma.ProductWhereInput = { deletedAt: null };

export function toStringArray(value: unknown): string[] | undefined {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }

  const raw = Array.isArray(value) ? value : [value];
  const items = raw
    .flatMap((item) => String(item).split(','))
    .map((item) => item.trim())
    .filter((item) => item.length > 0);

  return items.length > 0 ? items : undefined;
}

export function parseAttrFilters(value: unknown): CatalogAttrFilters | undefined {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }

  const result: CatalogAttrFilters = {};

  const add = (slug: string, rawValues: unknown) => {
    const normalizedSlug = slug.trim();
    if (!normalizedSlug) {
      return;
    }

    const values = toStringArray(rawValues);
    if (!values || values.length === 0) {
      return;
    }

    const existing = result[normalizedSlug] ?? [];
    result[normalizedSlug] = [...new Set([...existing, ...values])];
  };

  if (typeof value === 'string') {
    for (const token of value.split('|')) {
      const [slug, ...rest] = token.split(':');
      if (!slug || rest.length === 0) {
        continue;
      }
      add(slug, rest.join(':'));
    }
  } else if (Array.isArray(value)) {
    for (const item of value) {
      if (typeof item !== 'string') {
        continue;
      }
      const [slug, ...rest] = item.split(':');
      if (!slug || rest.length === 0) {
        continue;
      }
      add(slug, rest.join(':'));
    }
  } else if (typeof value === 'object') {
    for (const [slug, rawValues] of Object.entries(
      value as Record<string, unknown>,
    )) {
      add(slug, rawValues);
    }
  }

  return Object.keys(result).length > 0 ? result : undefined;
}

export function buildEffectivePriceWhere(
  minPrice?: number,
  maxPrice?: number,
): Prisma.ProductWhereInput | undefined {
  if (minPrice === undefined && maxPrice === undefined) {
    return undefined;
  }

  const range: Prisma.DecimalFilter = {};
  if (minPrice !== undefined) {
    range.gte = minPrice;
  }
  if (maxPrice !== undefined) {
    range.lte = maxPrice;
  }

  return {
    OR: [
      {
        AND: [{ salePrice: { not: null } }, { salePrice: range }],
      },
      {
        AND: [{ salePrice: null }, { price: range }],
      },
    ],
  };
}

export function buildCatalogWhere(
  params: CatalogFilterParams,
): Prisma.ProductWhereInput {
  const and: Prisma.ProductWhereInput[] = [];

  if (params.status) {
    and.push({ status: params.status });
  }

  if (params.brandIds && params.brandIds.length > 0) {
    and.push({ brandId: { in: params.brandIds } });
  }

  if (params.categoryId) {
    and.push({ categoryId: params.categoryId });
  }

  if (params.isFeatured !== undefined) {
    and.push({ isFeatured: params.isFeatured });
  }

  if (params.inStock === true) {
    and.push({ stock: { gt: 0 } });
  } else if (params.inStock === false) {
    and.push({ stock: { lte: 0 } });
  }

  const priceWhere = buildEffectivePriceWhere(params.minPrice, params.maxPrice);
  if (priceWhere) {
    and.push(priceWhere);
  }

  if (params.search) {
    and.push({
      OR: [
        { name: { contains: params.search, mode: 'insensitive' } },
        { slug: { contains: params.search, mode: 'insensitive' } },
        { sku: { contains: params.search, mode: 'insensitive' } },
        { barcode: { contains: params.search, mode: 'insensitive' } },
        { description: { contains: params.search, mode: 'insensitive' } },
      ],
    });
  }

  if (params.attrs) {
    for (const [slug, values] of Object.entries(params.attrs)) {
      if (params.excludeAttrSlug && slug === params.excludeAttrSlug) {
        continue;
      }
      if (values.length === 0) {
        continue;
      }

      and.push({
        attributeValues: {
          some: {
            attribute: { slug },
            option: { value: { in: values } },
          },
        },
      });
    }
  }

  return {
    ...notDeleted,
    ...(and.length > 0 ? { AND: and } : {}),
  };
}
