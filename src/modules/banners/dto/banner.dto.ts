import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import {
  BannerLinkType,
  BannerPlacement,
} from '../../../generated/prisma/client';

function toBoolean(value: unknown): unknown {
  if (value === 'true' || value === true || value === '1') return true;
  if (value === 'false' || value === false || value === '0') return false;
  return value;
}

export class CreateBannerDto {
  @ApiProperty({ example: 'Summer AC Exchange Offer' })
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(200)
  title!: string;

  @ApiPropertyOptional({ example: 'Valid for Karachi only' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  subtitle?: string;

  @ApiPropertyOptional({ example: '1.5 Ton inverter AC promotional banner' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  alt?: string;

  @ApiProperty({ enum: BannerPlacement, example: BannerPlacement.HOME_HERO })
  @IsEnum(BannerPlacement)
  placement!: BannerPlacement;

  @ApiPropertyOptional({
    enum: BannerLinkType,
    default: BannerLinkType.NONE,
    example: BannerLinkType.PRODUCT,
  })
  @IsOptional()
  @IsEnum(BannerLinkType)
  linkType?: BannerLinkType;

  @ApiPropertyOptional({
    example: '11111111-1111-1111-1111-111111111111',
    description:
      'Required when placement is PRODUCT, or when linkType is PRODUCT.',
  })
  @IsOptional()
  @IsUUID()
  productId?: string;

  @ApiPropertyOptional({
    example: '22222222-2222-2222-2222-222222222222',
    description:
      'Required when placement is CATEGORY, or when linkType is CATEGORY.',
  })
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional({
    example: '/categories/air-conditioners',
    description:
      'Absolute http(s) URL or site-relative path. Required when linkType is URL.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  url?: string;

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

  @ApiPropertyOptional({ example: '2026-08-01T00:00:00.000Z' })
  @IsOptional()
  @IsDateString()
  startsAt?: string;

  @ApiPropertyOptional({ example: '2026-08-31T23:59:59.000Z' })
  @IsOptional()
  @IsDateString()
  endsAt?: string;
}

export class UpdateBannerDto {
  @ApiPropertyOptional({ example: 'Summer AC Exchange Offer' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(200)
  title?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  subtitle?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  alt?: string | null;

  @ApiPropertyOptional({ enum: BannerPlacement })
  @IsOptional()
  @IsEnum(BannerPlacement)
  placement?: BannerPlacement;

  @ApiPropertyOptional({ enum: BannerLinkType })
  @IsOptional()
  @IsEnum(BannerLinkType)
  linkType?: BannerLinkType;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  productId?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  categoryId?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  url?: string | null;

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

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsDateString()
  startsAt?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsDateString()
  endsAt?: string | null;
}

export class QueryBannersDto {
  @ApiProperty({ enum: BannerPlacement, example: BannerPlacement.HOME_HERO })
  @IsEnum(BannerPlacement)
  placement!: BannerPlacement;

  @ApiPropertyOptional({
    description: 'Required when placement is CATEGORY',
  })
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional({
    description: 'Required when placement is PRODUCT',
  })
  @IsOptional()
  @IsUUID()
  productId?: string;
}

export class QueryAdminBannersDto {
  @ApiPropertyOptional({ enum: BannerPlacement })
  @IsOptional()
  @IsEnum(BannerPlacement)
  placement?: BannerPlacement;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => toBoolean(value))
  @IsBoolean()
  isActive?: boolean;
}

export class ReorderBannerItemDto {
  @ApiProperty()
  @IsUUID()
  id!: string;

  @ApiProperty({ minimum: 0 })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sortOrder!: number;
}

export class ReorderBannersDto {
  @ApiProperty({ type: [ReorderBannerItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ReorderBannerItemDto)
  items!: ReorderBannerItemDto[];
}

export class BannerLinkTargetDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  slug!: string;
}

export class BannerResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  title!: string;

  @ApiPropertyOptional({ nullable: true })
  subtitle!: string | null;

  @ApiPropertyOptional({ nullable: true })
  alt!: string | null;

  @ApiProperty({ enum: BannerPlacement })
  placement!: BannerPlacement;

  @ApiProperty({ enum: BannerLinkType })
  linkType!: BannerLinkType;

  @ApiPropertyOptional({
    nullable: true,
    description: 'Desktop / default banner image',
  })
  imageUrl!: string | null;

  @ApiPropertyOptional({
    nullable: true,
    description: 'Optional mobile image; fall back to imageUrl when null',
  })
  mobileImageUrl!: string | null;

  @ApiPropertyOptional({ nullable: true })
  productId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  categoryId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  url!: string | null;

  @ApiPropertyOptional({
    nullable: true,
    description:
      'Resolved navigation target. PRODUCT → /products/{slug}, CATEGORY → /categories/{slug}, URL → stored url. Null when not clickable.',
  })
  href!: string | null;

  @ApiPropertyOptional({ type: BannerLinkTargetDto, nullable: true })
  product!: BannerLinkTargetDto | null;

  @ApiPropertyOptional({ type: BannerLinkTargetDto, nullable: true })
  category!: BannerLinkTargetDto | null;

  @ApiProperty()
  isActive!: boolean;

  @ApiProperty()
  sortOrder!: number;

  @ApiPropertyOptional({ nullable: true })
  startsAt!: Date | null;

  @ApiPropertyOptional({ nullable: true })
  endsAt!: Date | null;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}
