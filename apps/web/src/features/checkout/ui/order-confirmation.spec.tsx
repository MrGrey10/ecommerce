import { act, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OrderByToken } from '@art-mento/shared-types';
import messages from '../../../../messages/en.json';
import { OrderConfirmation } from './order-confirmation';

const TOKEN = '05378215-3258-408c-872d-8e5333570324';

const read = (over: Partial<OrderByToken> = {}): OrderByToken => ({
  order: {
    orderNumber: 'AM-2026-0007',
    status: 'pending',
    lines: [],
    subtotalUah: 1055000,
    shippingUah: 8000,
    totalUah: 1063000,
    currency: 'UAH',
    delivery: { method: 'nova-poshta-branch', address: 'Київ, відділення 123' },
    customer: { name: 'Оксана', phone: '+380671234567' },
    placedAt: '2026-08-28T10:00:00.000Z',
  },
  methods: ['liqpay', 'stripe'],
  ...over,
});

const renderPage = (initial: OrderByToken) =>
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <OrderConfirmation initial={initial} token={TOKEN} locale="en" />
    </NextIntlClientProvider>,
  );

describe('OrderConfirmation', () => {
  beforeEach(() => {
    global.fetch = (() =>
      Promise.resolve(new Response(JSON.stringify(read()), { status: 200 }))) as never;
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('offers a button per payment method on a pending order', () => {
    renderPage(read());

    expect(screen.getByRole('button', { name: messages.checkout.method.liqpay })).toBeDefined();
    expect(screen.getByRole('button', { name: messages.checkout.method.stripe })).toBeDefined();
  });

  it('keeps polling a pending order that has no methods yet', async () => {
    vi.useFakeTimers();
    const calls: string[] = [];

    global.fetch = ((url: string) => {
      calls.push(url);

      return Promise.resolve(new Response(JSON.stringify(read({ methods: [] })), { status: 200 }));
    }) as never;

    renderPage(read({ methods: [] }));

    expect(screen.queryByRole('button', { name: messages.checkout.method.liqpay })).toBeNull();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(6000);
    });

    expect(calls).toHaveLength(2);
  });

  it('renders no picker for a paid order', () => {
    renderPage(read({ order: { ...read().order, status: 'paid' }, methods: [] }));

    expect(screen.queryByRole('button', { name: messages.checkout.method.liqpay })).toBeNull();
  });

  it('polls while the order is pending and shows it paid once the webhook lands', async () => {
    vi.useFakeTimers();
    const paid = read({ order: { ...read().order, status: 'paid' }, methods: [] });
    const calls: string[] = [];

    global.fetch = ((url: string) => {
      calls.push(url);

      return Promise.resolve(new Response(JSON.stringify(paid), { status: 200 }));
    }) as never;

    renderPage(read());

    expect(screen.getByText(messages.checkout.awaitingPayment)).toBeDefined();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });

    expect(screen.getByText(messages.checkout.paid)).toBeDefined();
    expect(calls[0]).toBe(`/api/orders/${TOKEN}`);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(9000);
    });

    expect(calls).toHaveLength(1);
  });

  it('shows a cancelled order with nothing left to pay', () => {
    renderPage(read({ order: { ...read().order, status: 'cancelled' }, methods: [] }));

    expect(screen.getByText(messages.checkout.cancelled)).toBeDefined();
    expect(screen.queryByRole('button', { name: messages.checkout.method.liqpay })).toBeNull();
  });

  it('shows the checking copy while the poll is in flight', () => {
    renderPage(read());

    expect(screen.getByText(messages.checkout.checking)).toBeDefined();
  });

  it('tells the buyer to reload once the poll ceiling is reached', async () => {
    vi.useFakeTimers();

    renderPage(read());

    await act(async () => {
      await vi.advanceTimersByTimeAsync(123_000);
    });

    expect(screen.getByText(messages.checkout.checkTimedOut)).toBeDefined();
    expect(screen.queryByText(messages.checkout.checking)).toBeNull();
  });

  it('resyncs to the new order when the token changes under it', () => {
    const first = renderPage(read());

    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('AM-2026-0007');

    first.rerender(
      <NextIntlClientProvider locale="en" messages={messages}>
        <OrderConfirmation
          initial={read({
            order: { ...read().order, orderNumber: 'AM-2026-0099', status: 'paid' },
            methods: [],
          })}
          token="a-different-token"
          locale="en"
        />
      </NextIntlClientProvider>,
    );

    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('AM-2026-0099');
    expect(screen.getByText(messages.checkout.paid)).toBeDefined();
  });
});
