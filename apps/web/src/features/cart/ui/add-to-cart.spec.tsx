import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import type { CartView } from '@art-mento/shared-types';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import messages from '../../../../messages/en.json';
import { useCart } from '../model/store';
import { AddToCart } from './add-to-cart';

const EMPTY: CartView = {
  lines: [],
  itemCount: 0,
  subtotalUah: 0,
  currency: 'UAH',
  issues: [],
  checkoutReady: false,
  updatedAt: '2026-08-22T10:00:00.000Z',
};

const originalFetch = global.fetch;

const renderButton = () =>
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <AddToCart sku="AM-RING-W-16" />
    </NextIntlClientProvider>,
  );

const button = () => screen.getByRole('button', { name: messages.product.addToCart });

describe('AddToCart', () => {
  beforeEach(() => {
    act(() => useCart.setState({ view: EMPTY, status: 'idle' }));
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('offers the button and says nothing while an add can still succeed', () => {
    renderButton();

    expect(button().hasAttribute('disabled')).toBe(false);
    expect(screen.queryByText(messages.cart.unavailable)).toBeNull();
  });

  it('tells the shopper on the product page when the add was refused', async () => {
    global.fetch = (() =>
      Promise.resolve(new Response('{}', { status: 400 }))) as unknown as typeof fetch;
    renderButton();

    await userEvent.click(button());

    expect(await screen.findByText(messages.cart.unavailable)).toBeDefined();
  });

  it('keeps the shopper able to try again', async () => {
    global.fetch = (() =>
      Promise.resolve(new Response('{}', { status: 503 }))) as unknown as typeof fetch;
    renderButton();

    await userEvent.click(button());
    await screen.findByText(messages.cart.unavailable);

    expect(button().hasAttribute('disabled')).toBe(false);
  });

  it('clears the message once an add lands', async () => {
    act(() => useCart.setState({ status: 'unavailable' }));
    renderButton();
    expect(screen.getByText(messages.cart.unavailable)).toBeDefined();
    global.fetch = (() =>
      Promise.resolve(
        new Response(JSON.stringify({ ...EMPTY, itemCount: 1 }), { status: 200 }),
      )) as unknown as typeof fetch;

    await userEvent.click(button());

    expect(screen.queryByText(messages.cart.unavailable)).toBeNull();
  });
});
