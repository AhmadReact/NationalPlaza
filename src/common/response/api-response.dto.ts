import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * Pagination / request metadata attached to successful list responses.
 */
export class ApiResponseMeta {
  @ApiPropertyOptional({ example: 1, description: 'Current page (1-based)' })
  page?: number;

  @ApiPropertyOptional({ example: 20, description: 'Items per page' })
  limit?: number;

  @ApiPropertyOptional({ example: 100, description: 'Total matching items' })
  total?: number;

  @ApiPropertyOptional({ example: 5, description: 'Total pages' })
  totalPages?: number;

  @ApiPropertyOptional({
    example: true,
    description: 'Whether another page exists',
  })
  hasNextPage?: boolean;

  @ApiPropertyOptional({
    example: false,
    description: 'Whether a previous page exists',
  })
  hasPreviousPage?: boolean;

  [key: string]: unknown;
}

/**
 * Structured field/validation error entry.
 */
export class ApiErrorItem {
  @ApiPropertyOptional({
    example: 'email',
    description: 'Field or property that failed',
  })
  field?: string;

  @ApiProperty({
    example: 'email must be an email',
    description: 'Human-readable error message',
  })
  message!: string;

  @ApiPropertyOptional({
    example: 'VALIDATION_ERROR',
    description: 'Machine-readable error code',
  })
  code?: string;

  [key: string]: unknown;
}

/**
 * Global API response envelope returned by every endpoint.
 */
export class ApiResponseDto<T = unknown> {
  @ApiProperty({ example: true })
  success!: boolean;

  @ApiProperty({ example: 'Request completed successfully' })
  message!: string;

  @ApiPropertyOptional({ nullable: true })
  data!: T | null;

  @ApiPropertyOptional({
    type: [ApiErrorItem],
    nullable: true,
    example: null,
  })
  errors!: ApiErrorItem[] | null;

  @ApiPropertyOptional({
    type: ApiResponseMeta,
    nullable: true,
    example: null,
  })
  meta!: ApiResponseMeta | null;
}
