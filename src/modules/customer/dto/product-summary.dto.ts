import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';
import { ProductStatus } from '../../../generated/prisma/client';

export class ProductIdDto {
  @ApiProperty({ example: '11111111-1111-1111-1111-111111111111' })
  @IsUUID()
  productId!: string;
}

export class ProductSummaryDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  slug!: string;

  @ApiProperty()
  sku!: string;

  @ApiProperty({ example: 149.99 })
  price!: number;

  @ApiPropertyOptional({ example: 119.99, nullable: true })
  salePrice?: number | null;

  @ApiProperty()
  stock!: number;

  @ApiProperty()
  isFeatured!: boolean;

  @ApiProperty({ enum: ProductStatus })
  status!: ProductStatus;
}

export class WishlistItemResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  productId!: string;

  @ApiProperty({ type: ProductSummaryDto })
  product!: ProductSummaryDto;

  @ApiProperty()
  createdAt!: Date;
}

export class RecentlyViewedItemResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  productId!: string;

  @ApiProperty({ type: ProductSummaryDto })
  product!: ProductSummaryDto;

  @ApiProperty()
  viewedAt!: Date;
}
