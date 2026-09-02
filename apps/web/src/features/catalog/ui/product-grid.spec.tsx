import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ProductListItem } from '@art-mento/shared-types';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import messages from '../../../../messages/uk.json';
import { ProductGrid } from './product-grid';

const query = vi.hoisted(() => ({ current: '' }));

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(query.current),
}));

const item = (overrides: Partial<ProductListItem>): ProductListItem => ({
  id: overrides.slug ?? 'id',
  slug: 'ring-times',
  name: { uk: 'Каблучка Times', en: 'Times ring' },
  type: 'ring',
  metal: 'gold',
  fineness: '585',
  fromPriceUah: 1234500,
  tags: [],
  card: null,
  defaultSku: 'AM-RING-W-16',
  ...overrides,
});

const PRODUCTS: ProductListItem[] = [
  item({ slug: 'ring-times', name: { uk: 'Каблучка Times', en: 'Times ring' } }),
  item({ slug: 'earrings-lume', type: 'earrings', name: { uk: 'Сережки Lume', en: 'Lume earrings' } }),
  item({
    slug: 'chain-rope',
    type: 'chain',
    tags: ['outlet'],
    name: { uk: 'Ланцюжок Rope', en: 'Rope chain' },
  }),
];

const renderGrid = () =>
  render(
    <NextIntlClientProvider locale="uk" messages={messages}>
      <ProductGrid products={PRODUCTS} locale="uk" />
    </NextIntlClientProvider>,
  );

describe('ProductGrid', () => {
  beforeEach(() => {
    query.current = '';
  });

  it('shows the whole catalogue when nothing is asked for', () => {
    renderGrid();

    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(3);
  });

  it('keeps only the asked-for product type', () => {
    query.current = 'type=earrings';
    renderGrid();

    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Сережки Lume');
  });

  it('keeps only the asked-for tag', () => {
    query.current = 'tag=outlet';
    renderGrid();

    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Ланцюжок Rope');
  });

  it('counts what it shows, not what it was given', () => {
    query.current = 'type=ring';
    renderGrid();

    expect(screen.getByText('1 прикраса')).toBeTruthy();
  });

  it('counts the whole catalogue when no filter is set', () => {
    renderGrid();

    expect(screen.getByText('3 прикраси')).toBeTruthy();
  });

  it('explains an empty result instead of showing a blank page', () => {
    query.current = 'type=bracelet';
    renderGrid();

    expect(screen.getByText(messages.shop.empty)).toBeTruthy();
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
  });

  it('ignores a filter value it does not know', () => {
    query.current = 'type=spaceship';
    renderGrid();

    expect(screen.getByText(messages.shop.empty)).toBeTruthy();
  });
});
