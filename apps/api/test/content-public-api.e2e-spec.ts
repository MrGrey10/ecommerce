import { Test, type TestingModule } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { ContentPublicApi } from '../src/contexts/content/public-api';
import appDataSource from '../src/database/data-source';
import {
  createContentFixtures,
  type ContentFixtures,
} from './published-product.fixture';

describe('ContentPublicApi.findCartLines', () => {
  let moduleRef: TestingModule;
  let content: ContentPublicApi;
  let fixtures: ContentFixtures;

  beforeAll(async () => {
    await appDataSource.initialize();
    fixtures = createContentFixtures(appDataSource);
    moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    content = moduleRef.get(ContentPublicApi);
  });

  afterAll(async () => {
    await fixtures.teardown();
    await moduleRef.close();
    await appDataSource.destroy();
  });

  it('answers nothing for no skus, without a query', async () => {
    expect(await content.findCartLines([])).toEqual([]);
  });

  it('carries what a cart line renders', async () => {
    const published = await fixtures.publishedProduct();

    const [line] = await content.findCartLines([published.sku]);

    expect(line.sku).toBe(published.sku);
    expect(line.slug).toBe(published.slug);
    expect(typeof line.name.uk).toBe('string');
    expect(line.priceUah).toBe(published.priceUah);
    expect(Number.isInteger(line.priceUah)).toBe(true);
    expect(line.metalColor).toBe(published.metalColor);
    expect(line.size).toBe(published.size);
    expect(line.image?.key).toBe(published.imageKey);
  });

  it('never answers for a draft, because a draft is not buyable', async () => {
    const draft = await fixtures.draftProduct();

    expect(await content.findCartLines([draft.sku])).toEqual([]);
  });

  it('skips a sku it does not know', async () => {
    expect(await content.findCartLines(['AM-NOT-A-SKU'])).toEqual([]);
  });
});
