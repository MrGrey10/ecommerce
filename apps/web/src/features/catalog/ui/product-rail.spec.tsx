import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ProductListItem } from '@art-mento/shared-types';
import { describe, expect, it } from 'vitest';
import messages from '../../../../messages/uk.json';
import { ProductRail } from './product-rail';

const item = (slug: string, name: string): ProductListItem => ({
  id: slug,
  slug,
  name: { uk: name, en: name },
  type: 'ring',
  metal: 'gold',
  metalColors: ['white'],
  stoneKinds: [],
  stoneColors: [],
  sizes: [],
  fineness: '585',
  fromPriceUah: 100000,
  tags: [],
  card: null,
  defaultSku: `${slug}-SKU`,
});

const PRODUCTS = [item('a', 'Каблучка A'), item('b', 'Каблучка B'), item('c', 'Каблучка C')];

const renderRail = (products = PRODUCTS) =>
  render(
    <NextIntlClientProvider locale="uk" messages={messages}>
      <ProductRail
        products={products}
        locale="uk"
        title={messages.home.bestsellers}
        href="/shop"
      />
    </NextIntlClientProvider>,
  );

describe('ProductRail', () => {
  it('titles the rail', () => {
    renderRail();

    expect(screen.getByRole('heading', { name: messages.home.bestsellers })).toBeTruthy();
  });

  it('shows every product it was given', () => {
    renderRail();

    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(3);
  });

  it('links on to the full list', () => {
    renderRail();

    expect(screen.getByRole('link', { name: messages.home.seeAll })).toHaveProperty(
      'href',
      'http://localhost:3000/uk/shop',
    );
  });

  it('offers arrows to move through the rail', () => {
    renderRail();

    expect(screen.getByRole('button', { name: messages.rail.previous })).toBeTruthy();
    expect(screen.getByRole('button', { name: messages.rail.next })).toBeTruthy();
  });

  it('renders nothing at all when there is nothing to show', () => {
    const { container } = renderRail([]);

    expect(container.firstChild).toBeNull();
  });
});
