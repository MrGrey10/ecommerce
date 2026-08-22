import { DomainError } from '../../system/errors/domain.error';

export class CartLineNotInCartError extends DomainError {
  readonly code = 'NOT_FOUND';

  constructor(sku: string) {
    super(`${sku} is not in this cart`, { sku });
  }
}
