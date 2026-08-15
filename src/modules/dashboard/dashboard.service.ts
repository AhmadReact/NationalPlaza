import { BadRequestException, Injectable } from '@nestjs/common';
import { ApiResponse } from '../../common/response/api-response.helper';
import {
  ChartPointDto,
  DashboardChartsDto,
  DashboardOverviewDto,
  DashboardPeriod,
  DashboardQueryDto,
  DashboardSummaryDto,
  LowStockItemDto,
  MetricValueDto,
  TopProductDto,
} from './dto/dashboard.dto';
import {
  DashboardRepository,
  DateRange,
  MetricTotals,
  SeriesPoint,
} from './repositories/dashboard.repository';

@Injectable()
export class DashboardService {
  constructor(private readonly dashboardRepository: DashboardRepository) {}

  async getOverview(query: DashboardQueryDto = {}) {
    const range = this.resolveRange(query);
    const limit = query.limit ?? 10;

    const [
      current,
      previous,
      catalog,
      revenueSeries,
      ordersSeries,
      customersSeries,
      ordersByStatus,
      topProducts,
      lowStock,
    ] = await Promise.all([
      this.dashboardRepository.getMetricTotals(range.from, range.to),
      this.dashboardRepository.getMetricTotals(
        range.previousFrom,
        range.previousTo,
      ),
      this.dashboardRepository.getLifetimeCounts(),
      this.dashboardRepository.getRevenueSeries(
        range.from,
        range.to,
        range.granularity,
      ),
      this.dashboardRepository.getOrdersSeries(
        range.from,
        range.to,
        range.granularity,
      ),
      this.dashboardRepository.getCustomersSeries(
        range.from,
        range.to,
        range.granularity,
      ),
      this.dashboardRepository.getOrdersByStatus(range.from, range.to),
      this.dashboardRepository.getTopProducts(range.from, range.to, limit),
      this.dashboardRepository.getLowStock(limit),
    ]);

    const data: DashboardOverviewDto = {
      period: {
        from: range.from.toISOString(),
        to: range.to.toISOString(),
        previousFrom: range.previousFrom.toISOString(),
        previousTo: range.previousTo.toISOString(),
        granularity: range.granularity,
      },
      summary: this.toSummary(current, previous, catalog),
      charts: {
        revenue: this.fillSeries(revenueSeries, range),
        orders: this.fillSeries(ordersSeries, range),
        customers: this.fillSeries(customersSeries, range),
        ordersByStatus,
      },
      topProducts: topProducts.map((row) => this.toTopProduct(row)),
      lowStock: lowStock.map((row) => this.toLowStock(row)),
    };

    return ApiResponse.success(data, 'Dashboard overview fetched successfully');
  }

  async getSummary(query: DashboardQueryDto = {}) {
    const range = this.resolveRange(query);
    const [current, previous, catalog] = await Promise.all([
      this.dashboardRepository.getMetricTotals(range.from, range.to),
      this.dashboardRepository.getMetricTotals(
        range.previousFrom,
        range.previousTo,
      ),
      this.dashboardRepository.getLifetimeCounts(),
    ]);

    return ApiResponse.success(
      {
        period: {
          from: range.from.toISOString(),
          to: range.to.toISOString(),
          previousFrom: range.previousFrom.toISOString(),
          previousTo: range.previousTo.toISOString(),
          granularity: range.granularity,
        },
        summary: this.toSummary(current, previous, catalog),
      },
      'Dashboard summary fetched successfully',
    );
  }

  async getCharts(query: DashboardQueryDto = {}) {
    const range = this.resolveRange(query);

    const [revenue, orders, customers, ordersByStatus] = await Promise.all([
      this.dashboardRepository.getRevenueSeries(
        range.from,
        range.to,
        range.granularity,
      ),
      this.dashboardRepository.getOrdersSeries(
        range.from,
        range.to,
        range.granularity,
      ),
      this.dashboardRepository.getCustomersSeries(
        range.from,
        range.to,
        range.granularity,
      ),
      this.dashboardRepository.getOrdersByStatus(range.from, range.to),
    ]);

    const charts: DashboardChartsDto = {
      revenue: this.fillSeries(revenue, range),
      orders: this.fillSeries(orders, range),
      customers: this.fillSeries(customers, range),
      ordersByStatus,
    };

    return ApiResponse.success(
      {
        period: {
          from: range.from.toISOString(),
          to: range.to.toISOString(),
          granularity: range.granularity,
        },
        charts,
      },
      'Dashboard charts fetched successfully',
    );
  }

  async getTopProducts(query: DashboardQueryDto = {}) {
    const range = this.resolveRange(query);
    const limit = query.limit ?? 10;
    const rows = await this.dashboardRepository.getTopProducts(
      range.from,
      range.to,
      limit,
    );

    return ApiResponse.success(
      {
        period: {
          from: range.from.toISOString(),
          to: range.to.toISOString(),
        },
        items: rows.map((row) => this.toTopProduct(row)),
      },
      'Top products fetched successfully',
    );
  }

