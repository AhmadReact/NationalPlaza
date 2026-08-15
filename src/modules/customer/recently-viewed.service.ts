import { Injectable, NotFoundException } from '@nestjs/common';
import { ApiResponse } from '../../common/response/api-response.helper';
import { ProductRepository } from '../products/repositories/product.repository';
import {
  ProductSummaryDto,
  RecentlyViewedItemResponseDto,
} from './dto/product-summary.dto';
import {
  RecentlyViewedProduct,
  RecentlyViewedRepository,
  RecentlyViewedWithProduct,
} from './repositories/recently-viewed.repository';

@Injectable()
export class RecentlyViewedService {
  constructor(
    private readonly recentlyViewedRepository: RecentlyViewedRepository,
    private readonly productRepository: ProductRepository,
  ) {}

  async findAll(userId: string) {
    const items = await this.recentlyViewedRepository.findAllForUser(userId);
    return ApiResponse.success(
      items.map((item) => this.toResponse(item)),
      'Recently viewed products fetched successfully',
    );
  }

  async track(userId: string, productId: string) {
    await this.requireActiveProduct(productId);
    const item = await this.recentlyViewedRepository.track(userId, productId);

    return ApiResponse.success(
      this.toResponse(item),
      'Product view tracked successfully',
    );
  }

  async remove(userId: string, productId: string) {
    const result = await this.recentlyViewedRepository.removeForUser(
      userId,
      productId,
    );
    if (result.count === 0) {
      throw new NotFoundException('Recently viewed item not found');
    }

    return ApiResponse.deleted('Recently viewed item removed successfully');
  }

  async clear(userId: string) {
    await this.recentlyViewedRepository.clearForUser(userId);
    return ApiResponse.deleted('Recently viewed history cleared successfully');
  }

  private async requireActiveProduct(productId: string): Promise<void> {
    const product = await this.productRepository.findById(productId);
    if (!product) {
      throw new NotFoundException('Product not found');
    }
  }

  private toProductSummary(product: RecentlyViewedProduct): ProductSummaryDto {
    return {
      id: product.id,
      name: product.name,
      slug: product.slug,
      sku: product.sku,
      price: Number(product.price),
      salePrice:
        product.salePrice === null ? null : Number(product.salePrice),
      stock: product.stock,
      isFeatured: product.isFeatured,
      status: product.status,
    };
  }

  private toResponse(
    item: RecentlyViewedWithProduct,
  ): RecentlyViewedItemResponseDto {
    return {
      id: item.id,
      productId: item.productId,
      product: this.toProductSummary(item.product),
      viewedAt: item.viewedAt,
    };
  }
}
