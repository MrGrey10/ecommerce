import { adminApiToken } from './session';
import type { ProductDetail } from '@/shared/api/content.types';
import type { PaymentExceptionView, ProductDraftInput } from '@art-mento/shared-types';

export class AdminApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'AdminApiError';
  }
}

interface ApiErrorBody {
  error?: { code?: string; message?: string };
}

const baseUrl = (): string => {
  const url = process.env.API_URL;

  if (!url) {
    throw new Error('API_URL is not configured, refusing to guess the content api host');
  }

  return url.replace(/\/$/, '');
};

const call = async <T>(path: string, init: RequestInit & { subject: string }): Promise<T> => {
  if (typeof window !== 'undefined') {
    throw new Error('the admin api client is server side only');
  }

  const { subject, ...rest } = init;
  const response = await fetch(`${baseUrl()}${path}`, {
    ...rest,
    cache: 'no-store',
    headers: {
      ...(rest.headers ?? {}),
      authorization: `Bearer ${adminApiToken(subject)}`,
      'content-type': 'application/json',
    },
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as ApiErrorBody;

    throw new AdminApiError(
      response.status,
      body.error?.code ?? 'INTERNAL',
      body.error?.message ?? `the api answered ${response.status}`,
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
};

export const createProduct = (subject: string, input: ProductDraftInput) =>
  call<{ id: string; status: string }>('/admin/content/products', {
    subject,
    method: 'POST',
    body: JSON.stringify(input),
  });

export const updateProduct = (subject: string, id: string, input: ProductDraftInput) =>
  call<{ id: string; status: string }>(`/admin/content/products/${id}`, {
    subject,
    method: 'PATCH',
    body: JSON.stringify(input),
  });

export const publishProduct = (subject: string, id: string) =>
  call<{ id: string; slug: string; skus: string[] }>(`/admin/content/products/${id}/publish`, {
    subject,
    method: 'POST',
  });

export const requestUploadUrl = (
  subject: string,
  request: { mime: string; bytes: number; checksum: string },
) =>
  call<{ assetId: string; key: string; uploadUrl: string; expiresAt: string }>(
    '/admin/media/upload-url',
    { subject, method: 'POST', body: JSON.stringify(request) },
  );

export const registerAsset = (
  subject: string,
  request: { assetId: string; width: number; height: number; lqip?: string; alt?: { uk: string; en: string } },
) =>
  call<{ id: string; key: string; ready: boolean }>('/admin/media/register', {
    subject,
    method: 'POST',
    body: JSON.stringify(request),
  });

export interface AdminProductListItem {
  id: string;
  slug: string;
  status: 'draft' | 'published' | 'archived';
  name: { uk: string; en: string };
  variantCount: number;
  fromPriceUah: number | null;
  toPriceUah: number | null;
  updatedAt: string;
  publishedAt: string | null;
}

export interface AdminRevision {
  id: string;
  createdAt: string;
  status?: string;
  tags: string[];
}

export const listAdminProducts = (
  subject: string,
  filter: { status?: string; search?: string } = {},
) => {
  const query = new URLSearchParams();

  if (filter.status) {
    query.set('status', filter.status);
  }
  if (filter.search) {
    query.set('search', filter.search);
  }

  const suffix = query.size > 0 ? `?${query.toString()}` : '';

  return call<AdminProductListItem[]>(`/admin/content/products${suffix}`, {
    subject,
    method: 'GET',
  });
};

export const adminGetProduct = (subject: string, id: string) =>
  call<ProductDetail>(`/admin/content/products/${id}`, { subject, method: 'GET' });

export const adminListRevisions = (subject: string, id: string) =>
  call<AdminRevision[]>(`/admin/content/products/${id}/revisions`, { subject, method: 'GET' });

export interface AdminAsset {
  id: string;
  key: string;
  mime: string;
  width: number | null;
  height: number | null;
  bytes: number;
  lqip: string | null;
  alt: { uk: string; en: string } | null;
  ready: boolean;
  createdAt: string;
  referenceCount: number;
}

export const adminListAssets = (subject: string) =>
  call<AdminAsset[]>('/admin/media', { subject, method: 'GET' });

export const adminUpdateAssetAlt = (
  subject: string,
  id: string,
  alt: { uk: string; en: string },
) =>
  call<{ id: string; alt: { uk: string; en: string } }>(`/admin/media/${id}`, {
    subject,
    method: 'PATCH',
    body: JSON.stringify({ alt }),
  });

export const adminDeleteAsset = (subject: string, id: string) =>
  call<void>(`/admin/media/${id}`, { subject, method: 'DELETE' });

export const adminRestoreRevision = (
  subject: string,
  id: string,
  revisionId: string,
) =>
  call<{ id: string; status: string; restoredFrom: string }>(
    `/admin/content/products/${id}/revisions/${revisionId}/restore`,
    { subject, method: 'POST' },
  );

export const adminPreviewToken = (subject: string, id: string) =>
  call<{ token: string; expiresInSeconds: number }>(
    `/admin/content/products/${id}/preview-token`,
    { subject, method: 'POST' },
  );

export const listPaymentExceptions = (subject: string) =>
  call<PaymentExceptionView[]>('/admin/payments/exceptions', { subject, method: 'GET' });
