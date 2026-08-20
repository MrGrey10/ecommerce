import { Client } from 'pg';
import { config as loadEnv } from 'dotenv';
import { join } from 'node:path';

loadEnv({ path: join(__dirname, '../../../.env'), quiet: true });

const source = process.env.DATABASE_URL;

if (!source) {
  process.stderr.write('DATABASE_URL is required\n');
  process.exit(1);
}

const target = process.env.TEST_DATABASE_URL ?? source.replace(/([^/]+)$/, '$1_test');
const name = new URL(target).pathname.slice(1);

const run = async (): Promise<void> => {
  const admin = new Client({ connectionString: source.replace(/([^/]+)$/, 'postgres') });
  await admin.connect();

  const existing = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);

  if (existing.rowCount === 0) {
    await admin.query(`CREATE DATABASE "${name}"`);
    process.stdout.write(`created ${name}\n`);
  }

  await admin.end();
};

void run().catch((error: unknown) => {
  process.stderr.write(`${String(error)}\n`);
  process.exit(1);
});
