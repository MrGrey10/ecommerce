import { DomainError } from '../../../../system/errors/domain.error';

export class InvalidTransitionError extends DomainError {
  readonly code = 'CONFLICT';

  constructor(from: string, to: string) {
    super(`an order cannot move from ${from} to ${to}`, { from, to });
  }
}
