import { toHryvnia, toKopiyky } from './hryvnia';

describe('toHryvnia', () => {
  it('writes a whole sum with two decimals', () => {
    expect(toHryvnia(1063000)).toBe('10630.00');
  });

  it('pads a remainder under ten kopiyky, so five kopiyky is not five hryvnias', () => {
    expect(toHryvnia(5)).toBe('0.05');
  });

  it('writes one hryvnia and zero', () => {
    expect(toHryvnia(100)).toBe('1.00');
    expect(toHryvnia(0)).toBe('0.00');
  });

  it('refuses a fractional amount, because kopiyky are integers', () => {
    expect(() => toHryvnia(10.5)).toThrow();
  });
});

describe('toKopiyky', () => {
  it('reads back what it wrote', () => {
    expect(toKopiyky(toHryvnia(1063000))).toBe(1063000);
    expect(toKopiyky(toHryvnia(5))).toBe(5);
  });

  it('reads the number LiqPay sends in its callback', () => {
    expect(toKopiyky(10630.0)).toBe(1063000);
    expect(toKopiyky(0.05)).toBe(5);
  });

  it('refuses something that is not an amount', () => {
    expect(() => toKopiyky('ten hryvnias')).toThrow();
  });
});
