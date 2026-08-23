import { ValidationFailedError } from '../../../../system/errors/validation-failed.error';

export class EmptyCartError extends ValidationFailedError {
  constructor() {
    super([{ path: 'cart', message: 'has nothing to order' }]);
  }
}
