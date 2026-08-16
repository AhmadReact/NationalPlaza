import { ApiProperty } from '@nestjs/swagger';
import { AttributeInputType } from '../../../generated/prisma/client';

export class CategoryAttributeOptionResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  attributeId!: string;

  @ApiProperty({ example: '1.5 Ton' })
  label!: string;

  @ApiProperty({ example: '1-5-ton' })
  value!: string;

  @ApiProperty()
  sortOrder!: number;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}

export class CategoryAttributeResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  categoryId!: string;

  @ApiProperty({ example: 'Capacity' })
  name!: string;

  @ApiProperty({ example: 'capacity' })
  slug!: string;

  @ApiProperty({ enum: AttributeInputType })
  inputType!: AttributeInputType;

  @ApiProperty()
  isFilterable!: boolean;

  @ApiProperty()
  isRequired!: boolean;

  @ApiProperty()
  sortOrder!: number;

  @ApiProperty({ type: [CategoryAttributeOptionResponseDto] })
  options!: CategoryAttributeOptionResponseDto[];

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}
