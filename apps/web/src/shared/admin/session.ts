import jwt from 'jsonwebtoken';

export const ADMIN_COOKIE = 'artmento_admin';

const SESSION_TTL_SECONDS = 60 * 60 * 8;
const API_TOKEN_TTL_SECONDS = 60;

export interface AdminClaims {
  sub: string;
  role: 'admin';
}

const secret = (): string => {
  const value = process.env.NEXTAUTH_SECRET;

  if (!value) {
    throw new Error('NEXTAUTH_SECRET is not configured, refusing to sign an admin session');
  }

  return value;
};

export const API_AUDIENCE = 'api';

const sign = (subject: string, expiresIn: number, audience?: string): string =>
  jwt.sign({ role: 'admin' }, secret(), {
    algorithm: 'HS256',
    subject,
    expiresIn,
    ...(audience ? { audience } : {}),
  });

export const createSessionCookie = (subject: string) => ({
  name: ADMIN_COOKIE,
  value: sign(subject, SESSION_TTL_SECONDS),
  options: {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  },
});

export const readSession = (token: string | undefined): AdminClaims | null => {
  if (!token) {
    return null;
  }

  try {
    const payload = jwt.verify(token, secret(), { algorithms: ['HS256'] });

    if (
      typeof payload === 'string' ||
      payload.aud !== undefined ||
      payload.role !== 'admin' ||
      typeof payload.sub !== 'string'
    ) {
      return null;
    }

    return { sub: payload.sub, role: 'admin' };
  } catch {
    return null;
  }
};

export const adminApiToken = (subject: string): string =>
  sign(subject, API_TOKEN_TTL_SECONDS, API_AUDIENCE);
