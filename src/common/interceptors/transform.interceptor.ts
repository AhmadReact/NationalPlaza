import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  StreamableFile,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable, map } from 'rxjs';
import { SKIP_TRANSFORM_KEY } from '../decorators/skip-transform.decorator';
import { ApiResponseDto } from '../response/api-response.dto';
import { ApiResponse } from '../response/api-response.helper';

/**
 * Wraps every successful controller result in the global API envelope.
 * Skips wrapping when the handler already returned an ApiResponseDto,
 * a binary download, or is marked with @SkipTransform().
 */
@Injectable()
export class TransformInterceptor<T> implements NestInterceptor<
  T,
  ApiResponseDto<T> | T
> {
  constructor(private readonly reflector: Reflector) {}

  intercept(
    context: ExecutionContext,
    next: CallHandler<T>,
  ): Observable<ApiResponseDto<T> | T> {
    const skip = this.reflector.getAllAndOverride<boolean>(SKIP_TRANSFORM_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    return next.handle().pipe(
      map((data) => {
        const response = context.switchToHttp().getResponse<{
          headersSent?: boolean;
        }>();

        if (skip || response.headersSent) {
          return data;
        }

        if (ApiResponse.isApiResponse(data)) {
          return data as ApiResponseDto<T>;
        }

        if (
          data instanceof StreamableFile ||
          Buffer.isBuffer(data) ||
          data instanceof Uint8Array
        ) {
          return data;
        }

        return ApiResponse.success(
          data ?? null,
          'Success',
        ) as ApiResponseDto<T>;
      }),
    );
  }
}
