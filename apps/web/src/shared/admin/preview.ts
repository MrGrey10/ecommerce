import jwt from 'jsonwebtoken';

export const PREVIEW_COOKIE = 'artmento_preview';
export const PREVIEW_AUDIENCE = 'preview';

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SKU_PATTERN = /^[A-Z0-9-]+$/;

export const isSafeProductPath = (slug: string, sku: string): boolean =>
  SLUG_PATTERN.test(slug) && SKU_PATTERN.test(sku);

export const previewTokenSecondsLeft = (token: string, secret: string): number => {
  try {
    const payload = jwt.verify(token, secret, {
      algorithms: ['HS256'],
      audience: PREVIEW_AUDIENCE,
    });

    if (typeof payload === 'string' || typeof payload.exp !== 'number') {
      return 0;
    }

    return Math.max(0, payload.exp - Math.floor(Date.now() / 1000));
  } catch {
    return 0;
  }
};

export const verifyPreviewToken = (token: string, productId: string, secret: string): boolean => {
  try {
    const payload = jwt.verify(token, secret, {
      algorithms: ['HS256'],
      audience: PREVIEW_AUDIENCE,
    });

    return typeof payload !== 'string' && payload.sub === productId;
  } catch {
    return false;
  }
};

export interface PreviewTarget {
  id: string;
  token: string;
}

export const encodePreviewTarget = (target: PreviewTarget): string =>
  Buffer.from(JSON.stringify(target)).toString('base64url');

export const decodePreviewTarget = (value: string | undefined): PreviewTarget | null => {
  if (!value) {
    return null;
  }

  try {
    const parsed: unknown = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
    const { id, token } = parsed as PreviewTarget;

    return typeof id === 'string' && typeof token === 'string' ? { id, token } : null;
  } catch {
    return null;
  }
};
