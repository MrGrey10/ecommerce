import { config as loadEnv } from 'dotenv';
import { join } from 'node:path';
import { DataSource } from 'typeorm';

loadEnv({ path: join(__dirname, '../../../.env'), quiet: true });

const source = process.env.DATABASE_URL;
const target = process.env.TEST_DATABASE_URL ?? source?.replace(/([^/]+)$/, '$1_test');

const run = async (): Promise<void> => {
  const dataSource = new DataSource({
    type: 'postgres',
    url: target,
    entities: [join(__dirname, '../src/**/*.entity{.ts,.js}')],
    migrations: [join(__dirname, '../src/migrations/*{.ts,.js}')],
    synchronize: false,
  });

  await dataSource.initialize();
  const applied = await dataSource.runMigrations();
  process.stdout.write(`test database migrations applied: ${applied.length}\n`);
  await dataSource.destroy();
};

void run().catch((error: unknown) => {
  process.stderr.write(`${String(error)}\n`);
  process.exit(1);
});
