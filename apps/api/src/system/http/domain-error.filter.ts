import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import { DomainError } from '../errors/domain.error';

const UNAVAILABLE_DRIVER_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ENOTFOUND',
  'ETIMEDOUT',
  'EHOSTUNREACH',
  'EPIPE',
  '57P01',
  '57P03',
  '08006',
  '08001',
]);

const STATUS_BY_CODE: Record<string, HttpStatus> = {
  SERVICE_UNAVAILABLE: HttpStatus.SERVICE_UNAVAILABLE,
  VALIDATION_FAILED: HttpStatus.BAD_REQUEST,
  PRICE_CHANGED: HttpStatus.CONFLICT,
  STOCK_INSUFFICIENT: HttpStatus.CONFLICT,
  CONFLICT: HttpStatus.CONFLICT,
  NOT_FOUND: HttpStatus.NOT_FOUND,
  UNAUTHORIZED: HttpStatus.UNAUTHORIZED,
  FORBIDDEN: HttpStatus.FORBIDDEN,
  RATE_LIMITED: HttpStatus.TOO_MANY_REQUESTS,
  INTERNAL: HttpStatus.INTERNAL_SERVER_ERROR,
};

const CODE_BY_STATUS: Record<number, string> = {
  [HttpStatus.BAD_REQUEST]: 'VALIDATION_FAILED',
  [HttpStatus.UNAUTHORIZED]: 'UNAUTHORIZED',
  [HttpStatus.FORBIDDEN]: 'FORBIDDEN',
  [HttpStatus.NOT_FOUND]: 'NOT_FOUND',
  [HttpStatus.CONFLICT]: 'CONFLICT',
  [HttpStatus.PAYLOAD_TOO_LARGE]: 'VALIDATION_FAILED',
  [HttpStatus.UNSUPPORTED_MEDIA_TYPE]: 'VALIDATION_FAILED',
  [HttpStatus.TOO_MANY_REQUESTS]: 'RATE_LIMITED',
  [HttpStatus.SERVICE_UNAVAILABLE]: 'SERVICE_UNAVAILABLE',
};

@Catch()
export class DomainErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(DomainErrorFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();

    if (exception instanceof DomainError) {
      response
        .status(STATUS_BY_CODE[exception.code] ?? HttpStatus.BAD_REQUEST)
        .json({
          error: {
            code: exception.code,
            message: exception.message,
            details: exception.details,
          },
        });

      return;
    }

    if (this.isConnectionFailure(exception)) {
      this.logger.error(`the database is unreachable: ${String(exception)}`);

      response.status(HttpStatus.SERVICE_UNAVAILABLE).json({
        error: {
          code: 'SERVICE_UNAVAILABLE',
          message: 'the shop cannot reach its database right now',
        },
      });

      return;
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();

      response.status(status).json({
        error: {
          code: this.codeForStatus(status),
          message:
            typeof body === 'string'
              ? body
              : ((body as { message?: string }).message ?? exception.message),
        },
      });

      return;
    }

    this.logger.error(
      exception instanceof Error ? exception.stack : String(exception),
    );

    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      error: { code: 'INTERNAL', message: 'something went wrong on our side' },
    });
  }

  private isConnectionFailure(exception: unknown): boolean {
    const candidates: unknown[] = [exception];

    if (exception instanceof AggregateError) {
      candidates.push(...(exception.errors as unknown[]));
    }

    const driverError = (exception as { driverError?: unknown }).driverError;

    if (driverError) {
      candidates.push(driverError);
    }

    return candidates.some((candidate) => {
      const code = (candidate as { code?: unknown }).code;

      return typeof code === 'string' && UNAVAILABLE_DRIVER_CODES.has(code);
    });
  }

  private codeForStatus(status: number): string {
    return CODE_BY_STATUS[status] ?? 'INTERNAL';
  }
}
