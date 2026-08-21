import { Injectable, PipeTransform } from '@nestjs/common';
import type { ZodType } from 'zod';
import { ValidationFailedError } from '../errors/validation-failed.error';

@Injectable()
export class ZodBodyPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodType<T>) {}

  transform(value: unknown): T {
    const result = this.schema.safeParse(value);

    if (!result.success) {
      throw new ValidationFailedError(
        result.error.issues.map((issue) => ({
          path: issue.path.map(String).join('.'),
          message: issue.message,
        })),
      );
    }

    return result.data;
  }
}
