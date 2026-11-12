import { config as loadEnv } from 'dotenv';
import { join } from 'node:path';

loadEnv({ path: join(__dirname, '../../../.env'), quiet: true });

const target =
  process.env.TEST_DATABASE_URL ??
  process.env.DATABASE_URL?.replace(/([^/]+)$/, '$1_test');

if (!target) {
  throw new Error('DATABASE_URL is required to run the e2e suites');
}

process.env.DATABASE_URL = target;
process.env.PAYMENT_METHODS = 'liqpay';
