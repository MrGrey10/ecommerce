import type { UploadUrlRequest } from '@art-mento/shared-types';
import appDataSource from '../src/database/data-source';
import { RequestUploadHandler } from '../src/contexts/content/application/commands/request-upload.handler';
import { RegisterAssetHandler } from '../src/contexts/content/application/commands/register-asset.handler';
import { S3MediaStorage } from '../src/contexts/content/infrastructure/adapters/r2/s3-media-storage.adapter';
import { MediaAssetEntity } from '../src/contexts/content/infrastructure/db/media-asset.entity';
import { AssetObjectMissingError } from '../src/contexts/content/domain/errors/asset-object-missing.error';
import { AssetNotFoundError } from '../src/contexts/content/domain/errors/asset-not-found.error';
import { InvalidContentError } from '../src/contexts/content/domain/errors/invalid-content.error';

describe('media assets', () => {
  let media: S3MediaStorage;
  let requestUpload: RequestUploadHandler;
  let registerAsset: RegisterAssetHandler;

  const jpeg = Buffer.from('ffd8ffe000104a464946', 'hex');
  const checksum = 'c'.repeat(64);

  const upload = (url: string) =>
    fetch(url, {
      method: 'PUT',
      body: new Uint8Array(jpeg),
      headers: { 'content-type': 'image/jpeg' },
    });

  const rejectedRequest = (mime: string, bytes: number): UploadUrlRequest =>
    ({ mime, bytes, checksum }) as unknown as UploadUrlRequest;

  beforeAll(async () => {
    await appDataSource.initialize();
    media = new S3MediaStorage({
      bucket: process.env.R2_BUCKET_MEDIA!,
      accountId: process.env.R2_ACCOUNT_ID!,
      accessKeyId: process.env.R2_MEDIA_ACCESS_KEY_ID!,
      secretAccessKey: process.env.R2_MEDIA_SECRET_ACCESS_KEY!,
      endpoint: process.env.R2_ENDPOINT,
    });
    requestUpload = new RequestUploadHandler(appDataSource, media);
    registerAsset = new RegisterAssetHandler(appDataSource, media);
  });

  afterAll(async () => {
    await appDataSource.query('DELETE FROM content.media_asset');
    await appDataSource.destroy();
  });

  it('creates a not-ready asset row alongside the presigned url', async () => {
    const result = await requestUpload.execute({
      mime: 'image/jpeg',
      bytes: jpeg.byteLength,
      checksum,
    });

    const row = await appDataSource
      .getRepository(MediaAssetEntity)
      .findOneBy({ id: result.assetId });

    expect(row).not.toBeNull();
    expect(row?.ready).toBe(false);
    expect(row?.key).toBe(result.key);
    expect(result.uploadUrl).toContain(result.key);
  });

  it('rejects svg, which can carry script', async () => {
    await expect(
      requestUpload.execute(rejectedRequest('image/svg+xml', 1000)),
    ).rejects.toBeInstanceOf(InvalidContentError);
  });

  it('rejects a file over the size cap', async () => {
    await expect(
      requestUpload.execute({
        mime: 'image/jpeg',
        bytes: 15 * 1024 * 1024 + 1,
        checksum,
      }),
    ).rejects.toBeInstanceOf(InvalidContentError);
  });

  it('stores no asset row when the request is rejected', async () => {
    const before = await appDataSource.getRepository(MediaAssetEntity).count();

    await expect(
      requestUpload.execute(rejectedRequest('image/gif', 10)),
    ).rejects.toThrow();

    expect(await appDataSource.getRepository(MediaAssetEntity).count()).toBe(
      before,
    );
  });

  it('marks an asset ready once the object is really in the bucket', async () => {
    const requested = await requestUpload.execute({
      mime: 'image/jpeg',
      bytes: jpeg.byteLength,
      checksum,
    });
    await upload(requested.uploadUrl);

    const asset = await registerAsset.execute({
      assetId: requested.assetId,
      width: 1200,
      height: 900,
      lqip: 'data:image/jpeg;base64,abc',
      alt: { uk: 'Каблучка', en: 'Ring' },
    });

    expect(asset).toMatchObject({
      id: requested.assetId,
      width: 1200,
      height: 900,
      ready: true,
    });

    const row = await appDataSource
      .getRepository(MediaAssetEntity)
      .findOneBy({ id: requested.assetId });

    expect(row?.ready).toBe(true);
    expect(row?.lqip).toBe('data:image/jpeg;base64,abc');
    expect(row?.alt).toEqual({ uk: 'Каблучка', en: 'Ring' });
  });

  it('refuses to register an asset whose object never arrived', async () => {
    const requested = await requestUpload.execute({
      mime: 'image/jpeg',
      bytes: jpeg.byteLength,
      checksum,
    });

    await expect(
      registerAsset.execute({
        assetId: requested.assetId,
        width: 10,
        height: 10,
      }),
    ).rejects.toBeInstanceOf(AssetObjectMissingError);

    const row = await appDataSource
      .getRepository(MediaAssetEntity)
      .findOneBy({ id: requested.assetId });

    expect(row?.ready).toBe(false);
  });

  it('refuses an asset id it does not know', async () => {
    await expect(
      registerAsset.execute({
        assetId: '00000000-0000-0000-0000-000000000000',
        width: 10,
        height: 10,
      }),
    ).rejects.toBeInstanceOf(AssetNotFoundError);
  });

  it('refuses to register when the stored object is a different size than declared', async () => {
    const requested = await requestUpload.execute({
      mime: 'image/jpeg',
      bytes: 999_999,
      checksum,
    });
    await upload(requested.uploadUrl);

    await expect(
      registerAsset.execute({
        assetId: requested.assetId,
        width: 10,
        height: 10,
      }),
    ).rejects.toBeInstanceOf(AssetObjectMissingError);
  });

  it('is idempotent: registering twice keeps the asset ready', async () => {
    const requested = await requestUpload.execute({
      mime: 'image/jpeg',
      bytes: jpeg.byteLength,
      checksum,
    });
    await upload(requested.uploadUrl);

    await registerAsset.execute({
      assetId: requested.assetId,
      width: 800,
      height: 800,
    });
    const second = await registerAsset.execute({
      assetId: requested.assetId,
      width: 800,
      height: 800,
    });

    expect(second.ready).toBe(true);
  });
});
