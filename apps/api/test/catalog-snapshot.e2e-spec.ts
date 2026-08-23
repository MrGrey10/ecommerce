import { Test, type TestingModule } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { CatalogPublicApi } from '../src/contexts/catalog/public-api';
import appDataSource from '../src/database/data-source';
import {
  createContentFixtures,
  type ContentFixtures,
} from './published-product.fixture';

describe('CatalogPublicApi.snapshotLines', () => {
  let moduleRef: TestingModule;
  let catalog: CatalogPublicApi;
  let fixtures: ContentFixtures;

  beforeAll(async () => {
    await appDataSource.initialize();
    moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    catalog = moduleRef.get(CatalogPublicApi);
    fixtures = createContentFixtures(appDataSource);
  });

  afterAll(async () => {
    await fixtures.teardown();
    await moduleRef.close();
    await appDataSource.destroy();
  });

  it('answers nothing for no skus', async () => {
    expect(await catalog.snapshotLines([])).toEqual([]);
  });

  it('joins the sale snapshot to what is on the shelf', async () => {
    const product = await fixtures.publishedProduct();
    await appDataSource.query(
      'UPDATE inventory.stock_item SET stock_count = 4 WHERE sku = $1',
      [product.sku],
    );

    const [line] = await catalog.snapshotLines([product.sku]);

    expect(line.sku).toBe(product.sku);
    expect(line.fineness).toBe('585');
    expect(line.available).toBe(4);
    expect(line.isMadeToOrder).toBe(false);
  });

  it('answers nothing for a draft sku', async () => {
    const draft = await fixtures.draftProduct();

    expect(await catalog.snapshotLines([draft.sku])).toEqual([]);
  });
});
