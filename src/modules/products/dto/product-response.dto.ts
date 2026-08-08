import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ProductStatus } from '../../../generated/prisma/client';

export class ProductRelationSummaryDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  slug!: string;
}

export class ProductResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  slug!: string;

  @ApiProperty()
  sku!: string;

  @ApiPropertyOptional()
  barcode?: string | null;

  @ApiPropertyOptional()
  description?: string | null;

  @ApiProperty({ example: 149.99 })
  price!: number;

  @ApiPropertyOptional({ example: 119.99, nullable: true })
  salePrice?: number | null;

  @ApiPropertyOptional({ example: 75.5, nullable: true })
  costPrice?: number | null;

  @ApiProperty()
  stock!: number;

  @ApiProperty()
  lowStock!: number;

  @ApiProperty({
    description: 'True when current stock is at or below the low-stock threshold',
  })
  isLowStock!: boolean;

  @ApiProperty()
  isFeatured!: boolean;

  @ApiProperty({ enum: ProductStatus })
  status!: ProductStatus;

  @ApiProperty()
  brandId!: string;

  @ApiProperty()
  categoryId!: string;

  @ApiProperty({ type: ProductRelationSummaryDto })
  brand!: ProductRelationSummaryDto;

  @ApiProperty({ type: ProductRelationSummaryDto })
  category!: ProductRelationSummaryDto;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}
