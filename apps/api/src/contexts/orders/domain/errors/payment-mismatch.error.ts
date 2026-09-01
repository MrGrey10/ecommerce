import { DomainError } from '../../../../system/errors/domain.error';

export class PaymentMismatchError extends DomainError {
  readonly code = 'CONFLICT';

  constructor(
    orderNumber: string,
    expectedUah: number,
    paidUah: number,
    currency: string,
  ) {
    super(`the payment for ${orderNumber} does not match what it costs`, {
      orderNumber,
      expectedUah,
      paidUah,
      currency,
    });
  }
}
