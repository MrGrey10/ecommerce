import { z } from 'zod';
import { PAYMENT_METHODS } from '@art-mento/shared-types';

const secret = (name: string) =>
  z
    .string()
    .min(32, `${name} must be at least 32 characters (openssl rand -hex 32)`);

const emptyAsAbsent = (value: unknown) => (value === '' ? undefined : value);

export const apiEnvSchema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'test', 'production'])
      .default('development'),
    PORT: z.coerce.number().int().positive().default(4000),
    WEB_URL: z.string().url(),

    DATABASE_URL: z
      .string()
      .refine(
        (url) => /^postgres(ql)?:\/\//.test(url),
        'DATABASE_URL must be a postgres:// url',
      ),
    REDIS_URL: z
      .string()
      .refine(
        (url) => url.startsWith('redis://'),
        'REDIS_URL must be a redis:// url',
      ),

    NEXTAUTH_SECRET: secret('NEXTAUTH_SECRET'),
    REVALIDATE_SECRET: secret('REVALIDATE_SECRET'),
    PREVIEW_SECRET: secret('PREVIEW_SECRET'),

    R2_ACCOUNT_ID: z.string().min(1),
    R2_BUCKET_MEDIA: z.string().min(1).default('artmento-media'),
    R2_MEDIA_ACCESS_KEY_ID: z.string().min(1),
    R2_MEDIA_SECRET_ACCESS_KEY: z.string().min(1),
    R2_ENDPOINT: z.string().url().optional(),
    NEXT_PUBLIC_CDN_BASE_URL: z.string().url().optional(),

    LIQPAY_PUBLIC_KEY: z.string().min(1),
    LIQPAY_PRIVATE_KEY: z.string().min(1),
    LIQPAY_SANDBOX: z.enum(['true', 'false']).default('true'),
    PAYMENT_METHODS: z
      .string()
      .default('liqpay')
      .transform((value) =>
        value
          .split(',')
          .map((method) => method.trim())
          .filter((method) => method !== ''),
      )
      .pipe(z.array(z.enum(PAYMENT_METHODS)).min(1)),
    API_PUBLIC_URL: z.string().url().default('http://localhost:4000'),
    STRIPE_SECRET_KEY: z.preprocess(
      emptyAsAbsent,
      z
        .string()
        .startsWith(
          'sk_test_',
          'STRIPE_SECRET_KEY must be a test-mode key (sk_test_)',
        )
        .optional(),
    ),
    STRIPE_WEBHOOK_SECRET: z.preprocess(
      emptyAsAbsent,
      z
        .string()
        .startsWith('whsec_', 'STRIPE_WEBHOOK_SECRET must start with whsec_')
        .optional(),
    ),
  })
  .superRefine((env, context) => {
    if (!env.PAYMENT_METHODS.includes('stripe')) {
      return;
    }

    for (const key of ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET'] as const) {
      if (env[key] === undefined) {
        context.addIssue({
          code: 'custom',
          path: [key],
          message: `${key} is required when PAYMENT_METHODS includes stripe`,
        });
      }
    }
  });

export type ApiEnv = z.infer<typeof apiEnvSchema>;

export function parseApiEnv(
  source: NodeJS.ProcessEnv | Record<string, unknown>,
): ApiEnv {
  const result = apiEnvSchema.safeParse(source);

  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `  ${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('\n');

    throw new Error(`Invalid API environment:\n${problems}`);
  }

  return result.data;
}
