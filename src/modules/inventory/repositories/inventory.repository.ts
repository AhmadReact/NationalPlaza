import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import {
  Prisma,
  Product,
  StockMovement,
  StockMovementReason,
  StockMovementType,
} from '../../../generated/prisma/client';
import { BaseRepository } from '../../../common/repositories/base.repository';
import { PrismaService } from '../../../prisma/prisma.service';

export type StockActor = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
};

export type StockMovementWithRelations = StockMovement & {
  createdBy: StockActor | null;
  warehouse?: { id: string; code: string; name: string };
  product?: Pick<
    Product,
    'id' | 'name' | 'slug' | 'sku' | 'status' | 'stock' | 'lowStock'
  >;
};

export type InventoryProduct = Pick<
  Product,
  'id' | 'name' | 'slug' | 'sku' | 'status' | 'stock' | 'lowStock'
>;

const actorSelect = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
} satisfies Prisma.UserSelect;

const warehouseSelect = {
  id: true,
  code: true,
  name: true,
} satisfies Prisma.WarehouseSelect;

const productSelect = {
  id: true,
  name: true,
  slug: true,
  sku: true,
  status: true,
  stock: true,
  lowStock: true,
} satisfies Prisma.ProductSelect;

const movementInclude = {
  createdBy: { select: actorSelect },
  warehouse: { select: warehouseSelect },
} satisfies Prisma.StockMovementInclude;

const movementWithProductInclude = {
  createdBy: { select: actorSelect },
  warehouse: { select: warehouseSelect },
  product: { select: productSelect },
} satisfies Prisma.StockMovementInclude;

@Injectable()
export class InventoryRepository extends BaseRepository<
  StockMovement,
  Prisma.StockMovementCreateInput,
  Prisma.StockMovementUpdateInput
