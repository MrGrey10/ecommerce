import { DomainError } from '../../../../system/errors/domain.error';

export class PaymentMethodUnavailableError extends DomainError {
  readonly code = 'CONFLICT';

  constructor(method: string) {
    super('that payment method is not available for this order', { method });
  }
}
