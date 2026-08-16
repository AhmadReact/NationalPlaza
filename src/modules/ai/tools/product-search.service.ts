import { Injectable } from '@nestjs/common';
import { ProductRepository } from '../../products/repositories/product.repository';
import {
  ProductSearchResultItem,
  ProductSearchToolInput,
  ProductSearchToolOutput,
} from './product-search.tool';

@Injectable()
export class ProductSearchToolService {
  constructor(private readonly productRepository: ProductRepository) {}

  async search(
    input: ProductSearchToolInput,
  ): Promise<ProductSearchToolOutput> {
    const budget =
      input.budget !== undefined &&
      input.budget !== null &&
      Number.isFinite(Number(input.budget))
        ? Number(input.budget)
        : null;
    const category = this.normalizeText(input.category);
    const brand = this.normalizeText(input.brand);
    const keywords = this.normalizeText(input.keywords);
    const limit =
      input.limit !== undefined &&
      input.limit !== null &&
      Number.isFinite(Number(input.limit))
        ? Math.min(Math.max(Math.trunc(Number(input.limit)), 1), 20)
        : 8;

    const items = await this.productRepository.searchCatalog({
      keywords: keywords ?? undefined,
      brand: brand ?? undefined,
      category: category ?? undefined,
      maxBudget: budget ?? undefined,
      limit,
    });

    const products = items.map((product) => this.toResultItem(product));

    return {
      query: {
        budget,
        category,
        brand,
        keywords,
      },
      count: products.length,
      products,
    };
  }

  private toResultItem(product: {
    id: string;
    name: string;
    slug: string;
    sku: string;
    description: string | null;
    price: unknown;
    salePrice: unknown;
    stock: number;
    isFeatured: boolean;
    brand: { id: string; name: string; slug: string };
    category: { id: string; name: string; slug: string };
    images: Array<{ url: string; isThumbnail: boolean; sortOrder: number }>;
  }): ProductSearchResultItem {
    const price = Number(product.price);
    const salePrice =
      product.salePrice === null || product.salePrice === undefined
        ? null
        : Number(product.salePrice);
    const effectivePrice = salePrice ?? price;
    const thumbnail =
      product.images.find((image) => image.isThumbnail) ??
      product.images[0] ??
      null;

    return {
      id: product.id,
      name: product.name,
      slug: product.slug,
      sku: product.sku,
      description: product.description
        ? product.description.slice(0, 280)
        : null,
      price,
      salePrice,
      effectivePrice,
      stock: product.stock,
      inStock: product.stock > 0,
      isFeatured: product.isFeatured,
      brand: product.brand,
      category: product.category,
      thumbnailUrl: thumbnail?.url ?? null,
    };
  }

  private normalizeText(value?: string | null): string | null {
    if (value === undefined || value === null) {
      return null;
    }
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
}
