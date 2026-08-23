export class Money {
  private constructor(readonly value: number) {}

  static kopiyky(value: number): Money {
    if (!Number.isInteger(value)) {
      throw new Error(`money must be integer kopiyky, got ${value}`);
    }

    if (value < 0) {
      throw new Error(`money must not be negative, got ${value}`);
    }

    return new Money(value);
  }

  times(quantity: number): Money {
    return Money.kopiyky(this.value * quantity);
  }

  plus(other: Money): Money {
    return Money.kopiyky(this.value + other.value);
  }
}
