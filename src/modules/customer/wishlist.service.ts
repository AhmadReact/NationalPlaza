import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ApiResponse } from '../../common/response/api-response.helper';
import { ProductRepository } from '../products/repositories/product.repository';
import {
  ProductSummaryDto,
  WishlistItemResponseDto,
} from './dto/product-summary.dto';
import {
  WishlistItemWithProduct,
  WishlistProduct,
  WishlistRepository,
} from './repositories/wishlist.repository';

@Injectable()
export class WishlistService {
  constructor(
    private readonly wishlistRepository: WishlistRepository,
    private readonly productRepository: ProductRepository,
  ) {}

  async findAll(userId: string) {
    const items = await this.wishlistRepository.findAllForUser(userId);
    return ApiResponse.success(
      items.map((item) => this.toResponse(item)),
      'Wishlist fetched successfully',
    );
  }

  async findOne(userId: string, productId: string) {
    const item = await this.wishlistRepository.findByUserAndProduct(
      userId,
      productId,
    );
    if (!item || item.product.deletedAt) {
      throw new NotFoundException('Wishlist item not found');
    }

    return ApiResponse.success(
      this.toResponse(item),
      'Wishlist item fetched successfully',
    );
  }

  async create(userId: string, productId: string) {
    await this.requireActiveProduct(productId);

    const existing = await this.wishlistRepository.findByUserAndProduct(
      userId,
      productId,
    );
    if (existing) {
      throw new ConflictException('Product is already in wishlist');
    }

    const item = await this.wishlistRepository.add(userId, productId);

    return ApiResponse.created(
      this.toResponse(item),
      'Product added to wishlist',
    );
  }

  /**
   * Idempotent update: add when missing, remove when present.
   */
  async toggle(userId: string, productId: string) {
    await this.requireActiveProduct(productId);

    const existing = await this.wishlistRepository.findByUserAndProduct(
      userId,
      productId,
    );

    if (existing) {
      await this.wishlistRepository.removeForUser(userId, productId);
      return ApiResponse.updated(
        {
          productId,
          inWishlist: false,
          item: null,
        },
        'Product removed from wishlist',
      );
    }

    const item = await this.wishlistRepository.add(userId, productId);
    return ApiResponse.updated(
      {
        productId,
        inWishlist: true,
        item: this.toResponse(item),
      },
      'Product added to wishlist',
    );
  }

  async remove(userId: string, productId: string) {
    const result = await this.wishlistRepository.removeForUser(
      userId,
      productId,
    );
    if (result.count === 0) {
      throw new NotFoundException('Wishlist item not found');
    }

    return ApiResponse.deleted('Product removed from wishlist');
  }

  async clear(userId: string) {
    await this.wishlistRepository.clearForUser(userId);
    return ApiResponse.deleted('Wishlist cleared successfully');
  }

  private async requireActiveProduct(productId: string): Promise<void> {
    const product = await this.productRepository.findById(productId);
    if (!product) {
      throw new NotFoundException('Product not found');
    }
  }

  private toProductSummary(product: WishlistProduct): ProductSummaryDto {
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

  private toResponse(item: WishlistItemWithProduct): WishlistItemResponseDto {
    return {
      id: item.id,
      productId: item.productId,
      product: this.toProductSummary(item.product),
      createdAt: item.createdAt,
    };
  }
}
