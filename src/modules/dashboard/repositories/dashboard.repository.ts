import { Injectable } from '@nestjs/common';
import {
  OrderStatus,
  Prisma,
} from '../../../generated/prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';

/** Orders counted toward revenue (paid through delivered). */
const REVENUE_STATUS_SQL = Prisma.raw(
  `('PAID', 'PACKED', 'SHIPPED', 'DELIVERED')`,
);

export type DateRange = {
  from: Date;
  to: Date;
  previousFrom: Date;
  previousTo: Date;
  granularity: 'day' | 'month';
};

export type MetricTotals = {
  revenue: number;
  orders: number;
  customers: number;
  averageOrderValue: number;
};

export type SeriesPoint = { date: string; value: number };

export type TopProductRow = {
  productId: string | null;
  productName: string;
  sku: string;
  unitsSold: number;
  revenue: number;
};

export type LowStockRow = {
  productId: string;
  name: string;
  sku: string;
  stock: number;
  lowStock: number;
};

export const REVENUE_ORDER_STATUSES: OrderStatus[] = [
  OrderStatus.PAID,
  OrderStatus.PACKED,
  OrderStatus.SHIPPED,
  OrderStatus.DELIVERED,
];

@Injectable()
export class DashboardRepository {
  constructor(private readonly prisma: PrismaService) {}

  async getMetricTotals(from: Date, to: Date): Promise<MetricTotals> {
    const [orderAgg, customers] = await Promise.all([
      this.prisma.order.aggregate({
        where: {
          createdAt: { gte: from, lt: to },
          status: { in: REVENUE_ORDER_STATUSES },
        },
        _sum: { total: true },
        _count: { _all: true },
        _avg: { total: true },
      }),
      this.prisma.user.count({
        where: {
          role: { slug: 'CUSTOMER' },
          deletedAt: null,
          createdAt: { gte: from, lt: to },
        },
      }),
    ]);

    return {
      revenue: Number(orderAgg._sum.total ?? 0),
      orders: orderAgg._count._all,
      customers,
      averageOrderValue: Number(orderAgg._avg.total ?? 0),
    };
  }

  async getLifetimeCounts(): Promise<{
    totalCustomers: number;
    totalProducts: number;
    lowStockCount: number;
    outOfStockCount: number;
  }> {
    const [totalCustomers, totalProducts, lowStockRows, outOfStockCount] =
      await Promise.all([
        this.prisma.user.count({
          where: { role: { slug: 'CUSTOMER' }, deletedAt: null },
        }),
        this.prisma.product.count({ where: { deletedAt: null } }),
        this.prisma.$queryRaw<{ count: bigint }[]>`
          SELECT COUNT(*)::bigint AS count
          FROM products
          WHERE deleted_at IS NULL AND stock <= low_stock
        `,
        this.prisma.product.count({
          where: { deletedAt: null, stock: 0 },
        }),
      ]);

    return {
      totalCustomers,
      totalProducts,
      lowStockCount: Number(lowStockRows[0]?.count ?? 0),
      outOfStockCount,
    };
  }

  async getOrdersByStatus(
    from: Date,
    to: Date,
  ): Promise<Array<{ status: OrderStatus; count: number }>> {
    const groups = await this.prisma.order.groupBy({
      by: ['status'],
      where: { createdAt: { gte: from, lt: to } },
      _count: { _all: true },
    });

    const counts = new Map(
      groups.map((row) => [row.status, row._count._all]),
    );

    return Object.values(OrderStatus).map((status) => ({
      status,
      count: counts.get(status) ?? 0,
    }));
  }

  async getRevenueSeries(
    from: Date,
    to: Date,
    granularity: 'day' | 'month',
  ): Promise<SeriesPoint[]> {
    const trunc = granularity === 'month' ? 'month' : 'day';
    const rows = await this.prisma.$queryRaw<
      Array<{ bucket: Date; value: Prisma.Decimal | number }>
    >`
      SELECT DATE_TRUNC(${Prisma.raw(`'${trunc}'`)}, created_at) AS bucket,
             COALESCE(SUM(total), 0) AS value
      FROM orders
      WHERE created_at >= ${from}
        AND created_at < ${to}
        AND status IN ${REVENUE_STATUS_SQL}
      GROUP BY 1
      ORDER BY 1 ASC
    `;

    return rows.map((row) => ({
      date: this.formatBucket(row.bucket, granularity),
      value: Number(row.value),
    }));
  }

