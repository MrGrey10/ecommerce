import { Money } from './money.vo';
import { OrderNumber } from './order-number.vo';

describe('OrderNumber', () => {
  it('pads the sequence to four digits', () => {
    expect(OrderNumber.forYear(2026, 1).value).toBe('AM-2026-0001');
    expect(OrderNumber.forYear(2026, 42).value).toBe('AM-2026-0042');
  });

  it('does not truncate a shop that outgrows four digits', () => {
    expect(OrderNumber.forYear(2026, 12345).value).toBe('AM-2026-12345');
  });

  it('refuses a sequence below one', () => {
    expect(() => OrderNumber.forYear(2026, 0)).toThrow();
  });
});

describe('Money', () => {
  it('holds integer kopiyky', () => {
    expect(Money.kopiyky(4599000).value).toBe(4599000);
  });

  it('refuses a fraction of a kopiyka', () => {
    expect(() => Money.kopiyky(1.5)).toThrow();
  });

  it('refuses a negative amount', () => {
    expect(() => Money.kopiyky(-1)).toThrow();
  });

  it('multiplies and adds without floats', () => {
    expect(Money.kopiyky(4599000).times(3).value).toBe(13797000);
    expect(Money.kopiyky(4599000).plus(Money.kopiyky(8000)).value).toBe(
      4607000,
    );
  });
});
