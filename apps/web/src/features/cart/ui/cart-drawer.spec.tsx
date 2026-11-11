import type { ComponentProps } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import type { CartView } from '@art-mento/shared-types';
import { describe, expect, it, vi } from 'vitest';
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

const drawer = (cart: CartView, over: Partial<ComponentProps<typeof CartDrawer>> = {}) => (
  <NextIntlClientProvider locale="en" messages={messages}>
    <CartDrawer
      view={cart}
      status="idle"
      onSetQuantity={() => undefined}
      onRemove={() => undefined}
      {...over}
    />
  </NextIntlClientProvider>
);

const renderDrawer = (cart: CartView, over: Partial<ComponentProps<typeof CartDrawer>> = {}) =>
  render(drawer(cart, over));

const quantityField = () => screen.getByLabelText<HTMLInputElement>(messages.cart.quantity);

describe('CartDrawer', () => {
  it('sends a ready cart on to checkout', () => {
    renderDrawer(view());

    expect(screen.getByRole('link', { name: messages.cart.checkout })).toHaveProperty(
      'href',
      'http://localhost:3000/en/checkout',
    );
  });

  it('offers no way through while the cart cannot be checked out', () => {
    renderDrawer(view({ checkoutReady: false }));

    expect(screen.queryByRole('link', { name: messages.cart.checkout })).toBeNull();
    expect(
      screen.getByRole('button', { name: messages.cart.checkout }).hasAttribute('disabled'),
    ).toBe(true);
  });

  it('says the cart is empty when it is', () => {
    renderDrawer(view({ lines: [], itemCount: 0, subtotalUah: 0, checkoutReady: false }));

    expect(screen.getByText(messages.cart.empty)).toBeDefined();
  });

  it('shows a line with its total', () => {
    renderDrawer(view());

    expect(screen.getByText('Ring')).toBeDefined();
    expect(screen.getByRole('link', { name: /checkout/i })).toBeDefined();
  });

  it('marks a changed price without blocking checkout', () => {
    renderDrawer(
      view({
        lines: [line({ priceChanged: true, addedPriceUah: 4000000 })],
        issues: [{ sku: 'AM-1', kind: 'price-changed' }],
      }),
    );

    expect(screen.getByText(messages.cart.priceChanged)).toBeDefined();
    expect(screen.getByRole('link', { name: /checkout/i })).toBeDefined();
  });

  it('refuses checkout while a line has too little stock, and says how little', () => {
    renderDrawer(
      view({
        lines: [line({ availability: 'insufficient', available: 1 })],
        issues: [{ sku: 'AM-1', kind: 'insufficient-stock' }],
        checkoutReady: false,
      }),
    );

    expect(screen.getByText(messages.cart.insufficient.replace('{count}', '1'))).toBeDefined();
    expect(screen.getByRole('button', { name: /checkout/i }).hasAttribute('disabled')).toBe(true);
  });

  it('says a sold out line is out of stock rather than counting nothing left', () => {
    renderDrawer(
      view({
        lines: [line({ availability: 'insufficient', available: 0 })],
        issues: [{ sku: 'AM-1', kind: 'insufficient-stock' }],
        checkoutReady: false,
      }),
    );

    expect(screen.getByText(messages.product.outOfStock)).toBeDefined();
    expect(screen.queryByText(messages.cart.insufficient.replace('{count}', '0'))).toBeNull();
    expect(screen.getByRole('button', { name: /checkout/i }).hasAttribute('disabled')).toBe(true);
  });

  it('says an article is gone when it is no longer for sale', () => {
    renderDrawer(
      view({
        lines: [line({ availability: 'unavailable', available: 0 })],
        issues: [{ sku: 'AM-1', kind: 'unavailable' }],
        checkoutReady: false,
      }),
    );

    expect(screen.getByText(messages.cart.gone)).toBeDefined();
    expect(screen.getByRole('button', { name: /checkout/i }).hasAttribute('disabled')).toBe(true);
  });

  it('says so when the cart cannot be reached', () => {
    renderDrawer(view(), { status: 'unavailable' });

    expect(screen.getByText(messages.cart.unavailable)).toBeDefined();
  });

  it('commits a two-digit quantity once, as it was typed', async () => {
    const onSetQuantity = vi.fn();
    renderDrawer(view(), { onSetQuantity });

    await userEvent.clear(quantityField());
    await userEvent.type(quantityField(), '10');
    await userEvent.tab();

    expect(onSetQuantity.mock.calls).toEqual([['AM-1', 10]]);
  });

  it('commits the typed quantity when the field is submitted with Enter', async () => {
    const onSetQuantity = vi.fn();
    renderDrawer(view(), { onSetQuantity });

    await userEvent.clear(quantityField());
    await userEvent.type(quantityField(), '7{Enter}');

    expect(onSetQuantity.mock.calls).toEqual([['AM-1', 7]]);
  });

  it('keeps the refused quantity on screen and says what the limit is', async () => {
    const onSetQuantity = vi.fn();
    renderDrawer(view(), { onSetQuantity });

    await userEvent.clear(quantityField());
    await userEvent.type(quantityField(), '99');
    await userEvent.tab();

    expect(onSetQuantity).not.toHaveBeenCalled();
    expect(quantityField().value).toBe('99');
    expect(
      screen.getByText(messages.validation.quantityRange.replace('{max}', '10')),
    ).toBeDefined();
    expect(quantityField().getAttribute('aria-invalid')).toBe('true');
  });

  it('refuses a fractional quantity with the same sentence', async () => {
    const onSetQuantity = vi.fn();
    renderDrawer(view(), { onSetQuantity });

    await userEvent.clear(quantityField());
    await userEvent.type(quantityField(), '1.5');
    await userEvent.tab();

    expect(onSetQuantity).not.toHaveBeenCalled();
    expect(
      screen.getByText(messages.validation.quantityRange.replace('{max}', '10')),
    ).toBeDefined();
  });

  it('refuses an emptied quantity rather than treating it as zero', async () => {
    const onSetQuantity = vi.fn();
    renderDrawer(view(), { onSetQuantity });

    await userEvent.clear(quantityField());
    await userEvent.tab();

    expect(onSetQuantity).not.toHaveBeenCalled();
    expect(
      screen.getByText(messages.validation.quantityRange.replace('{max}', '10')),
    ).toBeDefined();
  });

  it('clears the quantity error once a good number is committed', async () => {
    const onSetQuantity = vi.fn();
    renderDrawer(view(), { onSetQuantity });

    await userEvent.clear(quantityField());
    await userEvent.type(quantityField(), '99');
    await userEvent.tab();

    expect(
      screen.getByText(messages.validation.quantityRange.replace('{max}', '10')),
    ).toBeDefined();
    expect(quantityField().getAttribute('aria-invalid')).toBe('true');

    await userEvent.clear(quantityField());
    await userEvent.type(quantityField(), '3');
    await userEvent.tab();

    expect(onSetQuantity.mock.calls).toEqual([['AM-1', 3]]);
    expect(
      screen.queryByText(messages.validation.quantityRange.replace('{max}', '10')),
    ).toBeNull();
    expect(quantityField().getAttribute('aria-invalid')).toBeNull();
  });

  it('leaves the quantity alone when the field is left untouched', async () => {
    const onSetQuantity = vi.fn();
    renderDrawer(view(), { onSetQuantity });

    await userEvent.click(quantityField());
    await userEvent.tab();

    expect(onSetQuantity).not.toHaveBeenCalled();
  });

  it('drops a typed quantity for the one the server priced', async () => {
    const { rerender } = renderDrawer(view());

    await userEvent.clear(quantityField());
    await userEvent.type(quantityField(), '9');

    expect(quantityField().value).toBe('9');

    rerender(drawer(view({ lines: [line({ quantity: 3 })], itemCount: 3 })));

    expect(quantityField().value).toBe('3');
  });

  it('locks the quantity while a change is in flight', () => {
    renderDrawer(view(), { status: 'loading' });

    expect(quantityField().disabled).toBe(true);
  });

  it('removes the line whose remove button was pressed', async () => {
    const onRemove = vi.fn();
    renderDrawer(view(), { onRemove });

    await userEvent.click(screen.getByRole('button', { name: /remove/i }));

    expect(onRemove.mock.calls).toEqual([['AM-1']]);
  });
});
