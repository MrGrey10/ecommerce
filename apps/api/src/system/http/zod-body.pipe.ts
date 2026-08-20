import { Injectable, PipeTransform } from '@nestjs/common';
import type { ZodType } from 'zod';
import { InvalidContentError } from '../../contexts/content/domain/errors/invalid-content.error';

@Injectable()
export class ZodBodyPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodType<T>) {}

  transform(value: unknown): T {
    const result = this.schema.safeParse(value);

    if (!result.success) {
      throw new InvalidContentError(
        result.error.issues.map((issue) => ({
          path: issue.path.map(String).join('.'),
          message: issue.message,
        })),
      );
    }

    return result.data;
  }
}
