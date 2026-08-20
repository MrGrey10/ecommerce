import { describe, expect, it } from 'vitest';
import { discountPercent, formatUah } from './money';

describe('formatUah', () => {
  it('renders whole hryvnia without decimals, grouped with the non-breaking spaces uk-UA uses', () => {
    expect(formatUah(5299000, 'uk')).toBe('52\u00a0990\u00a0₴');
  });

  it('keeps kopiyky when the price has them', () => {
    expect(formatUah(5299050, 'uk')).toBe('52\u00a0990,50\u00a0₴');
  });

  it('formats for english readers with the same currency', () => {
    expect(formatUah(289000, 'en')).toBe('₴2,890');
  });

  it('handles zero', () => {
    expect(formatUah(0, 'uk')).toBe('0\u00a0₴');
  });
});

describe('discountPercent', () => {
  it('rounds a discount down so we never overstate it', () => {
    expect(discountPercent(189000, 249000)).toBe(24);
  });

  it('returns null without an old price', () => {
    expect(discountPercent(189000, null)).toBeNull();
  });

  it('returns null when the old price is not higher', () => {
    expect(discountPercent(189000, 189000)).toBeNull();
    expect(discountPercent(189000, 100000)).toBeNull();
  });
});
