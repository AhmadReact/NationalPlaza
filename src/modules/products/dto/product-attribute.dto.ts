import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsUUID,
  ValidateNested,
} from 'class-validator';

export class ProductAttributeValueInputDto {
  @ApiProperty({
    example: '11111111-1111-1111-1111-111111111111',
    description: 'Category attribute id',
  })
  @IsUUID()
  attributeId!: string;

  @ApiProperty({
    type: [String],
    example: ['22222222-2222-2222-2222-222222222222'],
    description:
      'Selected option ids. SELECT/BOOLEAN: exactly one. MULTI_SELECT: one or more.',
  })
  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID(undefined, { each: true })
  optionIds!: string[];
}

export class ReplaceProductAttributeValuesDto {
  @ApiProperty({
    type: [ProductAttributeValueInputDto],
    description:
      'Full replacement set for this product. Empty array clears all values.',
  })
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => ProductAttributeValueInputDto)
  items!: ProductAttributeValueInputDto[];
}
