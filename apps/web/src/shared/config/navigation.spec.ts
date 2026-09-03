import { describe, expect, it } from 'vitest';
import { productTypeSchema } from '@art-mento/shared-types';
import en from '../../../messages/en.json';
import uk from '../../../messages/uk.json';
import {
  CATALOG_MENU,
  FOOTER_GROUPS,
  PRIMARY_NAV,
  categoryPath,
  localeHref,
  stubSlugs,
  type NavEntry,
} from './navigation';

const MESSAGES = { uk, en } as const;

const allEntries = (): NavEntry[] => [
  ...PRIMARY_NAV,
  ...CATALOG_MENU,
  ...FOOTER_GROUPS.flatMap((group) => group.items),
];

const resolve = (messages: unknown, key: string): unknown =>
  key.split('.').reduce<unknown>((node, part) => {
    if (node && typeof node === 'object' && part in node) {
      return (node as Record<string, unknown>)[part];
    }

    return undefined;
  }, messages);

describe('localeHref', () => {
  it('prefixes the locale and keeps the query string', () => {
    expect(localeHref('en', '/shop?type=ring')).toBe('/en/shop?type=ring');
  });

  it('renders the root as a bare locale path', () => {
    expect(localeHref('uk', '/')).toBe('/uk');
  });
});

describe('navigation manifest', () => {
  it('has no duplicate targets inside one list', () => {
    const lists: NavEntry[][] = [
      PRIMARY_NAV,
      CATALOG_MENU,
      ...FOOTER_GROUPS.map((group) => group.items),
    ];

    for (const list of lists) {
      const hrefs = list.map((entry) => entry.href);

      expect(new Set(hrefs).size).toBe(hrefs.length);
    }
  });

  it('agrees on status wherever a target repeats', () => {
    const byHref = new Map<string, NavEntry>();

    for (const entry of allEntries()) {
      const seen = byHref.get(entry.href);

      if (seen) {
        expect({ href: entry.href, status: entry.status }).toEqual({
          href: seen.href,
          status: seen.status,
        });
      }

      byHref.set(entry.href, entry);
    }
  });

  it('offers every product type in the catalog menu', () => {
    const types = productTypeSchema.options.map((type) => categoryPath(type));

    expect(CATALOG_MENU.map((entry) => entry.href)).toEqual(
      expect.arrayContaining(types),
    );
  });

  it.each(['uk', 'en'] as const)('labels every entry in %s', (locale) => {
    const missing = allEntries()
      .filter((entry) => typeof resolve(MESSAGES[locale], entry.labelKey) !== 'string')
      .map((entry) => entry.labelKey);

    expect(missing).toEqual([]);
  });

  it.each(['uk', 'en'] as const)('names every footer group in %s', (locale) => {
    const missing = FOOTER_GROUPS.filter(
      (group) => typeof resolve(MESSAGES[locale], group.labelKey) !== 'string',
    ).map((group) => group.labelKey);

    expect(missing).toEqual([]);
  });

  it.each(['uk', 'en'] as const)('gives every stub page a title and an intro in %s', (locale) => {
    const missing = allEntries()
      .filter((entry) => entry.status === 'stub')
      .filter(
        (entry) =>
          typeof resolve(MESSAGES[locale], `${entry.copyKey}.title`) !== 'string' ||
          typeof resolve(MESSAGES[locale], `${entry.copyKey}.intro`) !== 'string',
      )
      .map((entry) => entry.href);

    expect(missing).toEqual([]);
  });

  it('gives every stub entry the copy key its page reads', () => {
    const withoutCopy = allEntries()
      .filter((entry) => entry.status === 'stub' && !entry.copyKey)
      .map((entry) => entry.href);

    expect(withoutCopy).toEqual([]);
  });
});

describe('stubSlugs', () => {
  it('collects the slugs of one section', () => {
    expect(stubSlugs('guides')).toContain('ring-size');
  });

  it('returns slugs that match their section path', () => {
    for (const section of ['guides', 'help', 'legal'] as const) {
      for (const slug of stubSlugs(section)) {
        expect(allEntries().map((entry) => entry.href)).toContain(`/${section}/${slug}`);
      }
    }
  });

  it('never returns a nested slug', () => {
    const nested = (['guides', 'help', 'legal'] as const).flatMap((section) =>
      stubSlugs(section).filter((slug) => slug.includes('/')),
    );

    expect(nested).toEqual([]);
  });
});
