import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CartView } from '@art-mento/shared-types';
import messages from '../../../../messages/en.json';
import { useCheckout } from '../model/store';
import { CheckoutForm } from './checkout-form';

const { push } = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

const view: CartView = {
  lines: [
    {
      sku: 'AM-1',
      slug: 'diamond-ring',
      name: { uk: 'Каблучка', en: 'Ring' },
      image: null,
      metalColor: 'white',
      size: '16',
      quantity: 1,
      unitPriceUah: 4599000,
      lineTotalUah: 4599000,
      addedPriceUah: 4599000,
      priceChanged: false,
      availability: 'in-stock',
      available: 3,
    },
  ],
  itemCount: 1,
  subtotalUah: 4599000,
  currency: 'UAH',
  issues: [],
  checkoutReady: true,
  updatedAt: '2026-08-23T10:00:00.000Z',
};

const renderForm = (over: Partial<CartView> = {}) =>
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <CheckoutForm cart={{ ...view, ...over }} locale="en" />
    </NextIntlClientProvider>,
  );

const field = (label: string): HTMLInputElement =>
  screen.getByLabelText(label) as HTMLInputElement;

describe('CheckoutForm', () => {
  beforeEach(() => {
    global.fetch = (() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            order: { orderNumber: 'AM-2026-0001' },
            confirmationToken: 'b1c2d3e4-f5a6-7890-b1c2-d3e4f5a67890',
          }),
          { status: 201 },
        ),
      )) as unknown as typeof fetch;
  });

  it('adds the delivery price to the total the buyer confirms', () => {
    renderForm();

    expect(screen.getByText('₴46,070')).toBeDefined();
  });

  it('names the fields the buyer has not filled in, and sends nothing', async () => {
    const calls: string[] = [];
    global.fetch = ((_url: string, init: RequestInit) => {
      calls.push(init.body as string);

      return Promise.resolve(new Response('{}', { status: 201 }));
    }) as unknown as typeof fetch;

    renderForm();
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: messages.checkout.place }));

    expect(calls).toEqual([]);
    const alertOf = (label: string) =>
      document.getElementById(field(label).getAttribute('aria-describedby') ?? '')?.textContent;

    expect(alertOf(messages.checkout.name)).toBe(
      messages.validation.tooShort.replace('{min}', '2'),
    );
    expect(alertOf(messages.checkout.phone)).toBe(messages.validation.phone);
    expect(alertOf(messages.checkout.address)).toBe(
      messages.validation.tooShort.replace('{min}', '4'),
    );
  });

  it('spells out the phone format when the number is malformed', async () => {
    renderForm();
    const user = userEvent.setup();

    await user.type(field(messages.checkout.name), 'Оксана Левченко');
    await user.type(field(messages.checkout.phone), '0671234567');
    await user.type(field(messages.checkout.address), 'Київ, відділення 1');
    await user.click(screen.getByRole('button', { name: messages.checkout.place }));

    expect(screen.getByText(messages.validation.phone)).toBeDefined();
  });

  it('accepts an order with no email, because email is optional', async () => {
    const calls: string[] = [];
    global.fetch = ((_url: string, init: RequestInit) => {
      calls.push(init.body as string);

      return Promise.resolve(
        new Response(
          JSON.stringify({ order: { orderNumber: 'AM-2026-0001' }, confirmationToken: 'b1c2' }),
          { status: 201 },
        ),
      );
    }) as unknown as typeof fetch;

    renderForm();
    const user = userEvent.setup();

    await user.type(field(messages.checkout.name), 'Оксана Левченко');
    await user.type(field(messages.checkout.phone), '+380671234567');
    await user.type(field(messages.checkout.address), 'Київ, відділення 1');
    await user.click(screen.getByRole('button', { name: messages.checkout.place }));

    expect(calls).toHaveLength(1);
    expect(JSON.parse(calls[0]) as { customerEmail?: string }).not.toHaveProperty('customerEmail');
  });

  it('rejects an email that is present but malformed', async () => {
    renderForm();
    const user = userEvent.setup();

    await user.type(field(messages.checkout.name), 'Оксана Левченко');
    await user.type(field(messages.checkout.phone), '+380671234567');
    await user.type(field(messages.checkout.email), 'not-an-email');
    await user.type(field(messages.checkout.address), 'Київ, відділення 1');
    await user.click(screen.getByRole('button', { name: messages.checkout.place }));

    expect(screen.getByText(messages.validation.email)).toBeDefined();
  });

  it('clears a field error as soon as the buyer fixes it', async () => {
    renderForm();
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: messages.checkout.place }));
    await user.type(field(messages.checkout.name), 'Оксана Левченко');
    await user.tab();

    expect(field(messages.checkout.name).getAttribute('aria-invalid')).toBeNull();
  });

  it('lands a server validation complaint on the field it is about', async () => {
    global.fetch = (() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            error: {
              code: 'VALIDATION_FAILED',
              message: 'invalid',
              details: {
                issues: [{ path: 'customerPhone', message: 'bad phone' }],
              },
            },
          }),
          { status: 400 },
        ),
      )) as unknown as typeof fetch;

    renderForm();
    const user = userEvent.setup();

    await user.type(field(messages.checkout.name), 'Оксана Левченко');
    await user.type(field(messages.checkout.phone), '+380671234567');
    await user.type(field(messages.checkout.address), 'Київ, відділення 1');
    await user.click(screen.getByRole('button', { name: messages.checkout.place }));

    expect(await screen.findByText(messages.validation.invalid)).toBeDefined();
  });

  it('does not replay a server complaint after the form consumed it', async () => {
    global.fetch = (() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            error: {
              code: 'VALIDATION_FAILED',
              message: 'invalid',
              details: { issues: [{ path: 'customerPhone', message: 'bad phone' }] },
            },
          }),
          { status: 400 },
        ),
      )) as unknown as typeof fetch;

    renderForm();
    const user = userEvent.setup();

    await user.type(field(messages.checkout.name), 'Оксана Левченко');
    await user.type(field(messages.checkout.phone), '+380671234567');
    await user.type(field(messages.checkout.address), 'Київ, відділення 1');
    await user.click(screen.getByRole('button', { name: messages.checkout.place }));
    await screen.findByText(messages.validation.invalid);

    expect(useCheckout.getState().fieldIssues).toEqual({});
  });

  it('drops a server complaint once the buyer corrects the field', async () => {
    global.fetch = (() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            error: {
              code: 'VALIDATION_FAILED',
              message: 'invalid',
              details: {
                issues: [{ path: 'customerPhone', message: 'bad phone' }],
              },
            },
          }),
          { status: 400 },
        ),
      )) as unknown as typeof fetch;

    renderForm();
    const user = userEvent.setup();

    await user.type(field(messages.checkout.name), 'Оксана Левченко');
    await user.type(field(messages.checkout.phone), '+380671234567');
    await user.type(field(messages.checkout.address), 'Київ, відділення 1');
    await user.click(screen.getByRole('button', { name: messages.checkout.place }));
    await screen.findByText(messages.validation.invalid);

    await user.clear(field(messages.checkout.phone));
    await user.type(field(messages.checkout.phone), '+380671234568');
    await user.tab();

    expect(screen.queryByText(messages.validation.invalid)).toBeNull();
  });

  it('moves focus to the first invalid field when submit is refused', async () => {
    renderForm();
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: messages.checkout.place }));

    expect(document.activeElement).toBe(field(messages.checkout.name));
  });

  it('sends the total it displayed, so the server can refuse a stale one', async () => {
    const calls: string[] = [];
    global.fetch = ((_url: string, init: RequestInit) => {
      calls.push(init.body as string);

      return Promise.resolve(
        new Response(
          JSON.stringify({ order: { orderNumber: 'AM-2026-0001' }, confirmationToken: 'b1c2' }),
          { status: 201 },
        ),
      );
    }) as unknown as typeof fetch;

    renderForm();
    const user = userEvent.setup();
    await user.type(field(messages.checkout.name), 'Оксана Левченко');
    await user.type(field(messages.checkout.phone), '+380671234567');
    await user.type(field(messages.checkout.address), 'Київ, відділення 1');
    await user.click(screen.getByRole('button', { name: messages.checkout.place }));

    expect(JSON.parse(calls[0]) as { expectedTotalUah: number }).toMatchObject({
      expectedTotalUah: 4607000,
    });
    expect(push).toHaveBeenCalledWith('/en/order/b1c2?pay=1');
  });

  it('re-renders in place when the price changed, keeping what was typed', async () => {
    global.fetch = (() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            error: {
              code: 'PRICE_CHANGED',
              message: 'changed',
              details: {
                lines: [{ sku: 'AM-1', wasUah: 4599000, nowUah: 4699000 }],
                actualTotalUah: 4707000,
              },
            },
          }),
          { status: 409 },
        ),
      )) as unknown as typeof fetch;

    renderForm();
    const user = userEvent.setup();
    await user.type(field(messages.checkout.name), 'Оксана Левченко');
    await user.type(field(messages.checkout.phone), '+380671234567');
    await user.type(field(messages.checkout.address), 'Київ, відділення 1');
    await user.click(screen.getByRole('button', { name: messages.checkout.place }));

    expect(await screen.findByText(messages.checkout.priceChanged)).toBeDefined();
    expect(field(messages.checkout.name).value).toBe('Оксана Левченко');
    expect(screen.getByText('₴47,070')).toBeDefined();
  });

  it('says so when there is nothing to order', () => {
    renderForm({ lines: [], itemCount: 0, subtotalUah: 0, checkoutReady: false });

    expect(screen.getByText(messages.checkout.empty)).toBeDefined();
    expect(
      screen.getByRole('button', { name: messages.checkout.place }).hasAttribute('disabled'),
    ).toBe(true);
  });
});
