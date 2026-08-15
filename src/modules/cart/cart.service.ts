import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import {
  Product,
  ProductStatus,
} from '../../generated/prisma/client';
import { ApiResponse } from '../../common/response/api-response.helper';
import { ProductRepository } from '../products/repositories/product.repository';
import {
  AddCartItemDto,
  CartItemResponseDto,
  CartProductSummaryDto,
  CartResponseDto,
  UpdateCartItemDto,
} from './dto/cart.dto';
import {
  CartItemWithProduct,
  CartProduct,
  CartRepository,
  CartWithItems,
} from './repositories/cart.repository';

@Injectable()
export class CartService {
  constructor(
    private readonly cartRepository: CartRepository,
    private readonly productRepository: ProductRepository,
  ) {}

  async createGuestCart() {
    const guestToken = randomUUID();
    const cart = await this.cartRepository.createGuestCart(guestToken);
    return ApiResponse.created(
      this.toCartResponse(cart),
      'Guest cart created successfully',
    );
  }

  async getGuestCart(guestToken: string) {
    const cart = await this.requireGuestCart(guestToken);
    return ApiResponse.success(
      this.toCartResponse(cart),
      'Guest cart fetched successfully',
    );
  }

  async addGuestItem(guestToken: string, dto: AddCartItemDto) {
    const cart = await this.requireGuestCart(guestToken);
    const updated = await this.addItemToCart(cart, dto);
    return ApiResponse.updated(
      this.toCartResponse(updated),
      'Item added to guest cart',
    );
  }

  async updateGuestItem(
    guestToken: string,
    productId: string,
    dto: UpdateCartItemDto,
  ) {
    const cart = await this.requireGuestCart(guestToken);
    const updated = await this.updateItemInCart(cart, productId, dto.quantity);
    return ApiResponse.updated(
      this.toCartResponse(updated),
      'Guest cart item updated',
    );
  }

  async removeGuestItem(guestToken: string, productId: string) {
    const cart = await this.requireGuestCart(guestToken);
    const result = await this.cartRepository.removeItem(cart.id, productId);
    if (result.count === 0) {
      throw new NotFoundException('Cart item not found');
    }
    const refreshed = await this.requireGuestCart(guestToken);
    return ApiResponse.updated(
      this.toCartResponse(refreshed),
      'Item removed from guest cart',
    );
  }

  async clearGuestCart(guestToken: string) {
    const cart = await this.requireGuestCart(guestToken);
    await this.cartRepository.clearItems(cart.id);
    const refreshed = await this.requireGuestCart(guestToken);
    return ApiResponse.updated(
      this.toCartResponse(refreshed),
      'Guest cart cleared successfully',
    );
  }

  async getCustomerCart(userId: string) {
    const cart = await this.getOrCreateUserCart(userId);
    return ApiResponse.success(
      this.toCartResponse(cart),
      'Cart fetched successfully',
    );
  }

  async getCartEntity(userId: string) {
    return this.getOrCreateUserCart(userId);
  }

  async getGuestCartEntity(guestToken: string) {
    return this.requireGuestCart(guestToken);
  }

  async clearCartItems(userId: string): Promise<void> {
    const cart = await this.getOrCreateUserCart(userId);
    await this.cartRepository.clearItems(cart.id);
  }

  /** Clears items and deletes the guest cart after successful checkout. */
  async consumeGuestCart(guestToken: string): Promise<void> {
    const cart = await this.cartRepository.findByGuestToken(guestToken);
    if (!cart) {
      return;
    }
    await this.cartRepository.delete(cart.id);
  }

  async addCustomerItem(userId: string, dto: AddCartItemDto) {
    const cart = await this.getOrCreateUserCart(userId);
    const updated = await this.addItemToCart(cart, dto);
    return ApiResponse.updated(
      this.toCartResponse(updated),
      'Item added to cart',
    );
  }

  async updateCustomerItem(
    userId: string,
    productId: string,
    dto: UpdateCartItemDto,
  ) {
    const cart = await this.getOrCreateUserCart(userId);
    const updated = await this.updateItemInCart(cart, productId, dto.quantity);
    return ApiResponse.updated(
      this.toCartResponse(updated),
      'Cart item updated',
    );
  }

  async removeCustomerItem(userId: string, productId: string) {
    const cart = await this.getOrCreateUserCart(userId);
    const result = await this.cartRepository.removeItem(cart.id, productId);
    if (result.count === 0) {
      throw new NotFoundException('Cart item not found');
    }
    const refreshed = await this.getOrCreateUserCart(userId);
    return ApiResponse.updated(
      this.toCartResponse(refreshed),
      'Item removed from cart',
    );
  }

  async clearCustomerCart(userId: string) {
    const cart = await this.getOrCreateUserCart(userId);
    await this.cartRepository.clearItems(cart.id);
    const refreshed = await this.getOrCreateUserCart(userId);
    return ApiResponse.updated(
      this.toCartResponse(refreshed),
      'Cart cleared successfully',
    );
  }

