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
});
