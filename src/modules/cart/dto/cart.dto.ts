import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';
import { ProductStatus } from '../../../generated/prisma/client';

export class AddCartItemDto {
  @ApiProperty({ example: '11111111-1111-1111-1111-111111111111' })
  @IsUUID()
  productId!: string;

  @ApiProperty({ example: 1, minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(999)
  quantity?: number = 1;
}

export class UpdateCartItemDto {
  @ApiProperty({
    example: 2,
    minimum: 0,
    description: 'Set to 0 to remove the item from the cart',
  })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(999)
  quantity!: number;
}

export class MergeCartDto {
  @ApiProperty({
    example: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
    description:
      'Guest cart token to merge into the authenticated customer cart',
  })
  @IsUUID()
  guestToken!: string;
}

export class CartProductSummaryDto {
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

  @ApiProperty({ enum: ProductStatus })
  status!: ProductStatus;
}

export class CartItemResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  productId!: string;

  @ApiProperty()
  quantity!: number;

  @ApiProperty({
    example: 119.99,
    description: 'salePrice if set, otherwise price',
  })
  unitPrice!: number;

  @ApiProperty({ example: 239.98 })
  lineTotal!: number;

  @ApiProperty({ type: CartProductSummaryDto })
  product!: CartProductSummaryDto;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}

export class CartResponseDto {
  @ApiProperty()
  id!: string;

  @ApiPropertyOptional({ nullable: true })
  userId?: string | null;

  @ApiPropertyOptional({ nullable: true })
  guestToken?: string | null;

  @ApiProperty({ type: [CartItemResponseDto] })
  items!: CartItemResponseDto[];

  @ApiProperty()
  itemCount!: number;

  @ApiProperty({ example: 359.97 })
  subtotal!: number;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}
