import { act, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import messages from '../../../../messages/en.json';
import { PaymentPicker } from './payment-picker';

const TOKEN = '05378215-3258-408c-872d-8e5333570324';

const liqpay = {
  method: 'liqpay',
  handoff: {
    provider: 'liqpay',
    url: 'https://www.liqpay.ua/api/3/checkout',
    data: 'eyJ2ZXJzaW9uIjozfQ==',
    signature: '5ChGmZ0Lly6BiSauG0Lzn/R7Ew0=',
  },
};

const stripe = { method: 'stripe', url: 'https://checkout.stripe.com/c/pay/cs_test' };

const renderPicker = () =>
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <PaymentPicker token={TOKEN} methods={['liqpay', 'stripe']} locale="en" />
    </NextIntlClientProvider>,
  );

const answer = (body: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

describe('PaymentPicker', () => {
  beforeEach(() => {
    global.fetch = vi.fn(() => answer(liqpay)) as never;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders one button per method with its label', () => {
    renderPicker();

    expect(screen.getByRole('button', { name: messages.checkout.method.liqpay })).toBeDefined();
    expect(screen.getByRole('button', { name: messages.checkout.method.stripe })).toBeDefined();
  });

  it('posts LiqPay to the payment route and submits the hand-off form', async () => {
    const submit = vi
      .spyOn(HTMLFormElement.prototype, 'submit')
      .mockImplementation(() => undefined);
    const { container } = renderPicker();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: messages.checkout.method.liqpay }));
    });

    const [url, init] = vi.mocked(global.fetch).mock.calls[0];
    expect(url).toBe(`/api/orders/${TOKEN}/payment`);
    expect(JSON.parse((init as RequestInit).body as string)).toEqual({
      method: 'liqpay',
      locale: 'en',
    });
    const form = container.querySelector('form') as HTMLFormElement;
    expect(form.getAttribute('action')).toBe(liqpay.handoff.url);
    expect(submit).toHaveBeenCalledTimes(1);
  });

  it('sends the buyer to the Stripe url', async () => {
    const assign = vi.fn();
    vi.stubGlobal('location', { assign });
    global.fetch = vi.fn(() => answer(stripe)) as never;
    renderPicker();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: messages.checkout.method.stripe }));
    });

    expect(assign).toHaveBeenCalledWith(stripe.url);
    vi.unstubAllGlobals();
  });

  it('says the method is unavailable on a conflict and lets the buyer pick again', async () => {
    global.fetch = vi.fn(() => answer({ error: { code: 'CONFLICT' } }, 409)) as never;
    renderPicker();
    const button = screen.getByRole('button', {
      name: messages.checkout.method.stripe,
    }) as HTMLButtonElement;

    await act(async () => {
      fireEvent.click(button);
    });

    expect(screen.getByText(messages.checkout.paymentUnavailable)).toBeDefined();
    expect(button.disabled).toBe(false);
  });

  it('ignores a second click while a request is in flight', async () => {
    let release: (value: Response) => void = () => undefined;
    global.fetch = vi.fn(
      () => new Promise<Response>((resolve) => (release = resolve)),
    ) as never;
    renderPicker();
    const button = screen.getByRole('button', {
      name: messages.checkout.method.stripe,
    }) as HTMLButtonElement;

    await act(async () => {
      fireEvent.click(button);
    });

    expect(button.disabled).toBe(true);
    fireEvent.click(button);
    expect(vi.mocked(global.fetch)).toHaveBeenCalledTimes(1);

    await act(async () => {
      release(new Response(JSON.stringify({ error: {} }), { status: 409 }));
    });
  });

  it('enables the buttons again when the page is restored from the back-forward cache', async () => {
    vi.stubGlobal('location', { assign: vi.fn() });
    global.fetch = vi.fn(() => answer(stripe)) as never;
    renderPicker();
    const button = screen.getByRole('button', {
      name: messages.checkout.method.stripe,
    }) as HTMLButtonElement;

    await act(async () => {
      fireEvent.click(button);
    });
    expect(button.disabled).toBe(true);

    await act(async () => {
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    });

    expect(button.disabled).toBe(false);
    vi.unstubAllGlobals();
  });
});