  async getLowStock(query: DashboardQueryDto = {}) {
    const limit = query.limit ?? 10;
    const rows = await this.dashboardRepository.getLowStock(limit);

    return ApiResponse.success(
      rows.map((row) => this.toLowStock(row)),
      'Low stock items fetched successfully',
    );
  }

  private resolveRange(query: DashboardQueryDto): DateRange {
    const now = new Date();

    if (query.from && query.to) {
      const from = new Date(query.from);
      const to = new Date(query.to);
      if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
        throw new BadRequestException('Invalid from/to date');
      }
      if (from >= to) {
        throw new BadRequestException("`from` must be before `to`");
      }

      const durationMs = to.getTime() - from.getTime();
      return {
        from,
        to,
        previousFrom: new Date(from.getTime() - durationMs),
        previousTo: from,
        granularity: durationMs > 1000 * 60 * 60 * 24 * 90 ? 'month' : 'day',
      };
    }

    const period = query.period ?? DashboardPeriod.THIRTY_DAYS;
    const to = now;
    let from: Date;
    let granularity: 'day' | 'month' = 'day';

    switch (period) {
      case DashboardPeriod.SEVEN_DAYS:
        from = new Date(to.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case DashboardPeriod.NINETY_DAYS:
        from = new Date(to.getTime() - 90 * 24 * 60 * 60 * 1000);
        break;
      case DashboardPeriod.TWELVE_MONTHS:
        from = new Date(to);
        from.setMonth(from.getMonth() - 12);
        granularity = 'month';
        break;
      case DashboardPeriod.THIRTY_DAYS:
      default:
        from = new Date(to.getTime() - 30 * 24 * 60 * 60 * 1000);
        break;
    }

    const durationMs = to.getTime() - from.getTime();
    return {
      from,
      to,
      previousFrom: new Date(from.getTime() - durationMs),
      previousTo: from,
      granularity,
    };
  }

  private toSummary(
    current: MetricTotals,
    previous: MetricTotals,
    catalog: {
      totalCustomers: number;
      totalProducts: number;
      lowStockCount: number;
      outOfStockCount: number;
    },
  ): DashboardSummaryDto {
    return {
      revenue: this.toMetric(current.revenue, previous.revenue),
      orders: this.toMetric(current.orders, previous.orders),
      customers: this.toMetric(current.customers, previous.customers),
      averageOrderValue: this.toMetric(
        current.averageOrderValue,
        previous.averageOrderValue,
      ),
      lowStockCount: catalog.lowStockCount,
      outOfStockCount: catalog.outOfStockCount,
      totalCustomers: catalog.totalCustomers,
      totalProducts: catalog.totalProducts,
    };
  }

  private toMetric(value: number, previous: number): MetricValueDto {
    const roundedValue = this.round(value);
    const roundedPrevious = this.round(previous);
    return {
      value: roundedValue,
      previous: roundedPrevious,
      changePercent:
        roundedPrevious === 0
          ? roundedValue === 0
            ? 0
            : null
          : this.round(
              ((roundedValue - roundedPrevious) / roundedPrevious) * 100,
            ),
    };
  }

  private fillSeries(points: SeriesPoint[], range: DateRange): ChartPointDto[] {
    const map = new Map(points.map((p) => [p.date, p.value]));
    const result: ChartPointDto[] = [];
    const cursor = new Date(range.from);
    const end = new Date(range.to);

    if (range.granularity === 'month') {
      cursor.setUTCDate(1);
      cursor.setUTCHours(0, 0, 0, 0);
      while (cursor < end) {
        const key = `${cursor.getUTCFullYear()}-${String(cursor.getUTCMonth() + 1).padStart(2, '0')}`;
        result.push({ date: key, value: this.round(map.get(key) ?? 0) });
        cursor.setUTCMonth(cursor.getUTCMonth() + 1);
      }
      return result;
    }

    cursor.setUTCHours(0, 0, 0, 0);

    while (cursor < end) {
      const key = cursor.toISOString().slice(0, 10);
      result.push({ date: key, value: this.round(map.get(key) ?? 0) });
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }

    return result;
  }

  private toTopProduct(row: {
    productId: string | null;
    productName: string;
    sku: string;
    unitsSold: number;
    revenue: number;
  }): TopProductDto {
    return {
      productId: row.productId,
      productName: row.productName,
      sku: row.sku,
      unitsSold: row.unitsSold,
      revenue: this.round(row.revenue),
    };
  }

  private toLowStock(row: {
    productId: string;
    name: string;
    sku: string;
    stock: number;
    lowStock: number;
  }): LowStockItemDto {
    return {
      productId: row.productId,
      name: row.name,
      sku: row.sku,
      stock: row.stock,
      lowStock: row.lowStock,
      deficit: Math.max(row.lowStock - row.stock, 0),
      isOutOfStock: row.stock <= 0,
    };
  }

  private round(value: number): number {
    return Math.round(value * 100) / 100;
  }
}
