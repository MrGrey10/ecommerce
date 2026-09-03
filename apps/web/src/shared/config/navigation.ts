import type { Locale, ProductType } from '@art-mento/shared-types';
import { productTypeSchema } from '@art-mento/shared-types';

export type NavStatus = 'live' | 'stub';

export const STUB_SECTIONS = ['guides', 'help', 'legal'] as const;

export type StubSection = (typeof STUB_SECTIONS)[number];

export interface NavEntry {
  labelKey: string;
  href: string;
  status: NavStatus;
  copyKey?: string;
}

export interface NavGroup {
  labelKey: string;
  items: NavEntry[];
}

const stub = (section: string, slug: string, copyName: string): NavEntry => ({
  labelKey: `page.${section}.${copyName}.label`,
  href: `/${section}/${slug}`,
  status: 'stub',
  copyKey: `page.${section}.${copyName}`,
});

const page = (slug: string, copyName: string): NavEntry => ({
  labelKey: `page.${copyName}.label`,
  href: `/${slug}`,
  status: 'stub',
  copyKey: `page.${copyName}`,
});

const SHOP_ALL: NavEntry = { labelKey: 'menu.all', href: '/shop', status: 'live' };

const OUTLET: NavEntry = { labelKey: 'nav.outlet', href: '/shop?tag=outlet', status: 'live' };

export const CATEGORY_SLUG: Record<ProductType, string> = {
  ring: 'rings',
  earrings: 'earrings',
  necklace: 'necklaces',
  pendant: 'pendants',
  bracelet: 'bracelets',
  chain: 'chains',
  other: 'other',
};

export const categoryPath = (type: ProductType): string => `/shop/${CATEGORY_SLUG[type]}`;

export const typeOfCategory = (slug: string): ProductType | undefined =>
  (Object.keys(CATEGORY_SLUG) as ProductType[]).find((type) => CATEGORY_SLUG[type] === slug);

const TYPE_ENTRIES: NavEntry[] = productTypeSchema.options.map((type) => ({
  labelKey: `menu.type.${type}`,
  href: categoryPath(type),
  status: 'live',
}));

export const CATALOG_MENU: NavEntry[] = [...TYPE_ENTRIES, SHOP_ALL, OUTLET];

export const PRIMARY_NAV: NavEntry[] = [
  { labelKey: 'nav.catalog', href: '/shop', status: 'live' },
  page('collections', 'collections'),
  page('guides', 'guides'),
];

export const FOOTER_GROUPS: NavGroup[] = [
  {
    labelKey: 'footer.group.catalog',
    items: [...TYPE_ENTRIES, OUTLET],
  },
  {
    labelKey: 'footer.group.help',
    items: [
      stub('help', 'delivery-payment', 'deliveryPayment'),
      stub('help', 'exchange-returns', 'exchangeReturns'),
      stub('help', 'warranty', 'warranty'),
      stub('help', 'packaging', 'packaging'),
      stub('help', 'faq', 'faq'),
    ],
  },
  {
    labelKey: 'footer.group.guides',
    items: [
      stub('guides', 'ring-size', 'ringSize'),
      stub('guides', 'chain-length', 'chainLength'),
      stub('guides', 'carat', 'carat'),
      stub('guides', 'materials', 'materials'),
      stub('guides', 'jewelry-care', 'jewelryCare'),
      stub('guides', 'engraving', 'engraving'),
    ],
  },
  {
    labelKey: 'footer.group.about',
    items: [page('about', 'about'), page('contact', 'contact'), page('corporate-orders', 'corporateOrders')],
  },
  {
    labelKey: 'footer.group.legal',
    items: [
      stub('legal', 'public-offer', 'publicOffer'),
      stub('legal', 'terms', 'terms'),
      stub('legal', 'privacy', 'privacy'),
      stub('legal', 'cookies', 'cookies'),
    ],
  },
];

const ALL_ENTRIES: NavEntry[] = [
  ...PRIMARY_NAV,
  ...CATALOG_MENU,
  ...FOOTER_GROUPS.flatMap((group) => group.items),
];

export const stubSlugs = (section: StubSection): string[] => {
  const prefix = `/${section}/`;

  return Array.from(
    new Set(
      ALL_ENTRIES.filter((entry) => entry.status === 'stub' && entry.href.startsWith(prefix)).map(
        (entry) => entry.href.slice(prefix.length),
      ),
    ),
  );
};

export const stubEntry = (section: StubSection, slug: string): NavEntry | undefined =>
  ALL_ENTRIES.find((entry) => entry.href === `/${section}/${slug}`);

export const localeHref = (locale: Locale, href: string): string =>
  href === '/' ? `/${locale}` : `/${locale}${href}`;
