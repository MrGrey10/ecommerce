import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ContentApiError, getDraftProduct, getPreviewProduct, getProduct, listProducts } from './content';

const draftEnabled = { isEnabled: true };
const previewCookie = { value: '' };

vi.mock('next/headers', () => ({
  draftMode: () => Promise.resolve(draftEnabled),
  cookies: () => Promise.resolve({ get: () => previewCookie }),
}));

const previewTarget = (id: string, token: string) =>
  Buffer.from(JSON.stringify({ id, token })).toString('base64url');

interface RecordedCall {
  url: string;
  init: RequestInit & { next?: { tags?: string[]; revalidate?: number } };
}

describe('content client', () => {
  let calls: RecordedCall[];
  let reply: () => Response;

  beforeEach(() => {
    calls = [];
    reply = () => new Response(JSON.stringify([{ slug: 'ring' }]), { status: 200 });
    process.env.API_URL = 'http://api.test/api';
    global.fetch = ((url: string, init: RecordedCall['init']) => {
      calls.push({ url, init });

      return Promise.resolve(reply());
    }) as unknown as typeof fetch;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('treats an expired draft token as no draft, not an error', async () => {
    reply = () => new Response('token expired', { status: 401 });

    await expect(getDraftProduct('9c3f1b6e-0f6f-4c2e-9a1a-1a2b3c4d5e6f', 'stale')).resolves.toBeNull();
  });

  it('ignores a draft whose slug does not match the page being rendered', async () => {
    previewCookie.value = previewTarget('9c3f1b6e-0f6f-4c2e-9a1a-1a2b3c4d5e6f', 'live');
    reply = () => new Response(JSON.stringify({ slug: 'other-ring' }), { status: 200 });

    await expect(getPreviewProduct('diamond-ring')).resolves.toBeNull();
  });

  it('returns the draft when its slug matches the page', async () => {
    previewCookie.value = previewTarget('9c3f1b6e-0f6f-4c2e-9a1a-1a2b3c4d5e6f', 'live');
    reply = () => new Response(JSON.stringify({ slug: 'diamond-ring' }), { status: 200 });

    await expect(getPreviewProduct('diamond-ring')).resolves.toEqual({ slug: 'diamond-ring' });
  });

  it('lists products tagged for catalog revalidation', async () => {
    await listProducts();

    expect(calls[0].url).toBe('http://api.test/api/content/products');
    expect(calls[0].init.next?.tags).toEqual(['catalog']);
    expect(calls[0].init.next?.revalidate).toBe(3600);
  });

  it('tags a product request with both catalog and its own slug', async () => {
    reply = () => new Response(JSON.stringify({ slug: 'diamond-ring' }), { status: 200 });

    await getProduct('diamond-ring');

    expect(calls[0].url).toBe('http://api.test/api/content/products/diamond-ring');
    expect(calls[0].init.next?.tags).toEqual(['catalog', 'product:diamond-ring']);
  });

  it('encodes a slug so it cannot escape the path', async () => {
    reply = () => new Response(JSON.stringify({ slug: 'x' }), { status: 200 });

    await getProduct('../admin');

    expect(calls[0].url).toBe('http://api.test/api/content/products/..%2Fadmin');
  });

  it('returns null for a product the api does not have', async () => {
    reply = () => new Response('{"error":{"code":"NOT_FOUND"}}', { status: 404 });

    expect(await getProduct('ghost')).toBeNull();
  });

  it('throws a typed error carrying the status when the api fails', async () => {
    reply = () => new Response('nope', { status: 500 });

    await expect(listProducts()).rejects.toBeInstanceOf(ContentApiError);
    await expect(listProducts()).rejects.toMatchObject({ status: 500 });
  });

  it('reads a draft without caching it', async () => {
    reply = () => new Response(JSON.stringify({ slug: 'draft-ring' }), { status: 200 });

    await getDraftProduct('4f1c1b6e-0f6f-4c2e-9a1a-1a2b3c4d5e6f', 'token-123');

    expect(calls[0].url).toContain('/content/preview/products/4f1c1b6e-0f6f-4c2e-9a1a-1a2b3c4d5e6f');
    expect(calls[0].url).toContain('token=token-123');
    expect(calls[0].init.cache).toBe('no-store');
    expect(calls[0].init.next).toBeUndefined();
  });

  it('refuses to run in the browser, because the api is server-side only', async () => {
    vi.stubGlobal('window', {});

    await expect(listProducts()).rejects.toThrow(/server/i);
    expect(calls).toHaveLength(0);
  });

  it('fails loudly when API_URL is missing rather than calling a wrong host', async () => {
    delete process.env.API_URL;

    await expect(listProducts()).rejects.toThrow(/API_URL/);
  });
});
