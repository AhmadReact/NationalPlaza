import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable, map } from 'rxjs';
import { ApiResponseDto } from '../response/api-response.dto';
import { ApiResponse } from '../response/api-response.helper';

/**
 * Wraps every successful controller result in the global API envelope.
 * Skips wrapping when the handler already returned an ApiResponseDto.
 */
@Injectable()
export class TransformInterceptor<T> implements NestInterceptor<
  T,
  ApiResponseDto<T>
> {
  intercept(
    _context: ExecutionContext,
    next: CallHandler<T>,
  ): Observable<ApiResponseDto<T>> {
    return next.handle().pipe(
      map((data) => {
        if (ApiResponse.isApiResponse(data)) {
          return data as ApiResponseDto<T>;
        }

        return ApiResponse.success(
          data ?? null,
          'Success',
        ) as ApiResponseDto<T>;
      }),
    );
  }
}
