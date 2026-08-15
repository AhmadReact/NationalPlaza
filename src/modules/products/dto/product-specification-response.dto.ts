import { ApiProperty } from '@nestjs/swagger';

export class ProductSpecificationResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  productId!: string;

  @ApiProperty({ example: 'RAM' })
  name!: string;

  @ApiProperty({ example: '16GB LPDDR5' })
  value!: string;

  @ApiProperty()
  sortOrder!: number;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}
