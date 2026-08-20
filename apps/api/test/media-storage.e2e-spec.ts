import { randomUUID } from 'node:crypto';
import { config as loadEnv } from 'dotenv';
import { join } from 'node:path';
import { S3MediaStorage } from '../src/contexts/content/infrastructure/adapters/r2/s3-media-storage.adapter';

loadEnv({ path: join(__dirname, '../../../.env'), quiet: true });

const storage = () =>
  new S3MediaStorage({
    bucket: process.env.R2_BUCKET_MEDIA!,
    accountId: process.env.R2_ACCOUNT_ID!,
    accessKeyId: process.env.R2_MEDIA_ACCESS_KEY_ID!,
    secretAccessKey: process.env.R2_MEDIA_SECRET_ACCESS_KEY!,
    endpoint: process.env.R2_ENDPOINT,
  });

const putBytes = (url: string, body: Buffer, contentType: string) =>
  fetch(url, {
    method: 'PUT',
    body: new Uint8Array(body),
    headers: { 'content-type': contentType },
  });

describe('S3MediaStorage against the local bucket', () => {
  const media = storage();
  const jpeg = Buffer.from('ffd8ffe000104a464946', 'hex');

  it('presigns an upload the browser can complete', async () => {
    const presigned = await media.presignUpload({
      mime: 'image/jpeg',
      bytes: jpeg.byteLength,
    });

    const response = await putBytes(presigned.url, jpeg, 'image/jpeg');

    expect(response.ok).toBe(true);
    expect(presigned.key).toMatch(/^media\/[0-9a-f-]{36}\.jpg$/);
    expect(presigned.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('reports a stored object with its size and type', async () => {
    const presigned = await media.presignUpload({
      mime: 'image/jpeg',
      bytes: jpeg.byteLength,
    });
    await putBytes(presigned.url, jpeg, 'image/jpeg');

    const head = await media.head(presigned.key);

    expect(head).toEqual({ bytes: jpeg.byteLength, mime: 'image/jpeg' });
  });

  it('reports nothing for a key that was never uploaded', async () => {
    expect(await media.head(`media/${randomUUID()}.jpg`)).toBeNull();
  });

  it('refuses an upload whose content type differs from the signed one', async () => {
    const presigned = await media.presignUpload({
      mime: 'image/jpeg',
      bytes: jpeg.byteLength,
    });

    const response = await putBytes(presigned.url, jpeg, 'image/png');

    expect(response.ok).toBe(false);
    expect(await media.head(presigned.key)).toBeNull();
  });

  it('stops accepting an upload once the signature expires', async () => {
    const presigned = await media.presignUpload({
      mime: 'image/jpeg',
      bytes: jpeg.byteLength,
      expiresInSeconds: 1,
    });

    await new Promise((resolve) => setTimeout(resolve, 1500));
    const response = await putBytes(presigned.url, jpeg, 'image/jpeg');

    expect(response.status).toBe(403);
  });

  it('picks the extension from the mime type', async () => {
    const presigned = await media.presignUpload({
      mime: 'image/avif',
      bytes: 10,
    });

    expect(presigned.key.endsWith('.avif')).toBe(true);
  });

  it('deletes an object', async () => {
    const presigned = await media.presignUpload({
      mime: 'image/jpeg',
      bytes: jpeg.byteLength,
    });
    await putBytes(presigned.url, jpeg, 'image/jpeg');

    await media.delete(presigned.key);

    expect(await media.head(presigned.key)).toBeNull();
  });

  it('builds the public cdn url from the key', () => {
    expect(media.publicUrl('media/abc.jpg')).toContain('media/abc.jpg');
  });
});
