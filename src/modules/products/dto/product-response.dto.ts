import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ProductStatus } from '../../../generated/prisma/client';
import { ProductAttributeValueResponseDto } from './product-attribute-response.dto';
import { ProductImageResponseDto } from './product-image-response.dto';
import { ProductSpecificationResponseDto } from './product-specification-response.dto';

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

  @ApiPropertyOptional({
    example: 500,
    nullable: true,
    description: 'Parcel weight in grams for LCS quotes',
  })
  weightGrams?: number | null;

  @ApiProperty({
    description:
      'True when current stock is at or below the low-stock threshold',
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

  @ApiProperty({ type: [ProductImageResponseDto] })
  images!: ProductImageResponseDto[];

  @ApiPropertyOptional({
    type: ProductImageResponseDto,
    nullable: true,
    description: 'Thumbnail image when one is set',
  })
  thumbnail?: ProductImageResponseDto | null;

  @ApiProperty({
    type: [ProductSpecificationResponseDto],
    description: 'Dynamic key-value product attributes',
  })
  specifications!: ProductSpecificationResponseDto[];

  @ApiProperty({
    type: [ProductAttributeValueResponseDto],
    description: 'Selected category-filter values (Capacity, Type, Size, etc.)',
  })
  attributeValues!: ProductAttributeValueResponseDto[];

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}