> {
  constructor(private readonly prisma: PrismaService) {
    super(InventoryRepository.name);
  }

  findById(id: string): Promise<StockMovementWithRelations | null> {
    return this.prisma.stockMovement.findUnique({
      where: { id },
      include: movementWithProductInclude,
    }) as Promise<StockMovementWithRelations | null>;
  }

  findMany(
    params?: Prisma.StockMovementFindManyArgs,
  ): Promise<StockMovement[]> {
    return this.prisma.stockMovement.findMany(params);
  }

  create(
    data: Prisma.StockMovementCreateInput,
  ): Promise<StockMovementWithRelations> {
    return this.prisma.stockMovement.create({
      data,
      include: movementInclude,
    }) as Promise<StockMovementWithRelations>;
  }

  update(
    id: string,
    data: Prisma.StockMovementUpdateInput,
  ): Promise<StockMovement> {
    return this.prisma.stockMovement.update({ where: { id }, data });
  }

  delete(id: string): Promise<StockMovement> {
    return this.prisma.stockMovement.delete({ where: { id } });
  }

  count(params?: Prisma.StockMovementCountArgs): Promise<number> {
    return this.prisma.stockMovement.count(params);
  }

  findProduct(productId: string): Promise<InventoryProduct | null> {
    return this.prisma.product.findFirst({
      where: { id: productId, deletedAt: null },
      select: productSelect,
    });
  }

  async adjustStock(params: {
    productId: string;
    warehouseId?: string;
    type: StockMovementType;
    quantity: number;
    reason: StockMovementReason;
    notes?: string | null;
    createdById?: string | null;
    referenceType?: string | null;
    referenceId?: string | null;
  }): Promise<{
    product: InventoryProduct;
    movement: StockMovementWithRelations;
    warehouseStock: number;
  }> {
    const {
      productId,
      type,
      quantity,
      reason,
      notes,
      createdById,
      referenceType,
      referenceId,
    } = params;

    return this.prisma.$transaction(async (tx) => {
      const warehouse = await this.resolveWarehouseTx(tx, params.warehouseId);

      const product = await tx.product.findFirst({
        where: { id: productId, deletedAt: null },
        select: productSelect,
      });

      if (!product) {
        throw new Error('PRODUCT_NOT_FOUND');
      }

      const existingStock = await tx.warehouseStock.findUnique({
        where: {
          warehouseId_productId: {
            warehouseId: warehouse.id,
            productId,
          },
        },
      });

      const previousWarehouseStock = existingStock?.quantity ?? 0;
      const newWarehouseStock =
        type === StockMovementType.INCREASE
          ? previousWarehouseStock + quantity
          : previousWarehouseStock - quantity;

      if (newWarehouseStock < 0) {
        throw new Error('INSUFFICIENT_STOCK');
      }

      await tx.warehouseStock.upsert({
        where: {
          warehouseId_productId: {
            warehouseId: warehouse.id,
            productId,
          },
        },
        create: {
          warehouseId: warehouse.id,
          productId,
          quantity: newWarehouseStock,
        },
        update: { quantity: newWarehouseStock },
      });

      const aggregate = await this.syncProductStockTx(tx, productId);

      const movement = await tx.stockMovement.create({
        data: {
          type,
          reason,
          quantity,
          previousStock: previousWarehouseStock,
          newStock: newWarehouseStock,
          notes: notes ?? null,
          referenceType: referenceType ?? null,
          referenceId: referenceId ?? null,
          product: { connect: { id: productId } },
          warehouse: { connect: { id: warehouse.id } },
          ...(createdById
            ? { createdBy: { connect: { id: createdById } } }
            : {}),
        },
        include: movementInclude,
      });

      return {
        product: { ...product, stock: aggregate },
        movement: movement as StockMovementWithRelations,
        warehouseStock: newWarehouseStock,
      };
    });
  }

  async transferStock(params: {
    productId: string;
    fromWarehouseId: string;
    toWarehouseId: string;
    quantity: number;
    notes?: string | null;
    createdById?: string | null;
  }): Promise<{
    product: InventoryProduct;
    fromMovement: StockMovementWithRelations;
    toMovement: StockMovementWithRelations;
  }> {
    const {
      productId,
      fromWarehouseId,
      toWarehouseId,
      quantity,
      notes,
      createdById,
    } = params;

    if (fromWarehouseId === toWarehouseId) {
      throw new Error('SAME_WAREHOUSE');
    }

    return this.prisma.$transaction(async (tx) => {
      const product = await tx.product.findFirst({
        where: { id: productId, deletedAt: null },
        select: productSelect,
      });
      if (!product) {
        throw new Error('PRODUCT_NOT_FOUND');
      }

      const fromWarehouse = await this.requireActiveWarehouseTx(
        tx,
        fromWarehouseId,
      );
      const toWarehouse = await this.requireActiveWarehouseTx(
        tx,
        toWarehouseId,
      );

      const transferId = randomUUID();

      const fromStock = await tx.warehouseStock.findUnique({
        where: {
          warehouseId_productId: {
            warehouseId: fromWarehouse.id,
            productId,
          },
        },
      });
      const previousFrom = fromStock?.quantity ?? 0;
      const newFrom = previousFrom - quantity;
      if (newFrom < 0) {
        throw new Error('INSUFFICIENT_STOCK');
      }

      await tx.warehouseStock.upsert({
        where: {
          warehouseId_productId: {
            warehouseId: fromWarehouse.id,
            productId,
          },
        },
        create: {
          warehouseId: fromWarehouse.id,
          productId,
          quantity: newFrom,
        },
        update: { quantity: newFrom },
      });

      const toStock = await tx.warehouseStock.findUnique({
        where: {
          warehouseId_productId: {
            warehouseId: toWarehouse.id,
            productId,
          },
        },
      });
      const previousTo = toStock?.quantity ?? 0;
      const newTo = previousTo + quantity;

      await tx.warehouseStock.upsert({
        where: {
          warehouseId_productId: {
            warehouseId: toWarehouse.id,
            productId,
          },
        },
        create: {
          warehouseId: toWarehouse.id,
          productId,
          quantity: newTo,
        },
        update: { quantity: newTo },
      });

      const aggregate = await this.syncProductStockTx(tx, productId);
      const noteText =
        notes?.trim() ||
        `Transfer ${fromWarehouse.code} → ${toWarehouse.code}`;

      const fromMovement = await tx.stockMovement.create({
        data: {
          type: StockMovementType.DECREASE,
          reason: StockMovementReason.TRANSFER,
          quantity,
          previousStock: previousFrom,
          newStock: newFrom,
          notes: noteText,
          referenceType: 'TRANSFER',
          referenceId: transferId,
          product: { connect: { id: productId } },
          warehouse: { connect: { id: fromWarehouse.id } },
          ...(createdById
            ? { createdBy: { connect: { id: createdById } } }
            : {}),
        },
        include: movementInclude,
      });

      const toMovement = await tx.stockMovement.create({
        data: {
          type: StockMovementType.INCREASE,
          reason: StockMovementReason.TRANSFER,
          quantity,
          previousStock: previousTo,
          newStock: newTo,
          notes: noteText,
          referenceType: 'TRANSFER',
          referenceId: transferId,
          product: { connect: { id: productId } },
          warehouse: { connect: { id: toWarehouse.id } },
          ...(createdById
            ? { createdBy: { connect: { id: createdById } } }
            : {}),
        },
        include: movementInclude,
      });

      return {
        product: { ...product, stock: aggregate },
        fromMovement: fromMovement as StockMovementWithRelations,
        toMovement: toMovement as StockMovementWithRelations,
      };
    });
  }

  private async resolveWarehouseTx(
    tx: Prisma.TransactionClient,
    warehouseId?: string,
  ) {
    if (warehouseId) {
      return this.requireActiveWarehouseTx(tx, warehouseId);
    }

    const warehouse = await tx.warehouse.findFirst({
      where: { isDefault: true, isActive: true, deletedAt: null },
      select: warehouseSelect,
    });
    if (!warehouse) {
      throw new Error('NO_DEFAULT_WAREHOUSE');
    }
    return warehouse;
  }

  private async requireActiveWarehouseTx(
    tx: Prisma.TransactionClient,
    warehouseId: string,
  ) {
    const warehouse = await tx.warehouse.findFirst({
      where: { id: warehouseId, deletedAt: null, isActive: true },
      select: warehouseSelect,
    });
    if (!warehouse) {
      throw new Error('WAREHOUSE_NOT_FOUND');
    }
    return warehouse;
  }

  private async syncProductStockTx(
    tx: Prisma.TransactionClient,
    productId: string,
  ): Promise<number> {
    const aggregate = await tx.warehouseStock.aggregate({
      where: { productId },
      _sum: { quantity: true },
    });
    const total = aggregate._sum.quantity ?? 0;
    await tx.product.update({
      where: { id: productId },
      data: { stock: total },
    });
    return total;
  }

  async updateLowStockThreshold(
    productId: string,
    lowStock: number,
  ): Promise<InventoryProduct> {
    return this.prisma.product.update({
      where: { id: productId },
      data: { lowStock },
      select: productSelect,
    });
  }

  async findHistory(params: {
    page: number;
    limit: number;
    productId?: string;
    warehouseId?: string;
    type?: StockMovementType;
    reason?: StockMovementReason;
  }): Promise<{ items: StockMovementWithRelations[]; total: number }> {
    const { page, limit, productId, warehouseId, type, reason } = params;

    const where: Prisma.StockMovementWhereInput = {
      ...(productId ? { productId } : {}),
      ...(warehouseId ? { warehouseId } : {}),
      ...(type ? { type } : {}),
      ...(reason ? { reason } : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.stockMovement.findMany({
        where,
        include: movementWithProductInclude,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.stockMovement.count({ where }),
    ]);

    return { items: items as StockMovementWithRelations[], total };
  }

  async findLowStock(params: {
    page: number;
    limit: number;
    search?: string;
  }): Promise<{ items: InventoryProduct[]; total: number }> {
    const { page, limit, search } = params;

    const lowStockRows = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT id FROM products
      WHERE deleted_at IS NULL
        AND stock <= low_stock
        ${
          search
            ? Prisma.sql`AND (
                name ILIKE ${`%${search}%`}
                OR slug ILIKE ${`%${search}%`}
                OR sku ILIKE ${`%${search}%`}
              )`
            : Prisma.empty
        }
      ORDER BY stock ASC, name ASC
      LIMIT ${limit}
      OFFSET ${(page - 1) * limit}
    `;

    const countRows = await this.prisma.$queryRaw<{ count: bigint }[]>`
      SELECT COUNT(*)::bigint AS count FROM products
      WHERE deleted_at IS NULL
        AND stock <= low_stock
        ${
          search
            ? Prisma.sql`AND (
                name ILIKE ${`%${search}%`}
                OR slug ILIKE ${`%${search}%`}
                OR sku ILIKE ${`%${search}%`}
              )`
            : Prisma.empty
        }
    `;

    const total = Number(countRows[0]?.count ?? 0);
    if (lowStockRows.length === 0) {
      return { items: [], total };
    }

    const items = await this.prisma.product.findMany({
      where: {
        id: { in: lowStockRows.map((row) => row.id) },
        deletedAt: null,
      },
      select: productSelect,
    });

    const orderMap = new Map(
      lowStockRows.map((row, index) => [row.id, index]),
    );
    items.sort(
      (a, b) => (orderMap.get(a.id) ?? 0) - (orderMap.get(b.id) ?? 0),
    );

    return { items, total };
  }

  async getLowStockSummary(): Promise<{
    totalLowStockProducts: number;
    outOfStockProducts: number;
  }> {
    const [lowStockRows, outOfStockRows] = await this.prisma.$transaction([
      this.prisma.$queryRaw<{ count: bigint }[]>`
        SELECT COUNT(*)::bigint AS count FROM products
        WHERE deleted_at IS NULL AND stock <= low_stock
      `,
      this.prisma.product.count({
        where: { deletedAt: null, stock: 0 },
      }),
    ]);

    return {
      totalLowStockProducts: Number(lowStockRows[0]?.count ?? 0),
      outOfStockProducts: outOfStockRows,
    };
  }

  /** Used inside order transactions to keep stock history complete. */
  async createMovementInTransaction(
    tx: Prisma.TransactionClient,
    data: {
      productId: string;
      warehouseId: string;
      type: StockMovementType;
      reason: StockMovementReason;
      quantity: number;
      previousStock: number;
      newStock: number;
      notes?: string | null;
      referenceType?: string | null;
      referenceId?: string | null;
      createdById?: string | null;
    },
  ): Promise<void> {
    await tx.stockMovement.create({
      data: {
        type: data.type,
        reason: data.reason,
        quantity: data.quantity,
        previousStock: data.previousStock,
        newStock: data.newStock,
        notes: data.notes ?? null,
        referenceType: data.referenceType ?? null,
        referenceId: data.referenceId ?? null,
        product: { connect: { id: data.productId } },
        warehouse: { connect: { id: data.warehouseId } },
        ...(data.createdById
          ? { createdBy: { connect: { id: data.createdById } } }
          : {}),
      },
    });
  }
}
