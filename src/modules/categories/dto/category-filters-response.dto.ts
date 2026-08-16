import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AttributeInputType } from '../../../generated/prisma/client';
import { CategorySummaryDto } from './category-response.dto';

export class CategoryFilterOptionDto {
  @ApiPropertyOptional({
    description: 'Option id for category attributes, or brand id for Brand',
    nullable: true,
  })
  id?: string | null;

  @ApiProperty({ example: '1-5-ton' })
  value!: string;

  @ApiProperty({ example: '1.5 Ton' })
  label!: string;

  @ApiProperty({ example: 12 })
  count!: number;
}

export class CategoryFilterGroupDto {
  @ApiProperty({ enum: ['brand', 'availability', 'attribute'] })
  source!: 'brand' | 'availability' | 'attribute';

  @ApiPropertyOptional({
    description: 'Present when source is attribute',
    nullable: true,
  })
  id?: string | null;

  @ApiProperty({ example: 'capacity' })
  slug!: string;

  @ApiProperty({ example: 'Capacity' })
  name!: string;

  @ApiProperty({ enum: AttributeInputType })
  inputType!: AttributeInputType;

  @ApiProperty({ type: [CategoryFilterOptionDto] })
  options!: CategoryFilterOptionDto[];
}

export class CategoryPriceRangeDto {
  @ApiProperty({ example: 99900, nullable: true })
  min!: number | null;

  @ApiProperty({ example: 320000, nullable: true })
  max!: number | null;
}

export class CategoryFiltersResponseDto {
  @ApiProperty({ type: CategorySummaryDto })
  category!: CategorySummaryDto;

  @ApiProperty({ type: CategoryPriceRangeDto })
  price!: CategoryPriceRangeDto;

  @ApiProperty({ type: [CategoryFilterGroupDto] })
  filters!: CategoryFilterGroupDto[];
}
