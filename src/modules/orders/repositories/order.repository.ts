import { Injectable } from '@nestjs/common';
import {
  Order,
  OrderItem,
  OrderStatus,
  Prisma,
  StockMovementReason,
  StockMovementType,
} from '../../../generated/prisma/client';
import { BaseRepository } from '../../../common/repositories/base.repository';
import { PrismaService } from '../../../prisma/prisma.service';
import { STOCK_RESTORE_STATUSES } from '../order-status';

export type OrderWithItems = Order & {
  items: OrderItem[];
};

export type OrderShippingFields = {
  courier?: string | null;
  trackingNumber?: string | null;
  trackingUrl?: string | null;
};

export type OrderAmountFields = {
  shippingAmount: number;
  total: number;
};

const orderInclude = {
  items: {
    orderBy: { createdAt: 'asc' as const },
  },
} satisfies Prisma.OrderInclude;

@Injectable()
export class OrderRepository extends BaseRepository<
  Order,
  Prisma.OrderCreateInput,
  Prisma.OrderUpdateInput
> {
  constructor(private readonly prisma: PrismaService) {
    super(OrderRepository.name);
  }

  findById(id: string): Promise<OrderWithItems | null> {
    return this.prisma.order.findUnique({
      where: { id },
      include: orderInclude,
    });
  }

  findByIdForUser(id: string, userId: string): Promise<OrderWithItems | null> {
    return this.prisma.order.findFirst({
      where: { id, userId },
      include: orderInclude,
    });
  }

  findGuestById(id: string): Promise<OrderWithItems | null> {
    return this.prisma.order.findFirst({
      where: { id, userId: null },
      include: orderInclude,
    });
  }

  findGuestByOrderNumberAndEmail(
    orderNumber: string,
    email: string,
  ): Promise<OrderWithItems | null> {
    return this.prisma.order.findFirst({
      where: {
        userId: null,
        orderNumber: { equals: orderNumber, mode: 'insensitive' },
        guestEmail: { equals: email, mode: 'insensitive' },
      },
      include: orderInclude,
    });
  }

  findMany(params?: Prisma.OrderFindManyArgs): Promise<Order[]> {
    return this.prisma.order.findMany(params);
  }

  findAllForUser(userId: string): Promise<OrderWithItems[]> {
    return this.prisma.order.findMany({
      where: { userId },
      include: orderInclude,
      orderBy: { createdAt: 'desc' },
    });
  }

  findAllForUserAdmin(): Promise<OrderWithItems[]> {
    return this.prisma.order.findMany({
      include: orderInclude,
      orderBy: { createdAt: 'desc' },
    });
  }

  async findPaginated(params: {
    page: number;
    limit: number;
    userId?: string;
    status?: OrderStatus;
    search?: string;
  }): Promise<{ items: OrderWithItems[]; total: number }> {
    const { page, limit, userId, status, search } = params;

    const where: Prisma.OrderWhereInput = {
      ...(userId ? { userId } : {}),
      ...(status ? { status } : {}),
      ...(search
        ? {
            orderNumber: { contains: search, mode: 'insensitive' },
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        include: orderInclude,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.order.count({ where }),
    ]);

    return { items, total };
  }

  create(data: Prisma.OrderCreateInput): Promise<OrderWithItems> {
    return this.prisma.order.create({
      data,
      include: orderInclude,
    });
  }

  update(id: string, data: Prisma.OrderUpdateInput): Promise<OrderWithItems> {
    return this.prisma.order.update({
      where: { id },
      data,
      include: orderInclude,
    });
  }

  delete(id: string): Promise<Order> {
    return this.prisma.order.delete({ where: { id } });
  }

  count(params?: Prisma.OrderCountArgs): Promise<number> {
    return this.prisma.order.count(params);
  }

  async createOrderWithItems(params: {
    order: Prisma.OrderCreateInput;
    items: {
      productId: string;
      productName: string;
      sku: string;
      unitPrice: number;
      quantity: number;
      lineTotal: number;
    }[];
    stockUpdates: { productId: string; quantity: number }[];
    couponId?: string;
    discountAmount?: number;
    /** Present for authenticated checkout; omitted for guest */
    userId?: string;
  }): Promise<OrderWithItems> {
    const { order, items, stockUpdates, couponId, discountAmount, userId } =
      params;

    return this.prisma.$transaction(async (tx) => {
      const defaultWarehouse = await tx.warehouse.findFirst({
        where: { isDefault: true, isActive: true, deletedAt: null },
        select: { id: true },
      });
      if (!defaultWarehouse) {
        throw new Error('NO_DEFAULT_WAREHOUSE');
      }

      const deducted: Array<{
        productId: string;
        warehouseId: string;
        quantity: number;
        previousStock: number;
        newStock: number;
      }> = [];

      for (const update of stockUpdates) {
        const lines = await this.deductProductStockTx(
          tx,
          update.productId,
          update.quantity,
          defaultWarehouse.id,
        );
        deducted.push(...lines);
      }

      const created = await tx.order.create({
        data: {
          ...order,
          items: {
            create: items.map((item) => ({
              productId: item.productId,
              productName: item.productName,
              sku: item.sku,
              unitPrice: new Prisma.Decimal(item.unitPrice),
              quantity: item.quantity,
              lineTotal: new Prisma.Decimal(item.lineTotal),
            })),
          },
        },
        include: orderInclude,
      });

      for (const entry of deducted) {
        await tx.stockMovement.create({
          data: {
            type: StockMovementType.DECREASE,
            reason: StockMovementReason.SALE,
            quantity: entry.quantity,
            previousStock: entry.previousStock,
            newStock: entry.newStock,
            referenceType: 'ORDER',
            referenceId: created.id,
            notes: `Order ${created.orderNumber}`,
            product: { connect: { id: entry.productId } },
            warehouse: { connect: { id: entry.warehouseId } },
            ...(userId ? { createdBy: { connect: { id: userId } } } : {}),
          },
        });
      }

      if (couponId && discountAmount !== undefined && discountAmount > 0) {
        await tx.coupon.update({
          where: { id: couponId },
          data: { usedCount: { increment: 1 } },
        });
        await tx.couponRedemption.create({
          data: {
            amount: new Prisma.Decimal(discountAmount),
            coupon: { connect: { id: couponId } },
            order: { connect: { id: created.id } },
            ...(userId ? { user: { connect: { id: userId } } } : {}),
          },
        });
      }

      return created;
    });
  }

  async updateStatus(
    id: string,
    status: OrderStatus,
    options?: {
      restoreStock?: boolean;
      shipping?: OrderShippingFields;
      amounts?: OrderAmountFields;
    },
  ): Promise<OrderWithItems> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.order.findUnique({
        where: { id },
        include: orderInclude,
      });

      if (!existing) {
        throw new Error('ORDER_NOT_FOUND');
      }

      const shouldRestore =
        options?.restoreStock &&
        STOCK_RESTORE_STATUSES.includes(status) &&
        !STOCK_RESTORE_STATUSES.includes(existing.status);

      if (shouldRestore) {
        const defaultWarehouse = await tx.warehouse.findFirst({
          where: { isDefault: true, isActive: true, deletedAt: null },
          select: { id: true },
        });
        if (!defaultWarehouse) {
          throw new Error('NO_DEFAULT_WAREHOUSE');
        }

        for (const item of existing.items) {
          if (!item.productId) {
            continue;
          }

          const warehouseStock = await tx.warehouseStock.findUnique({
            where: {
              warehouseId_productId: {
                warehouseId: defaultWarehouse.id,
                productId: item.productId,
              },
            },
          });

          const previousStock = warehouseStock?.quantity ?? 0;
          const newStock = previousStock + item.quantity;

          await tx.warehouseStock.upsert({
            where: {
              warehouseId_productId: {
                warehouseId: defaultWarehouse.id,
                productId: item.productId,
              },
            },
            create: {
              warehouseId: defaultWarehouse.id,
              productId: item.productId,
              quantity: newStock,
            },
            update: { quantity: newStock },
          });

          const aggregate = await tx.warehouseStock.aggregate({
            where: { productId: item.productId },
            _sum: { quantity: true },
          });

          await tx.product.update({
            where: { id: item.productId },
            data: { stock: aggregate._sum.quantity ?? 0 },
          });

          await tx.stockMovement.create({
            data: {
              type: StockMovementType.INCREASE,
              reason: StockMovementReason.RETURN,
              quantity: item.quantity,
              previousStock,
              newStock,
              referenceType: 'ORDER',
              referenceId: id,
              notes: `Stock restored (${status}) for order ${existing.orderNumber}`,
              product: { connect: { id: item.productId } },
              warehouse: { connect: { id: defaultWarehouse.id } },
            },
          });
        }
      }

      return tx.order.update({
        where: { id },
        data: {
          status,
          ...(options?.shipping?.courier !== undefined
            ? { courier: options.shipping.courier }
            : {}),
          ...(options?.shipping?.trackingNumber !== undefined
            ? { trackingNumber: options.shipping.trackingNumber }
            : {}),
          ...(options?.shipping?.trackingUrl !== undefined
            ? { trackingUrl: options.shipping.trackingUrl }
            : {}),
          ...(options?.amounts
            ? {
                shippingAmount: new Prisma.Decimal(
                  options.amounts.shippingAmount,
                ),
                deliveryMethodPrice: new Prisma.Decimal(
                  options.amounts.shippingAmount,
                ),
                total: new Prisma.Decimal(options.amounts.total),
              }
            : {}),
        },
        include: orderInclude,
      });
    });
  }

  /**
   * Deducts sale qty from warehouses. Prefer default warehouse, then others.
   * Heals orphaned product.stock (set via product API without warehouse rows).
   */
  private async deductProductStockTx(
    tx: Prisma.TransactionClient,
    productId: string,
    quantity: number,
    defaultWarehouseId: string,
  ): Promise<
    Array<{
      productId: string;
      warehouseId: string;
      quantity: number;
      previousStock: number;
      newStock: number;
    }>
  > {
    const product = await tx.product.findFirst({
      where: { id: productId, deletedAt: null },
    });
    if (!product || product.stock < quantity) {
      throw new Error(`INSUFFICIENT_STOCK:${productId}`);
    }

    const aggregate = await tx.warehouseStock.aggregate({
      where: { productId },
      _sum: { quantity: true },
    });
    const warehouseTotal = aggregate._sum.quantity ?? 0;

    // Product.stock can lag warehouse rows when stock was set on the product
    // directly (create/update) after warehouses were introduced.
    if (warehouseTotal < product.stock) {
      const missing = product.stock - warehouseTotal;
      const existing = await tx.warehouseStock.findUnique({
        where: {
          warehouseId_productId: {
            warehouseId: defaultWarehouseId,
            productId,
          },
        },
      });
      await tx.warehouseStock.upsert({
        where: {
          warehouseId_productId: {
            warehouseId: defaultWarehouseId,
            productId,
          },
        },
        create: {
          warehouseId: defaultWarehouseId,
          productId,
          quantity: missing,
        },
        update: { quantity: (existing?.quantity ?? 0) + missing },
      });
    }

    const stocks = await tx.warehouseStock.findMany({
      where: { productId, quantity: { gt: 0 } },
    });
    stocks.sort((a, b) => {
      if (a.warehouseId === defaultWarehouseId) return -1;
      if (b.warehouseId === defaultWarehouseId) return 1;
      return b.quantity - a.quantity;
    });

    let remaining = quantity;
    const deducted: Array<{
      productId: string;
      warehouseId: string;
      quantity: number;
      previousStock: number;
      newStock: number;
    }> = [];

    for (const row of stocks) {
      if (remaining <= 0) break;
      const take = Math.min(row.quantity, remaining);
      const newStock = row.quantity - take;
      await tx.warehouseStock.update({
        where: { id: row.id },
        data: { quantity: newStock },
      });
      deducted.push({
        productId,
        warehouseId: row.warehouseId,
        quantity: take,
        previousStock: row.quantity,
        newStock,
      });
      remaining -= take;
    }

    if (remaining > 0) {
      throw new Error(`INSUFFICIENT_STOCK:${productId}`);
    }

    const nextAggregate = await tx.warehouseStock.aggregate({
      where: { productId },
      _sum: { quantity: true },
    });
    await tx.product.update({
      where: { id: productId },
      data: { stock: nextAggregate._sum.quantity ?? 0 },
    });

    return deducted;
  }
}
