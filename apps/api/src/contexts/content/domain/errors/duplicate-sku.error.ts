import { ContentError } from './content.errors';

export class DuplicateSkuError extends ContentError {
  readonly code = 'VALIDATION_FAILED';

  constructor(sku: string) {
    super(`sku ${sku} appears twice in one product`, { sku });
  }
}
