import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ProductImageResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  productId!: string;

  @ApiProperty({ description: 'Public Supabase Storage URL' })
  url!: string;

  @ApiPropertyOptional()
  alt?: string | null;

  @ApiProperty()
  sortOrder!: number;

  @ApiProperty({ description: 'Primary/thumbnail image for the product' })
  isThumbnail!: boolean;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}
