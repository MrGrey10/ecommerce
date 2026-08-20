import { describe, expect, it } from 'vitest';
import { pickLocalized } from './localized';

describe('pickLocalized', () => {
  it('returns the requested locale', () => {
    expect(pickLocalized({ uk: 'Каблучка', en: 'Ring' }, 'uk')).toBe('Каблучка');
  });

  it('falls back to the other locale when one is empty', () => {
    expect(pickLocalized({ uk: '', en: 'Ring' }, 'uk')).toBe('Ring');
  });

  it('returns an empty string when there is nothing to show', () => {
    expect(pickLocalized(null, 'uk')).toBe('');
    expect(pickLocalized(undefined, 'en')).toBe('');
  });
});
