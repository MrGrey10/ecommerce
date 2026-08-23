import { DomainError } from '../../../../system/errors/domain.error';

export class OrderNotFoundError extends DomainError {
  readonly code = 'NOT_FOUND';

  constructor(reference: string) {
    super('no order matches that reference', { reference });
  }
}
