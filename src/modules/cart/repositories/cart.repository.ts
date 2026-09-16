import { Injectable } from '@nestjs/common';
import {
  Cart,
  CartItem,
  Prisma,
  Product,
  ProductStatus,
} from '../../../generated/prisma/client';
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
  weightGrams: true,
  status: true,
  deletedAt: true,
} satisfies Prisma.ProductSelect;

export type CartProduct = Pick<
  Product,
  | 'id'
  | 'name'
  | 'slug'
  | 'sku'
  | 'price'
  | 'salePrice'
  | 'stock'
  | 'weightGrams'
  | 'status'
  | 'deletedAt'
>;

export type CartItemWithProduct = CartItem & {
  product: CartProduct;
};

export type CartWithItems = Cart & {
  items: CartItemWithProduct[];
};

const cartInclude = {
  items: {
    where: {
      product: {
        deletedAt: null,
        status: ProductStatus.ACTIVE,
      },
    },
    include: {
      product: { select: productSelect },
    },
    orderBy: { createdAt: 'asc' as const },
  },
} satisfies Prisma.CartInclude;

@Injectable()
export class CartRepository extends BaseRepository<
  Cart,
  Prisma.CartCreateInput,
  Prisma.CartUpdateInput
> {
  constructor(private readonly prisma: PrismaService) {
    super(CartRepository.name);
  }

  findById(id: string): Promise<CartWithItems | null> {
    return this.prisma.cart.findUnique({
      where: { id },
      include: cartInclude,
    });
  }

  findMany(params?: Prisma.CartFindManyArgs): Promise<Cart[]> {
    return this.prisma.cart.findMany(params);
  }

  create(data: Prisma.CartCreateInput): Promise<CartWithItems> {
    return this.prisma.cart.create({
      data,
      include: cartInclude,
    });
  }

  update(id: string, data: Prisma.CartUpdateInput): Promise<CartWithItems> {
    return this.prisma.cart.update({
      where: { id },
      data,
      include: cartInclude,
    });
  }

  delete(id: string): Promise<Cart> {
    return this.prisma.cart.delete({ where: { id } });
  }

  count(params?: Prisma.CartCountArgs): Promise<number> {
    return this.prisma.cart.count(params);
  }

  findByUserId(userId: string): Promise<CartWithItems | null> {
    return this.prisma.cart.findUnique({
      where: { userId },
      include: cartInclude,
    });
  }

  findByGuestToken(guestToken: string): Promise<CartWithItems | null> {
    return this.prisma.cart.findUnique({
      where: { guestToken },
      include: cartInclude,
    });
  }

  createGuestCart(guestToken: string): Promise<CartWithItems> {
    return this.prisma.cart.create({
      data: { guestToken },
      include: cartInclude,
    });
  }

  createUserCart(userId: string): Promise<CartWithItems> {
    return this.prisma.cart.create({
      data: {
        user: { connect: { id: userId } },
      },
      include: cartInclude,
    });
  }

  findItem(
    cartId: string,
    productId: string,
  ): Promise<CartItemWithProduct | null> {
    return this.prisma.cartItem.findUnique({
      where: {
        cartId_productId: { cartId, productId },
      },
      include: {
        product: { select: productSelect },
      },
    });
  }

  addItem(
    cartId: string,
    productId: string,
    quantity: number,
  ): Promise<CartItemWithProduct> {
    return this.prisma.cartItem.create({
      data: {
        quantity,
        cart: { connect: { id: cartId } },
        product: { connect: { id: productId } },
      },
      include: {
        product: { select: productSelect },
      },
    });
  }

  updateItemQuantity(
    cartId: string,
    productId: string,
    quantity: number,
  ): Promise<CartItemWithProduct> {
    return this.prisma.cartItem.update({
      where: {
        cartId_productId: { cartId, productId },
      },
      data: { quantity },
      include: {
        product: { select: productSelect },
      },
    });
  }

  removeItem(cartId: string, productId: string): Promise<Prisma.BatchPayload> {
    return this.prisma.cartItem.deleteMany({
      where: { cartId, productId },
    });
  }

  clearItems(cartId: string): Promise<Prisma.BatchPayload> {
    return this.prisma.cartItem.deleteMany({ where: { cartId } });
  }

  async mergeGuestIntoUser(
    userCartId: string,
    guestCartId: string,
    mergedItems: { productId: string; quantity: number }[],
  ): Promise<CartWithItems> {
    return this.prisma.$transaction(async (tx) => {
      for (const item of mergedItems) {
        await tx.cartItem.upsert({
          where: {
            cartId_productId: {
              cartId: userCartId,
              productId: item.productId,
            },
          },
          create: {
            cartId: userCartId,
            productId: item.productId,
            quantity: item.quantity,
          },
          update: {
            quantity: item.quantity,
          },
        });
      }

      await tx.cart.delete({ where: { id: guestCartId } });

      return tx.cart.findUniqueOrThrow({
        where: { id: userCartId },
        include: cartInclude,
      });
    });
  }
}