  /**
   * Merge guest cart into the authenticated user's cart.
   * Same products: quantities are summed and clamped to stock.
   * Guest cart is deleted after a successful merge.
   */
  async mergeGuestCart(userId: string, guestToken: string) {
    const guestCart = await this.cartRepository.findByGuestToken(guestToken);
    if (!guestCart) {
      throw new NotFoundException('Guest cart not found');
    }

    const userCart = await this.getOrCreateUserCart(userId);

    if (guestCart.id === userCart.id) {
      return ApiResponse.updated(
        this.toCartResponse(userCart),
        'Cart already merged',
      );
    }

    const quantityByProduct = new Map<string, number>();

    for (const item of userCart.items) {
      quantityByProduct.set(item.productId, item.quantity);
    }

    for (const item of guestCart.items) {
      if (
        item.product.deletedAt ||
        item.product.status !== ProductStatus.ACTIVE
      ) {
        continue;
      }

      const current = quantityByProduct.get(item.productId) ?? 0;
      const next = Math.min(
        current + item.quantity,
        Math.max(item.product.stock, 0),
      );
      if (next > 0) {
        quantityByProduct.set(item.productId, next);
      }
    }

    const mergedItems = [...quantityByProduct.entries()].map(
      ([productId, quantity]) => ({ productId, quantity }),
    );

    const merged = await this.cartRepository.mergeGuestIntoUser(
      userCart.id,
      guestCart.id,
      mergedItems,
    );

    return ApiResponse.updated(
      this.toCartResponse(merged),
      'Guest cart merged successfully',
    );
  }

  /**
   * Best-effort merge used by login/register — never fails auth if guest cart is missing.
   */
  async mergeGuestCartQuietly(
    userId: string,
    guestToken?: string | null,
  ): Promise<boolean> {
    if (!guestToken) {
      return false;
    }

    try {
      await this.mergeGuestCart(userId, guestToken);
      return true;
    } catch {
      return false;
    }
  }

  private async getOrCreateUserCart(userId: string): Promise<CartWithItems> {
    const existing = await this.cartRepository.findByUserId(userId);
    if (existing) {
      return existing;
    }
    return this.cartRepository.createUserCart(userId);
  }

  private async requireGuestCart(guestToken: string): Promise<CartWithItems> {
    const cart = await this.cartRepository.findByGuestToken(guestToken);
    if (!cart) {
      throw new NotFoundException('Guest cart not found');
    }
    return cart;
  }

  private async addItemToCart(
    cart: CartWithItems,
    dto: AddCartItemDto,
  ): Promise<CartWithItems> {
    const quantity = dto.quantity ?? 1;
    const product = await this.requirePurchasableProduct(dto.productId);
    const existing = await this.cartRepository.findItem(
      cart.id,
      dto.productId,
    );
    const nextQuantity = (existing?.quantity ?? 0) + quantity;

    this.assertQuantityWithinStock(nextQuantity, product.stock);

    if (existing) {
      await this.cartRepository.updateItemQuantity(
        cart.id,
        dto.productId,
        nextQuantity,
      );
    } else {
      await this.cartRepository.addItem(cart.id, dto.productId, nextQuantity);
    }

    return this.reloadCart(cart);
  }

  private async updateItemInCart(
    cart: CartWithItems,
    productId: string,
    quantity: number,
  ): Promise<CartWithItems> {
    const existing = await this.cartRepository.findItem(cart.id, productId);
    if (!existing) {
      throw new NotFoundException('Cart item not found');
    }

    if (quantity === 0) {
      await this.cartRepository.removeItem(cart.id, productId);
      return this.reloadCart(cart);
    }

    const product = await this.requirePurchasableProduct(productId);
    this.assertQuantityWithinStock(quantity, product.stock);

    await this.cartRepository.updateItemQuantity(cart.id, productId, quantity);
    return this.reloadCart(cart);
  }

  private async reloadCart(cart: CartWithItems): Promise<CartWithItems> {
    if (cart.userId) {
      return this.getOrCreateUserCart(cart.userId);
    }
    if (cart.guestToken) {
      return this.requireGuestCart(cart.guestToken);
    }
    const refreshed = await this.cartRepository.findById(cart.id);
    if (!refreshed) {
      throw new NotFoundException('Cart not found');
    }
    return refreshed;
  }

  private async requirePurchasableProduct(productId: string): Promise<Product> {
    const product = await this.productRepository.findById(productId);
    if (!product) {
      throw new NotFoundException('Product not found');
    }
    if (product.status !== ProductStatus.ACTIVE) {
      throw new BadRequestException('Product is not available for purchase');
    }
    if (product.stock <= 0) {
      throw new BadRequestException('Product is out of stock');
    }
    return product;
  }

  private assertQuantityWithinStock(quantity: number, stock: number): void {
    if (quantity > stock) {
      throw new BadRequestException(
        `Only ${stock} unit(s) available in stock`,
      );
    }
  }

  private unitPrice(product: CartProduct): number {
    return product.salePrice !== null
      ? Number(product.salePrice)
      : Number(product.price);
  }

  private toProductSummary(product: CartProduct): CartProductSummaryDto {
    return {
      id: product.id,
      name: product.name,
      slug: product.slug,
      sku: product.sku,
      price: Number(product.price),
      salePrice:
        product.salePrice === null ? null : Number(product.salePrice),
      stock: product.stock,
      status: product.status,
    };
  }

  private toItemResponse(item: CartItemWithProduct): CartItemResponseDto {
    const unitPrice = this.unitPrice(item.product);
    return {
      id: item.id,
      productId: item.productId,
      quantity: item.quantity,
      unitPrice,
      lineTotal: Number((unitPrice * item.quantity).toFixed(2)),
      product: this.toProductSummary(item.product),
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    };
  }

  private toCartResponse(cart: CartWithItems): CartResponseDto {
    const items = cart.items.map((item) => this.toItemResponse(item));
    const subtotal = Number(
      items.reduce((sum, item) => sum + item.lineTotal, 0).toFixed(2),
    );

    return {
      id: cart.id,
      userId: cart.userId,
      guestToken: cart.guestToken,
      items,
      itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
      subtotal,
      createdAt: cart.createdAt,
      updatedAt: cart.updatedAt,
    };
  }
}
