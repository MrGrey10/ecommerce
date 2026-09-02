import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CATALOG_MENU,
  FOOTER_GROUPS,
  PRIMARY_NAV,
  STUB_SECTIONS,
  stubSlugs,
  type NavEntry,
} from './navigation';

const STOREFRONT = resolve(__dirname, '../../app/[locale]/(storefront)');

const stubEntries = (): NavEntry[] =>
  [...PRIMARY_NAV, ...CATALOG_MENU, ...FOOTER_GROUPS.flatMap((group) => group.items)].filter(
    (entry) => entry.status === 'stub',
  );

const routeFileFor = (href: string): string => {
  const segments = href.split('/').filter(Boolean);

  if (segments.length === 1) {
    return resolve(STOREFRONT, segments[0], 'page.tsx');
  }

  return resolve(STOREFRONT, segments[0], '[slug]', 'page.tsx');
};

describe('stub routes', () => {
  it('has a page for every stub the navigation offers', () => {
    const missing = stubEntries()
      .filter((entry) => !existsSync(routeFileFor(entry.href)))
      .map((entry) => entry.href);

    expect(missing).toEqual([]);
  });

  it('has a section route for every section that carries slugs', () => {
    const missing = STUB_SECTIONS.filter((section) => stubSlugs(section).length > 0).filter(
      (section) => !existsSync(resolve(STOREFRONT, section, '[slug]', 'page.tsx')),
    );

    expect(missing).toEqual([]);
  });
});
