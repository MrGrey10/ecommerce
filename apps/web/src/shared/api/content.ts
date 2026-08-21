import type { Availability, ProductDetail, ProductListItem } from './content.types';

export class ContentApiError extends Error {
  constructor(
    readonly status: number,
    readonly url: string,
    body: string,
  ) {
    super(`content api answered ${status} for ${url}: ${body.slice(0, 200)}`);
    this.name = 'ContentApiError';
  }
}

const CATALOG_TAG = 'catalog';
const CATALOG_REVALIDATE_SECONDS = 3600;

type TaggedInit = RequestInit & { next?: { tags?: string[]; revalidate?: number } };

const baseUrl = (): string => {
  const url = process.env.API_URL;

  if (!url) {
    throw new Error('API_URL is not configured, refusing to guess the content api host');
  }

  return url.replace(/\/$/, '');
};

const assertServerSide = (): void => {
  if (typeof window !== 'undefined') {
    throw new Error('the content api is server side only, it must not be called from the browser');
  }
};

const request = async <T>(path: string, init: TaggedInit): Promise<T | null> => {
  assertServerSide();

  const url = `${baseUrl()}${path}`;
  const response = await fetch(url, init);

  if (response.status === 404) {
    return null;
  }

  if (!response.ok) {
    throw new ContentApiError(response.status, url, await response.text());
  }

  return (await response.json()) as T;
};

export const listProducts = async (): Promise<ProductListItem[]> => {
  const products = await request<ProductListItem[]>('/content/products', {
    next: { tags: [CATALOG_TAG], revalidate: CATALOG_REVALIDATE_SECONDS },
  });

  return products ?? [];
};

export const getProduct = (slug: string): Promise<ProductDetail | null> =>
  request<ProductDetail>(`/content/products/${encodeURIComponent(slug)}`, {
    next: { tags: [CATALOG_TAG, `product:${slug}`], revalidate: CATALOG_REVALIDATE_SECONDS },
  });

export const getDraftProduct = async (
  id: string,
  token: string,
): Promise<ProductDetail | null> => {
  try {
    return await request<ProductDetail>(
      `/content/preview/products/${encodeURIComponent(id)}?token=${encodeURIComponent(token)}`,
      { cache: 'no-store' },
    );
  } catch (error) {
    if (error instanceof ContentApiError && error.status === 401) {
      return null;
    }

    throw error;
  }
};

export const getPreviewProduct = async (slug: string): Promise<ProductDetail | null> => {
  const { cookies, draftMode } = await import('next/headers');
  const draft = await draftMode();

  if (!draft.isEnabled) {
    return null;
  }

  const { decodePreviewTarget, PREVIEW_COOKIE } = await import('@/shared/admin/preview');
  const store = await cookies();
  const target = decodePreviewTarget(store.get(PREVIEW_COOKIE)?.value);

  if (!target) {
    return null;
  }

  const previewed = await getDraftProduct(target.id, target.token);

  return previewed?.slug === slug ? previewed : null;
};

export const getAvailability = async (skus: string[]): Promise<Availability[]> => {
  if (skus.length === 0) {
    return [];
  }

  const availability = await request<Availability[]>(
    `/catalog/availability?skus=${encodeURIComponent(skus.join(','))}`,
    { cache: 'no-store' },
  );

  return availability ?? [];
};
