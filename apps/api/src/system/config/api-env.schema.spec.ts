import { apiEnvSchema, parseApiEnv } from './api-env.schema';

const validEnv = {
  NODE_ENV: 'test',
  PORT: '4000',
  WEB_URL: 'http://localhost:3000',
  DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/artmento',
  REDIS_URL: 'redis://localhost:6380',
  NEXTAUTH_SECRET: 'n'.repeat(32),
  REVALIDATE_SECRET: 'a'.repeat(32),
  PREVIEW_SECRET: 'b'.repeat(32),
  R2_ACCOUNT_ID: 'local',
  R2_MEDIA_ACCESS_KEY_ID: 'artmento',
  R2_MEDIA_SECRET_ACCESS_KEY: 'artmento-secret',
  LIQPAY_PUBLIC_KEY: 'sandbox_i1234567890',
  LIQPAY_PRIVATE_KEY: 'sandbox_private_key_9f1d2c3b',
};

describe('apiEnvSchema', () => {
  it('parses a complete environment', () => {
    const env = parseApiEnv(validEnv);

    expect(env.PORT).toBe(4000);
    expect(env.DATABASE_URL).toBe(validEnv.DATABASE_URL);
  });

  it('coerces PORT to a number', () => {
    expect(typeof parseApiEnv(validEnv).PORT).toBe('number');
  });

  it('defaults the media bucket name', () => {
    expect(parseApiEnv(validEnv).R2_BUCKET_MEDIA).toBe('artmento-media');
  });

  it('keeps an explicit media bucket name', () => {
    const env = parseApiEnv({
      ...validEnv,
      R2_BUCKET_MEDIA: 'artmento-media-dev',
    });

    expect(env.R2_BUCKET_MEDIA).toBe('artmento-media-dev');
  });

  it('leaves R2_ENDPOINT undefined when not set, so the AWS SDK uses the R2 default', () => {
    expect(parseApiEnv(validEnv).R2_ENDPOINT).toBeUndefined();
  });

  it('names every missing key when the environment is empty', () => {
    let message = '';
    try {
      parseApiEnv({});
    } catch (error) {
      message = (error as Error).message;
    }

    expect(message).toContain('DATABASE_URL');
    expect(message).toContain('REVALIDATE_SECRET');
    expect(message).toContain('R2_MEDIA_SECRET_ACCESS_KEY');
  });

  it('rejects a secret that is too short to be a 32-byte hex string', () => {
    expect(() => parseApiEnv({ ...validEnv, PREVIEW_SECRET: 'short' })).toThrow(
      /PREVIEW_SECRET/,
    );
  });

  it('rejects a DATABASE_URL that is not a postgres url', () => {
    expect(() =>
      parseApiEnv({ ...validEnv, DATABASE_URL: 'mysql://localhost/artmento' }),
    ).toThrow(/DATABASE_URL/);
  });

  it('rejects a cdn base url that is not a url, since the media adapter builds links from it', () => {
    expect(() =>
      parseApiEnv({ ...validEnv, NEXT_PUBLIC_CDN_BASE_URL: 'not-a-url' }),
    ).toThrow(/NEXT_PUBLIC_CDN_BASE_URL/);
  });

  it('keeps the cdn base url when it is a url', () => {
    expect(
      parseApiEnv({
        ...validEnv,
        NEXT_PUBLIC_CDN_BASE_URL: 'https://cdn.artmento.com',
      }).NEXT_PUBLIC_CDN_BASE_URL,
    ).toBe('https://cdn.artmento.com');
  });

  it('rejects an unparsable PORT', () => {
    expect(() => parseApiEnv({ ...validEnv, PORT: 'nope' })).toThrow(/PORT/);
  });

  it('exposes the schema for reuse', () => {
    expect(apiEnvSchema.safeParse(validEnv).success).toBe(true);
  });

  it('requires both liqpay keys, because a rail with one of them cannot sign', () => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { LIQPAY_PRIVATE_KEY, ...withoutPrivate } = validEnv;

    expect(() => parseApiEnv(withoutPrivate)).toThrow(/LIQPAY_PRIVATE_KEY/);
  });

  it('defaults to the liqpay sandbox, so a local run cannot take real money', () => {
    expect(parseApiEnv(validEnv).LIQPAY_SANDBOX).toBe('true');
  });

  it('defaults the public api url to the local api', () => {
    expect(parseApiEnv(validEnv).API_PUBLIC_URL).toBe('http://localhost:4000');
  });

  it('keeps a tunnel url when one is given', () => {
    expect(
      parseApiEnv({ ...validEnv, API_PUBLIC_URL: 'https://tunnel.test' })
        .API_PUBLIC_URL,
    ).toBe('https://tunnel.test');
  });

  it('enables liqpay alone by default', () => {
    expect(parseApiEnv(validEnv).PAYMENT_METHODS).toEqual(['liqpay']);
  });

  it('parses a comma list of rails', () => {
    expect(
      parseApiEnv({
        ...validEnv,
        PAYMENT_METHODS: 'liqpay,stripe',
        STRIPE_SECRET_KEY: 'sk_test_abc',
        STRIPE_WEBHOOK_SECRET: 'whsec_abc',
      }).PAYMENT_METHODS,
    ).toEqual(['liqpay', 'stripe']);
  });

  it('names PAYMENT_METHODS when a rail is unknown', () => {
    expect(() =>
      parseApiEnv({ ...validEnv, PAYMENT_METHODS: 'liqpay,paypal' }),
    ).toThrow(/PAYMENT_METHODS/);
  });

  it('requires stripe keys when stripe is an enabled payment method', () => {
    expect(() =>
      parseApiEnv({ ...validEnv, PAYMENT_METHODS: 'liqpay,stripe' }),
    ).toThrow(/STRIPE_SECRET_KEY/);
  });

  it('rejects a live stripe secret key', () => {
    expect(() =>
      parseApiEnv({
        ...validEnv,
        PAYMENT_METHODS: 'liqpay,stripe',
        STRIPE_SECRET_KEY: 'sk_live_abc',
        STRIPE_WEBHOOK_SECRET: 'whsec_abc',
      }),
    ).toThrow(/STRIPE_SECRET_KEY/);
  });

  it('treats empty stripe keys as absent while stripe is disabled', () => {
    const env = parseApiEnv({
      ...validEnv,
      PAYMENT_METHODS: 'liqpay',
      STRIPE_SECRET_KEY: '',
      STRIPE_WEBHOOK_SECRET: '',
    });

    expect(env.STRIPE_SECRET_KEY).toBeUndefined();
  });

  it('still requires stripe keys when they are empty and stripe is enabled', () => {
    expect(() =>
      parseApiEnv({
        ...validEnv,
        PAYMENT_METHODS: 'liqpay,stripe',
        STRIPE_SECRET_KEY: '',
        STRIPE_WEBHOOK_SECRET: '',
      }),
    ).toThrow(/STRIPE_SECRET_KEY/);
  });
});
