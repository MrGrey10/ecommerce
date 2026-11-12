export const STRIPE_E2E_WEBHOOK_SECRET = 'whsec_e2e_secret';

const overrides: Record<string, string> = {
  PAYMENT_METHODS: 'liqpay,stripe',
  STRIPE_SECRET_KEY: 'sk_test_e2e',
  STRIPE_WEBHOOK_SECRET: STRIPE_E2E_WEBHOOK_SECRET,
};

const saved = Object.keys(overrides).map(
  (key) => [key, process.env[key]] as const,
);

Object.assign(process.env, overrides);

export const restoreStripeEnv = (): void => {
  for (const [key, value] of saved) {
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
};
