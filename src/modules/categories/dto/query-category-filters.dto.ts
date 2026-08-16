import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsNumber,
  IsObject,
  IsOptional,
  IsUUID,
  Min,
} from 'class-validator';
import { ProductStatus } from '../../../generated/prisma/client';
import {
  parseAttrFilters,
  toStringArray,
} from '../../products/product-filter.util';

export class QueryCategoryFiltersDto {
  @ApiPropertyOptional({
    description:
      'One or more brand ids. Repeat the param or comma-separate.',
  })
  @IsOptional()
  @Transform(({ value }) => toStringArray(value))
  @IsUUID(undefined, { each: true })
  brandId?: string[];

  @ApiPropertyOptional({ example: 50000, minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  minPrice?: number;

  @ApiPropertyOptional({ example: 250000, minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  maxPrice?: number;

  @ApiPropertyOptional({
    description: 'When true, only products with stock > 0',
  })
  @IsOptional()
  @Transform(({ value }) => {
    if (value === 'true' || value === true || value === '1') return true;
    if (value === 'false' || value === false || value === '0') return false;
    return value as boolean;
  })
  @IsBoolean()
  inStock?: boolean;

  @ApiPropertyOptional({
    enum: ProductStatus,
    description: 'Defaults to ACTIVE for storefront facet counts',
  })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.toUpperCase() : value,
  )
  @IsEnum(ProductStatus)
  status?: ProductStatus;

  @ApiPropertyOptional({
    description:
      'Selected attribute filters so option counts stay in sync with the product list. Example: attrs[capacity]=1-5-ton&attrs[type]=split',
    type: 'object',
    additionalProperties: { type: 'string' },
  })
  @IsOptional()
  @Transform(({ value }) => parseAttrFilters(value))
  @IsObject()
  attrs?: Record<string, string[]>;
}
