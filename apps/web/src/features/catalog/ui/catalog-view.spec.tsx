import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import type { ProductListItem } from '@art-mento/shared-types';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import messages from '../../../../messages/uk.json';
import { CatalogView } from './catalog-view';

const route = vi.hoisted(() => ({ query: '', replaced: [] as string[] }));

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(route.query),
  usePathname: () => '/uk/shop',
  useRouter: () => ({
    replace: (url: string) => {
      route.replaced.push(url);
      route.query = url.split('?')[1] ?? '';
    },
  }),
}));

const product = (over: Partial<ProductListItem>): ProductListItem => ({
  id: over.slug ?? 'id',
  slug: 'item',
  name: { uk: 'Прикраса', en: 'Piece' },
  type: 'ring',
  metal: 'gold',
  metalColors: ['white'],
  fineness: '585',
  stoneKinds: [],
  stoneColors: [],
  sizes: [],
  tags: [],
  fromPriceUah: 1000000,
  card: null,
  defaultSku: 'SKU',
  ...over,
});

const PRODUCTS = [
  product({ slug: 'gold-ring', name: { uk: 'Золота каблучка', en: 'Gold ring' } }),
  product({
    slug: 'silver-chain',
    name: { uk: 'Срібний ланцюжок', en: 'Silver chain' },
    metal: 'silver',
    fineness: '925',
    fromPriceUah: 200000,
  }),
];

const renderCatalog = (products = PRODUCTS) =>
  render(
    <NextIntlClientProvider locale="uk" messages={messages}>
      <CatalogView products={products} locale="uk" />
    </NextIntlClientProvider>,
  );

const rail = () => screen.getByRole('complementary', { name: messages.facet.title });

describe('CatalogView', () => {
  beforeEach(() => {
    route.query = '';
    route.replaced = [];
  });

  it('shows the whole catalogue before anything is filtered', () => {
    renderCatalog();

    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(2);
  });

  it('names each facet group', () => {
    renderCatalog();

    expect(within(rail()).getByText(messages.facet.group.metal)).toBeTruthy();
    expect(within(rail()).getByText(messages.facet.group.price)).toBeTruthy();
  });

  it('writes the count of matching products beside each value', () => {
    renderCatalog();

    const gold = within(rail()).getByRole('checkbox', {
      name: new RegExp(messages.spec.metalGold),
    });

    expect(gold.textContent).toContain('1');
  });

  it('puts the chosen filter in the query string', async () => {
    const user = userEvent.setup();
    renderCatalog();

    await user.click(
      within(rail()).getByRole('checkbox', { name: new RegExp(messages.spec.metalGold) }),
    );

    expect(route.replaced.at(-1)).toBe('/uk/shop?metal=gold');
  });

  it('narrows the grid to the chosen filter', async () => {
    const user = userEvent.setup();
    renderCatalog();

    await user.click(
      within(rail()).getByRole('checkbox', { name: new RegExp(messages.spec.metalGold) }),
    );

    await waitFor(() => expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(1));
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Золота каблучка');
  });

  it('shows a chip for every active filter, and clears one when asked', async () => {
    const user = userEvent.setup();
    route.query = 'metal=gold';
    renderCatalog();

    const chip = screen.getByRole('button', {
      name: messages.facet.remove.replace('{label}', messages.spec.metalGold),
    });

    await user.click(chip);

    expect(route.replaced.at(-1)).toBe('/uk/shop');
  });

  it('clears every filter at once', async () => {
    const user = userEvent.setup();
    route.query = 'metal=gold&fineness=585';
    renderCatalog();

    await user.click(screen.getByRole('button', { name: messages.facet.clearAll }));

    expect(route.replaced.at(-1)).toBe('/uk/shop');
  });

  it('explains an empty result and offers a way out', () => {
    route.query = 'metal=gold&fineness=925';
    renderCatalog();

    expect(screen.getByText(messages.shop.noMatches)).toBeTruthy();
    expect(screen.getByRole('button', { name: messages.shop.resetFilters })).toBeTruthy();
  });

  it('counts what the grid shows', () => {
    route.query = 'metal=silver';
    renderCatalog();

    expect(screen.getByText('1 прикраса')).toBeTruthy();
  });

  it('hides the show-more button until there is more to show', () => {
    renderCatalog();

    expect(screen.queryByRole('button', { name: messages.shop.showMore })).toBeNull();
  });

  it('reveals the next page of products on demand', async () => {
    const user = userEvent.setup();
    const many = Array.from({ length: 25 }, (_, index) =>
      product({ slug: `item-${index}`, name: { uk: `Прикраса ${index}`, en: `Piece ${index}` } }),
    );
    renderCatalog(many);

    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(20);

    await user.click(screen.getByRole('button', { name: messages.shop.showMore }));

    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(25);
  });
});
