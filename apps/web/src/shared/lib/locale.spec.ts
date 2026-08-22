import { describe, expect, it } from 'vitest';
import { localeOf } from './locale';

describe('localeOf', () => {
  it('keeps a locale the app actually serves', () => {
    expect(localeOf('en')).toBe('en');
    expect(localeOf('uk')).toBe('uk');
  });

  it('falls back to the default locale for anything else', () => {
    expect(localeOf('de')).toBe('uk');
    expect(localeOf('')).toBe('uk');
  });
});
