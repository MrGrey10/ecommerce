import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import { ContentError } from '../../contexts/content/domain/errors/content.errors';

const STATUS_BY_CODE: Record<string, HttpStatus> = {
  VALIDATION_FAILED: HttpStatus.BAD_REQUEST,
  PRICE_CHANGED: HttpStatus.CONFLICT,
  STOCK_INSUFFICIENT: HttpStatus.CONFLICT,
  NOT_FOUND: HttpStatus.NOT_FOUND,
  FORBIDDEN: HttpStatus.FORBIDDEN,
  RATE_LIMITED: HttpStatus.TOO_MANY_REQUESTS,
  INTERNAL: HttpStatus.INTERNAL_SERVER_ERROR,
};

@Catch()
export class DomainErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(DomainErrorFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();

    if (exception instanceof ContentError) {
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

  private codeForStatus(status: number): string {
    const found = Object.entries(STATUS_BY_CODE).find(
      ([, mapped]) => Number(mapped) === Number(status),
    );

    return found?.[0] ?? 'INTERNAL';
  }
}
