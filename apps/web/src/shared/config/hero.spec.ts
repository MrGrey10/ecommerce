import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import en from '../../../messages/en.json';
import uk from '../../../messages/uk.json';
import { HERO_SLIDES, heroCopyKey } from './hero';

const PUBLIC = resolve(__dirname, '../../../public');

const MESSAGES = { uk, en } as const;

const resolveKey = (messages: unknown, key: string): unknown =>
  key.split('.').reduce<unknown>((node, part) => {
    if (node && typeof node === 'object' && part in node) {
      return (node as Record<string, unknown>)[part];
    }

    return undefined;
  }, messages);

describe('hero slides', () => {
  it('ships at least one slide', () => {
    expect(HERO_SLIDES.length).toBeGreaterThan(0);
  });

  it('has no duplicate ids', () => {
    const ids = HERO_SLIDES.map((slide) => slide.id);

    expect(new Set(ids).size).toBe(ids.length);
  });

  it('points every media file at something that exists', () => {
    const missing = HERO_SLIDES.flatMap((slide) =>
      [slide.media.src, slide.media.poster]
        .filter((src): src is string => Boolean(src))
        .filter((src) => !existsSync(resolve(PUBLIC, src.replace(/^\//, ''))))
        .map((src) => `${slide.id}: ${src}`),
    );

    expect(missing).toEqual([]);
  });

  it('gives every video slide a poster, so the frame is never blank', () => {
    const withoutPoster = HERO_SLIDES.filter(
      (slide) => slide.media.kind === 'video' && !slide.media.poster,
    ).map((slide) => slide.id);

    expect(withoutPoster).toEqual([]);
  });

  it.each(['uk', 'en'] as const)('writes kicker, headline and cta in %s', (locale) => {
    const missing = HERO_SLIDES.flatMap((slide) =>
      (['kicker', 'headline', 'cta'] as const)
        .filter((field) => typeof resolveKey(MESSAGES[locale], heroCopyKey(slide, field)) !== 'string')
        .map((field) => `${slide.id}.${field}`),
    );

    expect(missing).toEqual([]);
  });
});
