import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  Max,
  Min,
} from 'class-validator';
import { OrderStatus } from '../../../generated/prisma/client';

export enum DashboardPeriod {
  SEVEN_DAYS = '7d',
  THIRTY_DAYS = '30d',
  NINETY_DAYS = '90d',
  TWELVE_MONTHS = '12m',
}

export class DashboardQueryDto {
  @ApiPropertyOptional({
    enum: DashboardPeriod,
    default: DashboardPeriod.THIRTY_DAYS,
  })
  @IsOptional()
  @IsEnum(DashboardPeriod)
  period?: DashboardPeriod = DashboardPeriod.THIRTY_DAYS;

  @ApiPropertyOptional({
    description:
      'Custom range start (ISO date). Overrides period when both from/to set.',
  })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({
    description:
      'Custom range end (ISO date). Overrides period when both from/to set.',
  })
  @IsOptional()
  @IsDateString()
  to?: string;

  @ApiPropertyOptional({ default: 10, minimum: 1, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number = 10;
}

export class MetricValueDto {
  @ApiProperty({ example: 12500.5 })
  value!: number;

  @ApiProperty({
    example: 10000,
    description: 'Value in the previous comparable period',
  })
  previous!: number;

  @ApiProperty({
    example: 25,
    description: 'Percent change vs previous period (null when previous is 0)',
    nullable: true,
  })
  changePercent!: number | null;
}

export class DashboardSummaryDto {
  @ApiProperty({ type: MetricValueDto })
  revenue!: MetricValueDto;

  @ApiProperty({ type: MetricValueDto })
  orders!: MetricValueDto;

  @ApiProperty({ type: MetricValueDto })
  customers!: MetricValueDto;

  @ApiProperty({ type: MetricValueDto })
  averageOrderValue!: MetricValueDto;

  @ApiProperty({ example: 42 })
  lowStockCount!: number;

  @ApiProperty({ example: 5 })
  outOfStockCount!: number;

  @ApiProperty({ example: 1280 })
  totalCustomers!: number;

  @ApiProperty({ example: 320 })
  totalProducts!: number;
}

export class ChartPointDto {
  @ApiProperty({ example: '2026-08-01' })
  date!: string;

  @ApiProperty({ example: 1250.5 })
  value!: number;
}

export class DashboardChartsDto {
  @ApiProperty({ type: [ChartPointDto] })
  revenue!: ChartPointDto[];

  @ApiProperty({ type: [ChartPointDto] })
  orders!: ChartPointDto[];

  @ApiProperty({ type: [ChartPointDto] })
  customers!: ChartPointDto[];

  @ApiProperty({
    example: [{ status: 'PENDING', count: 12 }],
  })
  ordersByStatus!: Array<{ status: OrderStatus; count: number }>;
}

export class TopProductDto {
  @ApiPropertyOptional({ nullable: true })
  productId!: string | null;

  @ApiProperty()
  productName!: string;

  @ApiProperty()
  sku!: string;

  @ApiProperty()
  unitsSold!: number;

  @ApiProperty()
  revenue!: number;
}

export class LowStockItemDto {
  @ApiProperty()
  productId!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  sku!: string;

  @ApiProperty()
  stock!: number;

  @ApiProperty()
  lowStock!: number;

  @ApiProperty()
  deficit!: number;

  @ApiProperty()
  isOutOfStock!: boolean;
}

export class DashboardOverviewDto {
  @ApiProperty()
  period!: {
    from: string;
    to: string;
    previousFrom: string;
    previousTo: string;
    granularity: 'day' | 'month';
  };

  @ApiProperty({ type: DashboardSummaryDto })
  summary!: DashboardSummaryDto;

  @ApiProperty({ type: DashboardChartsDto })
  charts!: DashboardChartsDto;

  @ApiProperty({ type: [TopProductDto] })
  topProducts!: TopProductDto[];

  @ApiProperty({ type: [LowStockItemDto] })
  lowStock!: LowStockItemDto[];
}
