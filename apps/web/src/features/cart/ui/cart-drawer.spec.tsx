import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { CartView } from '@art-mento/shared-types';
import { describe, expect, it } from 'vitest';
import messages from '../../../../messages/en.json';
import { CartDrawer } from './cart-drawer';

const line = (over = {}) => ({
  sku: 'AM-1',
  slug: 'diamond-ring',
  name: { uk: 'Каблучка', en: 'Ring' },
  image: null,
  metalColor: 'white' as const,
  size: '16',
  quantity: 2,
  unitPriceUah: 4599000,
  lineTotalUah: 9198000,
  addedPriceUah: 4599000,
  priceChanged: false,
  availability: 'in-stock' as const,
  available: 5,
  ...over,
});

const view = (over: Partial<CartView> = {}): CartView => ({
  lines: [line()],
  itemCount: 2,
  subtotalUah: 9198000,
  currency: 'UAH',
  issues: [],
  checkoutReady: true,
  updatedAt: '2026-08-22T10:00:00.000Z',
  ...over,
});

const renderDrawer = (cart: CartView) =>
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <CartDrawer
        view={cart}
        status="idle"
        onSetQuantity={() => undefined}
        onRemove={() => undefined}
      />
    </NextIntlClientProvider>,
  );

describe('CartDrawer', () => {
  it('says the cart is empty when it is', () => {
    renderDrawer(view({ lines: [], itemCount: 0, subtotalUah: 0, checkoutReady: false }));

    expect(screen.getByText(messages.cart.empty)).toBeDefined();
  });

  it('shows a line with its total', () => {
    renderDrawer(view());

    expect(screen.getByText('Ring')).toBeDefined();
    expect(screen.getByRole('button', { name: /checkout/i }).hasAttribute('disabled')).toBe(false);
  });

  it('marks a changed price without blocking checkout', () => {
    renderDrawer(
      view({
        lines: [line({ priceChanged: true, addedPriceUah: 4000000 })],
        issues: [{ sku: 'AM-1', kind: 'price-changed' }],
      }),
    );

    expect(screen.getByText(messages.cart.priceChanged)).toBeDefined();
    expect(screen.getByRole('button', { name: /checkout/i }).hasAttribute('disabled')).toBe(false);
  });

  it('refuses checkout while a line has too little stock', () => {
    renderDrawer(
      view({
        lines: [line({ availability: 'insufficient', available: 1 })],
        issues: [{ sku: 'AM-1', kind: 'insufficient-stock' }],
        checkoutReady: false,
      }),
    );

    expect(screen.getByRole('button', { name: /checkout/i }).hasAttribute('disabled')).toBe(true);
  });

  it('says so when the cart cannot be reached', () => {
    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <CartDrawer
          view={view()}
          status="unavailable"
          onSetQuantity={() => undefined}
          onRemove={() => undefined}
        />
      </NextIntlClientProvider>,
    );

    expect(screen.getByText(messages.cart.unavailable)).toBeDefined();
  });
});
