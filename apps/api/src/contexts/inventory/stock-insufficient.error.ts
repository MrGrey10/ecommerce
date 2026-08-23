import { DomainError } from '../../system/errors/domain.error';

export class StockInsufficientError extends DomainError {
  readonly code = 'STOCK_INSUFFICIENT';

  constructor(sku: string, wanted: number, available: number) {
    super(`${sku} has ${available} left, ${wanted} wanted`, {
      sku,
      wanted,
      available,
    });
  }
}
