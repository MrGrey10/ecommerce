import { DomainError } from '../../../../system/errors/domain.error';

export interface PriceChangedLine {
  sku: string;
  wasUah: number;
  nowUah: number;
}

export class PriceChangedError extends DomainError {
  readonly code = 'PRICE_CHANGED';

  constructor(
    lines: PriceChangedLine[],
    expectedTotalUah: number,
    actualTotalUah: number,
  ) {
    super('the price changed before this order was placed', {
      lines,
      expectedTotalUah,
      actualTotalUah,
    });
  }
}
