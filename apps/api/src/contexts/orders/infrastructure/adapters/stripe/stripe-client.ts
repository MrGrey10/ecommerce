import Stripe from 'stripe';

export type StripeClient = Pick<Stripe, 'checkout' | 'webhooks'>;

export const STRIPE_CLIENT = Symbol('STRIPE_CLIENT');

export const createStripeClient = (
  secretKey: string | undefined,
): StripeClient => new Stripe(secretKey ?? 'sk_test_unconfigured');
