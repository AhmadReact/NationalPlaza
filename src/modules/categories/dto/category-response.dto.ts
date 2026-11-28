import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CategorySummaryDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  slug!: string;
}

export class CategoryResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  slug!: string;

  @ApiPropertyOptional()
  description?: string | null;

  @ApiPropertyOptional()
  image?: string | null;

  @ApiPropertyOptional()
  parentId?: string | null;

  @ApiPropertyOptional({ type: CategorySummaryDto })
  parent?: CategorySummaryDto | null;

  @ApiPropertyOptional({ type: [CategorySummaryDto] })
  children?: CategorySummaryDto[];

  @ApiProperty()
  isActive!: boolean;

  @ApiProperty()
  sortOrder!: number;

  @ApiProperty()
  showOnHome!: boolean;

  @ApiProperty()
  homeSortOrder!: number;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}

export class CategoryTreeNodeDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  slug!: string;

  @ApiPropertyOptional()
  description?: string | null;

  @ApiPropertyOptional()
  image?: string | null;

  @ApiProperty()
  isActive!: boolean;

  @ApiProperty()
  sortOrder!: number;

  @ApiProperty()
  showOnHome!: boolean;

  @ApiProperty()
  homeSortOrder!: number;

  @ApiProperty()
  updatedAt!: Date;

  @ApiProperty({ type: [CategoryTreeNodeDto] })
  children!: CategoryTreeNodeDto[];
}
