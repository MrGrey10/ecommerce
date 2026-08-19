import { localizedStringSchema, localizedTextSchema } from './localized-string';

describe('localizedStringSchema', () => {
  it('accepts both locales', () => {
    expect(localizedStringSchema.parse({ uk: 'Каблучка', en: 'Ring' })).toEqual({
      uk: 'Каблучка',
      en: 'Ring',
    });
  });

  it('rejects a missing uk value', () => {
    expect(localizedStringSchema.safeParse({ en: 'Ring' }).success).toBe(false);
  });

  it('rejects an empty locale value, because a half-filled name is worse than none', () => {
    expect(localizedStringSchema.safeParse({ uk: '', en: 'Ring' }).success).toBe(false);
  });

  it('trims surrounding whitespace', () => {
    expect(localizedStringSchema.parse({ uk: '  Каблучка ', en: ' Ring' })).toEqual({
      uk: 'Каблучка',
      en: 'Ring',
    });
  });

  it('allows an optional localized text block to be absent per locale', () => {
    expect(localizedTextSchema.parse({ uk: 'Опис', en: '' })).toEqual({ uk: 'Опис', en: '' });
  });
});
