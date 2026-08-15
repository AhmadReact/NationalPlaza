import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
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

export class CreateProductSpecificationDto {
  @ApiProperty({ example: 'RAM' })
  @IsString()
  @IsNotEmpty()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @ApiProperty({ example: '16GB LPDDR5' })
  @IsString()
  @IsNotEmpty()
  @MinLength(1)
  @MaxLength(500)
  value!: string;

  @ApiPropertyOptional({ example: 0, minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

export class CreateProductSpecificationsBulkDto {
  @ApiProperty({
    type: [CreateProductSpecificationDto],
    example: [
      { name: 'RAM', value: '16GB LPDDR5', sortOrder: 0 },
      { name: 'Battery', value: '5000mAh', sortOrder: 1 },
      { name: 'Processor', value: 'Snapdragon 8 Gen 3', sortOrder: 2 },
      { name: 'Camera', value: '50MP + 12MP ultrawide', sortOrder: 3 },
      { name: 'Display', value: '6.7" AMOLED 120Hz', sortOrder: 4 },
      { name: 'Warranty', value: '1 Year', sortOrder: 5 },
    ],
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => CreateProductSpecificationDto)
  items!: CreateProductSpecificationDto[];
}

export class ReplaceProductSpecificationsDto {
  @ApiProperty({
    type: [CreateProductSpecificationDto],
    description:
      'Full replacement set. Existing specs for the product are removed and replaced.',
    example: [
      { name: 'RAM', value: '16GB', sortOrder: 0 },
      { name: 'Battery', value: '5000mAh', sortOrder: 1 },
    ],
  })
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => CreateProductSpecificationDto)
  items!: CreateProductSpecificationDto[];
}

export class UpdateProductSpecificationDto {
  @ApiPropertyOptional({ example: 'RAM' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MinLength(1)
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional({ example: '16GB LPDDR5' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MinLength(1)
  @MaxLength(500)
  value?: string;

  @ApiPropertyOptional({ example: 0, minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

export class ReorderProductSpecificationItemDto {
  @ApiProperty()
  @IsUUID()
  id!: string;

  @ApiProperty({ minimum: 0 })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sortOrder!: number;
}

export class ReorderProductSpecificationsDto {
  @ApiProperty({ type: [ReorderProductSpecificationItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ReorderProductSpecificationItemDto)
  items!: ReorderProductSpecificationItemDto[];
}
