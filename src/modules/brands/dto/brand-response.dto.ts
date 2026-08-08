import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BrandStatus } from '../../../generated/prisma/client';

export class BrandResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  slug!: string;

  @ApiPropertyOptional()
  description?: string | null;

  @ApiPropertyOptional({ description: 'Public URL of the brand logo' })
  logo?: string | null;

  @ApiProperty({ enum: BrandStatus })
  status!: BrandStatus;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}
