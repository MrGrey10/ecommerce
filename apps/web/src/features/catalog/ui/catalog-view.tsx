'use client';

import { useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { SlidersHorizontal } from 'lucide-react';
import type { Locale, ProductListItem } from '@art-mento/shared-types';
import { pickLocalized } from '@/shared/lib/localized';
import { Button } from '@/shared/ui/button';
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from '@/shared/ui/sheet';
import {
  applyFilters,
  buildFacets,
  parseFilters,
  sortProducts,
  toQuery,
  toggleFilter,
  type FacetKey,
  type Filters,
  type SortOrder,
} from '../model/facets';
import { ActiveFacets } from './active-facets';
import { FacetRail } from './facet-rail';
import { ProductCard } from './product-card';
import { SortSelect } from './sort-select';

const PAGE_SIZE = 20;

const readSort = (params: URLSearchParams): SortOrder | undefined => {
  const value = params.get('sort');

  return value === 'price-asc' || value === 'price-desc' ? value : undefined;
};

export function CatalogView({
  products,
  locale,
  hiddenFacets = [],
}: {
  products: ProductListItem[];
  locale: Locale;
  hiddenFacets?: FacetKey[];
}) {
  const t = useTranslations();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const query = params.toString();

  const [filters, setFilters] = useState<Filters>(() => parseFilters(params));
  const [sort, setSort] = useState<SortOrder | undefined>(() => readSort(params));
  const [shown, setShown] = useState(PAGE_SIZE);
  const [lastQuery, setLastQuery] = useState(query);

  if (query !== lastQuery) {
    const current = new URLSearchParams(query);

    setLastQuery(query);
    setFilters(parseFilters(current));
    setSort(readSort(current));
    setShown(PAGE_SIZE);
  }

  const push = (nextFilters: Filters, nextSort: SortOrder | undefined) => {
    setFilters(nextFilters);
    setSort(nextSort);
    setShown(PAGE_SIZE);

    const next = toQuery(nextFilters, nextSort);

    setLastQuery(next);
    router.replace(next ? `${pathname}?${next}` : pathname, { scroll: false });
  };

  const collectionNames = useMemo(
    () =>
      Object.fromEntries(
        products
          .filter((product) => product.collection)
          .map((product) => [
            product.collection!.slug,
            pickLocalized(product.collection!.name, locale),
          ]),
      ),
    [products, locale],
  );

  const groups = useMemo(
    () => buildFacets(products, filters).filter((group) => !hiddenFacets.includes(group.key)),
    [products, filters, hiddenFacets],
  );

  const matched = useMemo(
    () => sortProducts(applyFilters(products, filters), sort),
    [products, filters, sort],
  );

  const rail = (
    <FacetRail
      groups={groups}
      filters={filters}
      collectionNames={collectionNames}
      onToggle={(key, value) => push(toggleFilter(filters, key, value), sort)}
    />
  );

  return (
    <div className="mt-10 grid gap-10 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-14">
      <div className="hidden lg:block">{rail}</div>

      <div>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="type-micro text-ink-600">{t('shop.count', { count: matched.length })}</p>

          <div className="flex items-center gap-3">
            <Sheet>
              <SheetTrigger asChild>
                <Button variant="outline" size="sm" className="lg:hidden">
                  <SlidersHorizontal aria-hidden className="size-4" />
                  {t('facet.open')}
                </Button>
              </SheetTrigger>

              <SheetContent aria-describedby={undefined} className="max-w-xs">
                <div className="flex items-center justify-between border-b border-ink-300/40 px-6 py-4">
                  <SheetTitle className="type-micro">{t('facet.title')}</SheetTitle>
                  <SheetClose asChild>
                    <Button variant="quiet" size="sm">
                      {t('facet.close')}
                    </Button>
                  </SheetClose>
                </div>

                <div className="px-6 py-4">{rail}</div>

                <div className="mt-auto border-t border-ink-300/40 px-6 py-4">
                  <SheetClose asChild>
                    <Button className="w-full">{t('facet.apply')}</Button>
                  </SheetClose>
                </div>
              </SheetContent>
            </Sheet>

            <SortSelect value={sort} onChange={(next) => push(filters, next)} />
          </div>
        </div>

        <div className="mt-6">
          <ActiveFacets
            filters={filters}
            collectionNames={collectionNames}
            onToggle={(key, value) => push(toggleFilter(filters, key, value), sort)}
            onClear={() => push({}, sort)}
          />
        </div>

        {matched.length === 0 ? (
          <div className="mt-16">
            <p className="text-ink-600">{t('shop.noMatches')}</p>
            <Button variant="outline" size="sm" className="mt-6" onClick={() => push({}, sort)}>
              {t('shop.resetFilters')}
            </Button>
          </div>
        ) : (
          <>
            <div className="mt-8 grid grid-cols-2 gap-x-6 gap-y-14 sm:grid-cols-3">
              {matched.slice(0, shown).map((product) => (
                <ProductCard key={product.id} product={product} locale={locale} />
              ))}
            </div>

            {shown < matched.length ? (
              <div className="mt-14 flex justify-center">
                <Button variant="outline" onClick={() => setShown(shown + PAGE_SIZE)}>
                  {t('shop.showMore')}
                </Button>
              </div>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
