import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  ProductStatus,
  StockMovementReason,
  StockMovementType,
} from '../../../generated/prisma/client';

export class AdjustStockDto {
  @ApiProperty({ example: 10, minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity!: number;

  @ApiPropertyOptional({
    description:
      'Target warehouse. Defaults to the default warehouse when omitted.',
  })
  @IsOptional()
  @IsUUID()
  warehouseId?: string;

  @ApiPropertyOptional({
    enum: StockMovementReason,
    default: StockMovementReason.MANUAL,
  })
  @IsOptional()
  @IsEnum(StockMovementReason)
  reason?: StockMovementReason;

  @ApiPropertyOptional({ example: 'Received shipment PO-1042' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class TransferStockDto {
  @ApiProperty()
  @IsUUID()
  productId!: string;

  @ApiProperty()
  @IsUUID()
  fromWarehouseId!: string;

  @ApiProperty()
  @IsUUID()
  toWarehouseId!: string;

  @ApiProperty({ example: 5, minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class UpdateLowStockThresholdDto {
  @ApiProperty({
    example: 5,
    minimum: 0,
    description: 'Alert when stock is at or below this level',
  })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  lowStock!: number;
}

export class QueryStockHistoryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  productId?: string;

  @ApiPropertyOptional({ enum: StockMovementType })
  @IsOptional()
  @IsEnum(StockMovementType)
  type?: StockMovementType;

  @ApiPropertyOptional({ enum: StockMovementReason })
  @IsOptional()
  @IsEnum(StockMovementReason)
  reason?: StockMovementReason;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  warehouseId?: string;
}

export class QueryLowStockDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @ApiPropertyOptional({ description: 'Search by name, slug, or SKU' })
  @IsOptional()
  @IsString()
  search?: string;
}

export class StockActorDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  firstName!: string;

  @ApiProperty()
  lastName!: string;

  @ApiProperty()
  email!: string;
}

export class InventoryProductSummaryDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  slug!: string;

  @ApiProperty()
  sku!: string;

  @ApiProperty({ enum: ProductStatus })
  status!: ProductStatus;

  @ApiProperty()
  stock!: number;

  @ApiProperty()
  lowStock!: number;

  @ApiProperty()
  isLowStock!: boolean;
}

export class StockMovementResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  productId!: string;

  @ApiProperty()
  warehouseId!: string;

  @ApiPropertyOptional({
    example: { id: '...', code: 'MAIN', name: 'Main Warehouse' },
  })
  warehouse?: { id: string; code: string; name: string };

  @ApiProperty({ enum: StockMovementType })
  type!: StockMovementType;

  @ApiProperty({ enum: StockMovementReason })
  reason!: StockMovementReason;

  @ApiProperty()
  quantity!: number;

  @ApiProperty({
    description: 'Warehouse quantity before this movement',
  })
  previousStock!: number;

  @ApiProperty({
    description: 'Warehouse quantity after this movement',
  })
  newStock!: number;

  @ApiPropertyOptional({ nullable: true })
  notes!: string | null;

  @ApiPropertyOptional({ nullable: true })
  referenceType!: string | null;

  @ApiPropertyOptional({ nullable: true })
  referenceId!: string | null;

  @ApiPropertyOptional({ type: StockActorDto, nullable: true })
  createdBy!: StockActorDto | null;

  @ApiPropertyOptional({ type: InventoryProductSummaryDto })
  product?: InventoryProductSummaryDto;

  @ApiProperty()
  createdAt!: Date;
}

export class InventoryStockResponseDto {
  @ApiProperty({ type: InventoryProductSummaryDto })
  product!: InventoryProductSummaryDto;

  @ApiProperty({ description: 'Aggregate stock across all warehouses' })
  stock!: number;

  @ApiProperty()
  lowStock!: number;

  @ApiProperty()
  isLowStock!: boolean;

  @ApiProperty()
  deficit!: number;

  @ApiPropertyOptional({
    description: 'Quantity in the warehouse used for this adjustment',
  })
  warehouseStock?: number;

  @ApiPropertyOptional()
  warehouseId?: string;
}

export class LowStockAlertResponseDto {
  @ApiProperty({ type: InventoryProductSummaryDto })
  product!: InventoryProductSummaryDto;

  @ApiProperty({ description: 'How many units below (or at) the threshold' })
  deficit!: number;
}

export class LowStockSummaryDto {
  @ApiProperty({ example: 12 })
  totalLowStockProducts!: number;

  @ApiProperty({ example: 3 })
  outOfStockProducts!: number;
}
