import { MAX_UPLOAD_BYTES, uploadUrlRequestSchema } from './media';

const request = (over: Record<string, unknown> = {}) => ({
  mime: 'image/jpeg',
  bytes: 512_000,
  checksum: 'a'.repeat(64),
  ...over,
});

describe('uploadUrlRequestSchema', () => {
  it('accepts a jpeg under the size cap', () => {
    expect(uploadUrlRequestSchema.safeParse(request()).success).toBe(true);
  });

  it.each(['image/png', 'image/webp', 'image/avif'])('accepts %s', (mime) => {
    expect(uploadUrlRequestSchema.safeParse(request({ mime })).success).toBe(true);
  });

  it('rejects svg, which can carry script', () => {
    expect(uploadUrlRequestSchema.safeParse(request({ mime: 'image/svg+xml' })).success).toBe(false);
  });

  it('rejects a file over the cap', () => {
    expect(uploadUrlRequestSchema.safeParse(request({ bytes: MAX_UPLOAD_BYTES + 1 })).success).toBe(false);
  });

  it('rejects a checksum that is not sha256 hex', () => {
    expect(uploadUrlRequestSchema.safeParse(request({ checksum: 'nope' })).success).toBe(false);
  });
});
