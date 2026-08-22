import { DomainError } from '../../system/errors/domain.error';

export class CartStoreUnavailableError extends DomainError {
  readonly code = 'SERVICE_UNAVAILABLE';

  constructor(cause: unknown) {
    super('the cart store is unreachable', {
      reason: cause instanceof Error ? cause.message : String(cause),
    });
  }
}
