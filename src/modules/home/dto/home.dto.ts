import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { HomeSectionType } from '../../../generated/prisma/client';

function toBoolean(value: unknown): unknown {
  if (value === 'true' || value === true || value === '1') return true;
  if (value === 'false' || value === false || value === '0') return false;
  return value;
}

export class CreateHomeSectionDto {
  @ApiPropertyOptional({
    example: 'Geysers',
    description: 'Optional heading. Storefront falls back to the category name or "Featured".',
  })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  title?: string;

  @ApiProperty({
    enum: HomeSectionType,
    example: HomeSectionType.CATEGORY_PRODUCTS,
  })
  @IsEnum(HomeSectionType)
  type!: HomeSectionType;

  @ApiPropertyOptional({
    example: '22222222-2222-2222-2222-222222222222',
    description: 'Required when type is CATEGORY_PRODUCTS.',
  })
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional({ default: 4, minimum: 1, maximum: 12 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  productLimit?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @Transform(({ value }) => toBoolean(value))
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ default: 0, minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

export class UpdateHomeSectionDto {
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  title?: string | null;

  @ApiPropertyOptional({ enum: HomeSectionType })
  @IsOptional()
  @IsEnum(HomeSectionType)
  type?: HomeSectionType;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  categoryId?: string | null;

  @ApiPropertyOptional({ minimum: 1, maximum: 12 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  productLimit?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => toBoolean(value))
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

export class QueryAdminHomeSectionsDto {
  @ApiPropertyOptional({ enum: HomeSectionType })
  @IsOptional()
  @IsEnum(HomeSectionType)
  type?: HomeSectionType;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => toBoolean(value))
  @IsBoolean()
  isActive?: boolean;
}

export class ReorderHomeSectionItemDto {
  @ApiProperty()
  @IsUUID()
  id!: string;

  @ApiProperty({ minimum: 0 })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sortOrder!: number;
}

export class ReorderHomeSectionsDto {
  @ApiProperty({ type: [ReorderHomeSectionItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ReorderHomeSectionItemDto)
  items!: ReorderHomeSectionItemDto[];
}

export class HomeLinkTargetDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  slug!: string;
}

export class HomeCategoryCardDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  slug!: string;

  @ApiPropertyOptional({ nullable: true })
  image!: string | null;

  @ApiProperty({ example: '/categories/air-conditioners' })
  href!: string;
}

export class HomeProductCardDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  slug!: string;

  @ApiProperty({ type: HomeLinkTargetDto })
  brand!: HomeLinkTargetDto;

  @ApiProperty({ type: HomeLinkTargetDto })
  category!: HomeLinkTargetDto;

  @ApiProperty({ example: 30000 })
  price!: number;

  @ApiPropertyOptional({ example: 24999, nullable: true })
  salePrice!: number | null;

  @ApiProperty()
  onSale!: boolean;

  @ApiPropertyOptional({ nullable: true })
  thumbnailUrl!: string | null;

  @ApiPropertyOptional({ nullable: true })
  thumbnailAlt!: string | null;

  @ApiProperty({ example: 4.5 })
  averageRating!: number;

  @ApiProperty({ example: 12 })
  reviewCount!: number;

  @ApiProperty()
  stock!: number;

  @ApiProperty({ example: '/products/national-electric-geyser-30l' })
  href!: string;
}

export class HomeSectionAdminCategoryDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  slug!: string;

  @ApiProperty()
  isActive!: boolean;
}

export class HomeSectionResponseDto {
  @ApiProperty()
  id!: string;

  @ApiPropertyOptional({ nullable: true })
  title!: string | null;

  @ApiProperty({ enum: HomeSectionType })
  type!: HomeSectionType;

  @ApiPropertyOptional({ nullable: true })
  categoryId!: string | null;

  @ApiPropertyOptional({ type: HomeSectionAdminCategoryDto, nullable: true })
  category!: HomeSectionAdminCategoryDto | null;

  @ApiProperty()
  productLimit!: number;

  @ApiProperty()
  isActive!: boolean;

  @ApiProperty()
  sortOrder!: number;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}

export class HomeStorefrontSectionDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty({ enum: HomeSectionType })
  type!: HomeSectionType;

  @ApiPropertyOptional({
    nullable: true,
    example: '/categories/geysers',
  })
  href!: string | null;

  @ApiProperty({ type: [HomeProductCardDto] })
  products!: HomeProductCardDto[];
}

export class HomePageResponseDto {
  @ApiProperty({ type: [HomeCategoryCardDto] })
  categories!: HomeCategoryCardDto[];

  @ApiProperty({ type: [HomeStorefrontSectionDto] })
  sections!: HomeStorefrontSectionDto[];
}
