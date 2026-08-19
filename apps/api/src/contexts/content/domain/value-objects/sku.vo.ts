import { skuSchema } from '@art-mento/shared-types';
import { InvalidContentError } from '../errors/invalid-content.error';

export class Sku {
  private constructor(readonly value: string) {}

  static create(value: string): Sku {
    const result = skuSchema.safeParse(value);

    if (!result.success) {
      throw new InvalidContentError(
        result.error.issues.map((issue) => ({
          path: 'sku',
          message: issue.message,
        })),
      );
    }

    return new Sku(result.data);
  }

  equals(other: Sku): boolean {
    return this.value === other.value;
  }

  toString(): string {
    return this.value;
  }
}
