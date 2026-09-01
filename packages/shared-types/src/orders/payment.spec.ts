import { LIQPAY_CHECKOUT_URL, paymentHandoffSchema } from './payment';

const handoff = (over: Record<string, unknown> = {}) => ({
  provider: 'liqpay',
  url: LIQPAY_CHECKOUT_URL,
  data: 'eyJ2ZXJzaW9uIjozfQ==',
  signature: '5ChGmZ0Lly6BiSauG0Lzn/R7Ew0=',
  ...over,
});

describe('paymentHandoffSchema', () => {
  it('accepts the hand-off the api mints', () => {
    expect(paymentHandoffSchema.parse(handoff())).toEqual(handoff());
  });

  it('refuses a provider we have no rail for', () => {
    expect(paymentHandoffSchema.safeParse(handoff({ provider: 'stripe' })).success).toBe(false);
  });

  it('refuses any url but LiqPay checkout, so a swapped host cannot collect a payment', () => {
    expect(
      paymentHandoffSchema.safeParse(handoff({ url: 'https://liqpay.example.com/api/3/checkout' }))
        .success,
    ).toBe(false);
  });

  it('refuses an empty signature', () => {
    expect(paymentHandoffSchema.safeParse(handoff({ signature: '' })).success).toBe(false);
  });
});
