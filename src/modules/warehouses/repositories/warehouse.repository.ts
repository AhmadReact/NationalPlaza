import { Injectable } from '@nestjs/common';
import { Prisma, Warehouse, WarehouseStock } from '../../../generated/prisma/client';
import { BaseRepository } from '../../../common/repositories/base.repository';
import { softDeletedSlug } from '../../../common/utils/slug.util';
import { PrismaService } from '../../../prisma/prisma.service';

export type WarehouseWithStats = Warehouse & {
  totalUnits?: number;
  productCount?: number;
};

export type WarehouseStockRow = WarehouseStock & {
  product: {
    id: string;
    name: string;
    sku: string;
    stock: number;
    lowStock: number;
  };
};

const notDeleted: Prisma.WarehouseWhereInput = { deletedAt: null };

@Injectable()
export class WarehouseRepository extends BaseRepository<
  Warehouse,
  Prisma.WarehouseCreateInput,
  Prisma.WarehouseUpdateInput
> {
  constructor(private readonly prisma: PrismaService) {
    super(WarehouseRepository.name);
  }

  findById(id: string): Promise<Warehouse | null> {
    return this.prisma.warehouse.findFirst({
      where: { id, ...notDeleted },
    });
  }

  findByCode(code: string): Promise<Warehouse | null> {
    return this.prisma.warehouse.findFirst({
      where: { code: code.toUpperCase(), ...notDeleted },
    });
  }

  findDefault(): Promise<Warehouse | null> {
    return this.prisma.warehouse.findFirst({
      where: { isDefault: true, isActive: true, ...notDeleted },
    });
  }

  findMany(params?: Prisma.WarehouseFindManyArgs): Promise<Warehouse[]> {
    return this.prisma.warehouse.findMany(params);
  }

  async findAll(activeOnly = false): Promise<WarehouseWithStats[]> {
    const warehouses = await this.prisma.warehouse.findMany({
      where: {
        ...notDeleted,
        ...(activeOnly ? { isActive: true } : {}),
      },
      orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
    });

    if (warehouses.length === 0) {
      return [];
    }

    const stats = await this.prisma.warehouseStock.groupBy({
      by: ['warehouseId'],
      where: {
        warehouseId: { in: warehouses.map((w) => w.id) },
        quantity: { gt: 0 },
      },
      _sum: { quantity: true },
      _count: { productId: true },
    });

    const statsMap = new Map(
      stats.map((row) => [
        row.warehouseId,
        {
          totalUnits: row._sum.quantity ?? 0,
          productCount: row._count.productId,
        },
      ]),
    );

    return warehouses.map((warehouse) => ({
      ...warehouse,
      totalUnits: statsMap.get(warehouse.id)?.totalUnits ?? 0,
      productCount: statsMap.get(warehouse.id)?.productCount ?? 0,
    }));
  }

  create(data: Prisma.WarehouseCreateInput): Promise<Warehouse> {
    return this.prisma.warehouse.create({ data });
  }

  update(id: string, data: Prisma.WarehouseUpdateInput): Promise<Warehouse> {
    return this.prisma.warehouse.update({ where: { id }, data });
  }

  async softDelete(id: string): Promise<Warehouse> {
    const existing = await this.findById(id);
    if (!existing) {
      throw new Error('WAREHOUSE_NOT_FOUND');
    }

    return this.prisma.warehouse.update({
      where: { id },
      data: {
        deletedAt: new Date(),
        isActive: false,
        isDefault: false,
        code: softDeletedSlug(existing.code, id),
      },
    });
  }

  delete(id: string): Promise<Warehouse> {
    return this.softDelete(id);
  }

  count(params?: Prisma.WarehouseCountArgs): Promise<number> {
    return this.prisma.warehouse.count(params);
  }

  async setDefault(id: string): Promise<Warehouse> {
    return this.prisma.$transaction(async (tx) => {
      await tx.warehouse.updateMany({
        where: { isDefault: true, deletedAt: null },
        data: { isDefault: false },
      });

      return tx.warehouse.update({
        where: { id },
        data: { isDefault: true, isActive: true },
      });
    });
  }

  async createWithDefaultFlag(
    data: Prisma.WarehouseCreateInput,
    makeDefault: boolean,
  ): Promise<Warehouse> {
    return this.prisma.$transaction(async (tx) => {
      if (makeDefault) {
        await tx.warehouse.updateMany({
          where: { isDefault: true, deletedAt: null },
          data: { isDefault: false },
        });
      }

      return tx.warehouse.create({
        data: {
          ...data,
          isDefault: makeDefault,
        },
      });
    });
  }

  async hasStock(warehouseId: string): Promise<boolean> {
    const count = await this.prisma.warehouseStock.count({
      where: { warehouseId, quantity: { gt: 0 } },
    });
    return count > 0;
  }

  async listStock(
    warehouseId: string,
  ): Promise<WarehouseStockRow[]> {
    return this.prisma.warehouseStock.findMany({
      where: { warehouseId, quantity: { gt: 0 } },
      include: {
        product: {
          select: {
            id: true,
            name: true,
            sku: true,
            stock: true,
            lowStock: true,
          },
        },
      },
      orderBy: { quantity: 'desc' },
    }) as Promise<WarehouseStockRow[]>;
  }

  async listProductStock(
    productId: string,
  ): Promise<
    Array<
      WarehouseStock & {
        warehouse: Pick<Warehouse, 'id' | 'code' | 'name' | 'isDefault' | 'isActive'>;
      }
    >
  > {
    return this.prisma.warehouseStock.findMany({
      where: {
        productId,
        warehouse: { deletedAt: null, isActive: true },
      },
      include: {
        warehouse: {
          select: {
            id: true,
            code: true,
            name: true,
            isDefault: true,
            isActive: true,
          },
        },
      },
      orderBy: [
        { warehouse: { isDefault: 'desc' } },
        { warehouse: { name: 'asc' } },
      ],
    });
  }

  countActive(): Promise<number> {
    return this.prisma.warehouse.count({
      where: { ...notDeleted, isActive: true },
    });
  }
}
