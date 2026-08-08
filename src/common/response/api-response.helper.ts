import {
  ApiErrorItem,
  ApiResponseDto,
  ApiResponseMeta,
} from './api-response.dto';

export interface PaginationParams {
  page: number;
  limit: number;
  total: number;
}

/**
 * Reusable factory for the global API response envelope.
 *
 * Controllers may return either raw data (wrapped by TransformInterceptor)
 * or an ApiResponseDto built via these helpers (left as-is).
 */
export class ApiResponse {
  static success<T>(
    data: T,
    message = 'Success',
    meta: ApiResponseMeta | null = null,
  ): ApiResponseDto<T> {
    return {
      success: true,
      message,
      data,
      errors: null,
      meta,
    };
  }

  static created<T>(
    data: T,
    message = 'Created successfully',
    meta: ApiResponseMeta | null = null,
  ): ApiResponseDto<T> {
    return this.success(data, message, meta);
  }

  static updated<T>(
    data: T,
    message = 'Updated successfully',
    meta: ApiResponseMeta | null = null,
  ): ApiResponseDto<T> {
    return this.success(data, message, meta);
  }

  static deleted(
    message = 'Deleted successfully',
    data: unknown = null,
  ): ApiResponseDto {
    return this.success(data, message);
  }

  static message(
    message: string,
    meta: ApiResponseMeta | null = null,
  ): ApiResponseDto<null> {
    return this.success(null, message, meta);
  }

  static paginated<T>(
    data: T[],
    pagination: PaginationParams,
    message = 'Success',
    extraMeta: ApiResponseMeta = {},
  ): ApiResponseDto<T[]> {
    const { page, limit, total } = pagination;
    const totalPages = limit > 0 ? Math.ceil(total / limit) : 0;

    const meta: ApiResponseMeta = {
      page,
      limit,
      total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1,
      ...extraMeta,
    };

    return this.success(data, message, meta);
  }

  static fail(
    message: string,
    errors: ApiErrorItem[] | null = null,
    meta: ApiResponseMeta | null = null,
  ): ApiResponseDto<null> {
    return {
      success: false,
      message,
      data: null,
      errors,
      meta,
    };
  }

  static fromErrors(
    message: string,
    errors: string | string[] | ApiErrorItem[],
    meta: ApiResponseMeta | null = null,
  ): ApiResponseDto<null> {
    return this.fail(message, this.normalizeErrors(errors), meta);
  }

  static normalizeErrors(
    errors: string | string[] | ApiErrorItem[] | null | undefined,
  ): ApiErrorItem[] | null {
    if (errors == null) {
      return null;
    }

    if (typeof errors === 'string') {
      return [{ message: errors }];
    }

    if (!Array.isArray(errors) || errors.length === 0) {
      return null;
    }

    if (typeof errors[0] === 'string') {
      return (errors as string[]).map((message) => ({ message }));
    }

    return errors as ApiErrorItem[];
  }

  static isApiResponse(value: unknown): value is ApiResponseDto {
    return (
      typeof value === 'object' &&
      value !== null &&
      'success' in value &&
      'message' in value &&
      'data' in value &&
      'errors' in value &&
      'meta' in value
    );
  }

  static buildPaginationMeta(params: PaginationParams): ApiResponseMeta {
    const { page, limit, total } = params;
    const totalPages = limit > 0 ? Math.ceil(total / limit) : 0;

    return {
      page,
      limit,
      total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1,
    };
  }
}
