import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request, Response } from 'express';
import { ApiErrorItem, ApiResponseDto } from '../response/api-response.dto';
import { ApiResponse } from '../response/api-response.helper';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  constructor(private readonly configService: ConfigService) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const { statusCode, message, errors } = this.normalizeException(exception);
    const isProduction =
      this.configService.get<string>('nodeEnv') === 'production';

    const body: ApiResponseDto<null> = ApiResponse.fail(message, errors, {
      statusCode,
      path: request.url,
      method: request.method,
      timestamp: new Date().toISOString(),
      ...(!isProduction && exception instanceof Error
        ? { stack: exception.stack }
        : {}),
    });

    this.logger.error(
      `${request.method} ${request.url} → ${statusCode}`,
      exception instanceof Error ? exception.stack : String(exception),
    );

    response.status(statusCode).json(body);
  }

  private normalizeException(exception: unknown): {
    statusCode: number;
    message: string;
    errors: ApiErrorItem[] | null;
  } {
    if (exception instanceof HttpException) {
      const statusCode = exception.getStatus();
      const exceptionResponse = exception.getResponse();

      if (typeof exceptionResponse === 'string') {
        return {
          statusCode,
          message: exceptionResponse,
          errors: [{ message: exceptionResponse, code: exception.name }],
        };
      }

      const responseObj = exceptionResponse as Record<string, unknown>;
      const rawMessage = responseObj.message;
      const errors = ApiResponse.normalizeErrors(
        (rawMessage as string | string[]) ?? exception.message,
      );

      const message = Array.isArray(rawMessage)
        ? 'Validation failed'
        : ((rawMessage as string) ?? exception.message);

      return {
        statusCode,
        message,
        errors: errors?.map((item) => ({
          ...item,
          code: item.code ?? (responseObj.error as string) ?? exception.name,
        })) ?? [{ message, code: exception.name }],
      };
    }

    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'Internal server error',
      errors: [{ message: 'Internal server error', code: 'INTERNAL_ERROR' }],
    };
  }
}
