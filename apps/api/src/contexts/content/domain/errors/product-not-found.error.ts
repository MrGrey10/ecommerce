import { ContentError } from './content.errors';

export class ProductNotFoundError extends ContentError {
  readonly code = 'NOT_FOUND';

  constructor(reference: string) {
    super(`product ${reference} does not exist`, { reference });
  }
}