  async getOrdersSeries(
    from: Date,
    to: Date,
    granularity: 'day' | 'month',
  ): Promise<SeriesPoint[]> {
    const trunc = granularity === 'month' ? 'month' : 'day';
    const rows = await this.prisma.$queryRaw<
      Array<{ bucket: Date; value: bigint }>
    >`
      SELECT DATE_TRUNC(${Prisma.raw(`'${trunc}'`)}, created_at) AS bucket,
             COUNT(*)::bigint AS value
      FROM orders
      WHERE created_at >= ${from}
        AND created_at < ${to}
      GROUP BY 1
      ORDER BY 1 ASC
    `;

    return rows.map((row) => ({
      date: this.formatBucket(row.bucket, granularity),
      value: Number(row.value),
    }));
  }

  async getCustomersSeries(
    from: Date,
    to: Date,
    granularity: 'day' | 'month',
  ): Promise<SeriesPoint[]> {
    const trunc = granularity === 'month' ? 'month' : 'day';
    const rows = await this.prisma.$queryRaw<
      Array<{ bucket: Date; value: bigint }>
    >`
      SELECT DATE_TRUNC(${Prisma.raw(`'${trunc}'`)}, created_at) AS bucket,
             COUNT(*)::bigint AS value
      FROM users
      WHERE deleted_at IS NULL
        AND role_id IN (SELECT id FROM roles WHERE slug = 'CUSTOMER')
        AND created_at >= ${from}
        AND created_at < ${to}
      GROUP BY 1
      ORDER BY 1 ASC
    `;

    return rows.map((row) => ({
      date: this.formatBucket(row.bucket, granularity),
      value: Number(row.value),
    }));
  }

  async getTopProducts(
    from: Date,
    to: Date,
    limit: number,
  ): Promise<TopProductRow[]> {
    const rows = await this.prisma.$queryRaw<
      Array<{
        product_id: string | null;
        product_name: string;
        sku: string;
        units_sold: bigint;
        revenue: Prisma.Decimal | number;
      }>
    >`
      SELECT oi.product_id,
             oi.product_name,
             oi.sku,
             SUM(oi.quantity)::bigint AS units_sold,
             COALESCE(SUM(oi.line_total), 0) AS revenue
      FROM order_items oi
      INNER JOIN orders o ON o.id = oi.order_id
      WHERE o.created_at >= ${from}
        AND o.created_at < ${to}
        AND o.status IN ${REVENUE_STATUS_SQL}
      GROUP BY oi.product_id, oi.product_name, oi.sku
      ORDER BY units_sold DESC, revenue DESC
      LIMIT ${limit}
    `;

    return rows.map((row) => ({
      productId: row.product_id,
      productName: row.product_name,
      sku: row.sku,
      unitsSold: Number(row.units_sold),
      revenue: Number(row.revenue),
    }));
  }

  async getLowStock(limit: number): Promise<LowStockRow[]> {
    const rows = await this.prisma.$queryRaw<
      Array<{
        id: string;
        name: string;
        sku: string;
        stock: number;
        low_stock: number;
      }>
    >`
      SELECT id, name, sku, stock, low_stock
      FROM products
      WHERE deleted_at IS NULL
        AND stock <= low_stock
      ORDER BY stock ASC, name ASC
      LIMIT ${limit}
    `;

    return rows.map((row) => ({
      productId: row.id,
      name: row.name,
      sku: row.sku,
      stock: row.stock,
      lowStock: row.low_stock,
    }));
  }

  private formatBucket(bucket: Date, granularity: 'day' | 'month'): string {
    const d = new Date(bucket);
    if (granularity === 'month') {
      const year = d.getUTCFullYear();
      const month = String(d.getUTCMonth() + 1).padStart(2, '0');
      return `${year}-${month}`;
    }
    return d.toISOString().slice(0, 10);
  }
}
