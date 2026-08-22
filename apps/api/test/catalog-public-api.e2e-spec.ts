import { Test, type TestingModule } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { CatalogPublicApi } from '../src/contexts/catalog/public-api';
import appDataSource from '../src/database/data-source';
import {
  createContentFixtures,
  type ContentFixtures,
} from './published-product.fixture';

describe('CatalogPublicApi.pricedLines', () => {
  let moduleRef: TestingModule;
  let catalog: CatalogPublicApi;
  let fixtures: ContentFixtures;

  beforeAll(async () => {
    await appDataSource.initialize();
    fixtures = createContentFixtures(appDataSource);
    moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    catalog = moduleRef.get(CatalogPublicApi);
  });

  afterAll(async () => {
    await fixtures.teardown();
    await moduleRef.close();
    await appDataSource.destroy();
  });

  it('answers nothing for no skus', async () => {
    expect(await catalog.pricedLines([])).toEqual([]);
  });

  it('joins price with stock', async () => {
    const published = await fixtures.publishedProduct();
    await appDataSource.query(
      `INSERT INTO inventory.stock_item (sku, stock_count, reserved_count, is_made_to_order)
       VALUES ($1, 4, 0, false)
       ON CONFLICT (sku) DO UPDATE SET stock_count = 4, reserved_count = 0`,
      [published.sku],
    );

    const [line] = await catalog.pricedLines([published.sku]);

    expect(line.available).toBe(4);
    expect(line.isMadeToOrder).toBe(false);
    expect(Number.isInteger(line.priceUah)).toBe(true);
  });

  it('reports nothing available when no stock row exists', async () => {
    const published = await fixtures.publishedProduct();
    await appDataSource.query(
      'DELETE FROM inventory.stock_item WHERE sku = $1',
      [published.sku],
    );

    const [line] = await catalog.pricedLines([published.sku]);

    expect(line.available).toBe(0);
  });

  it('skips a sku the catalog does not publish', async () => {
    expect(await catalog.pricedLines(['AM-NOT-A-SKU'])).toEqual([]);
  });
});
