export class OrderNumber {
  private constructor(readonly value: string) {}

  static forYear(year: number, sequence: number): OrderNumber {
    if (!Number.isInteger(sequence) || sequence < 1) {
      throw new Error(
        `order sequence must be a positive integer, got ${sequence}`,
      );
    }

    return new OrderNumber(`AM-${year}-${String(sequence).padStart(4, '0')}`);
  }

  static restore(value: string): OrderNumber {
    return new OrderNumber(value);
  }
}
