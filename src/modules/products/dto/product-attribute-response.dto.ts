import { ApiProperty } from '@nestjs/swagger';
import { AttributeInputType } from '../../../generated/prisma/client';

export class ProductAttributeOptionSummaryDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ example: '1.5 Ton' })
  label!: string;

  @ApiProperty({ example: '1-5-ton' })
  value!: string;
}

export class ProductAttributeSummaryDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ example: 'Capacity' })
  name!: string;

  @ApiProperty({ example: 'capacity' })
  slug!: string;

  @ApiProperty({ enum: AttributeInputType })
  inputType!: AttributeInputType;
}

export class ProductAttributeValueResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  productId!: string;

  @ApiProperty()
  attributeId!: string;

  @ApiProperty()
  optionId!: string;

  @ApiProperty({ type: ProductAttributeSummaryDto })
  attribute!: ProductAttributeSummaryDto;

  @ApiProperty({ type: ProductAttributeOptionSummaryDto })
  option!: ProductAttributeOptionSummaryDto;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}
