import appDataSource from '../src/database/data-source';
import { ContentPublicApi } from '../src/contexts/content/public-api';
import {
  createContentFixtures,
  type ContentFixtures,
} from './published-product.fixture';

describe('ContentPublicApi.findSnapshotLines', () => {
  let content: ContentPublicApi;
  let fixtures: ContentFixtures;

  beforeAll(async () => {
    await appDataSource.initialize();
    content = new ContentPublicApi(appDataSource);
    fixtures = createContentFixtures(appDataSource);
  });

  afterAll(async () => {
    await fixtures.teardown();
    await appDataSource.destroy();
  });

  it('answers nothing for no skus', async () => {
    expect(await content.findSnapshotLines([])).toEqual([]);
  });

  it('carries what a sale document must record', async () => {
    const product = await fixtures.publishedProduct();

    const [line] = await content.findSnapshotLines([product.sku]);

    expect(line.sku).toBe(product.sku);
    expect(line.fineness).toBe('585');
    expect(line.hasAssayMark).toBe(true);
    expect(line.metal).toBe('gold');
    expect(line.metalColor).toBe(product.metalColor);
    expect(line.size).toBe(product.size);
    expect(Number.isInteger(line.priceUah)).toBe(true);
    expect(Array.isArray(line.stones)).toBe(true);
  });

  it('never answers for a draft, because a draft is not sellable', async () => {
    const draft = await fixtures.draftProduct();

    expect(await content.findSnapshotLines([draft.sku])).toEqual([]);
  });

  it('skips a sku it does not know', async () => {
    expect(await content.findSnapshotLines(['AM-NOT-A-SKU'])).toEqual([]);
  });
});
