import jwt from 'jsonwebtoken';
import { beforeEach, describe, expect, it } from 'vitest';
import { adminApiToken, createSessionCookie, readSession } from './session';

const SECRET = 's'.repeat(32);

describe('admin session', () => {
  beforeEach(() => {
    process.env.NEXTAUTH_SECRET = SECRET;
  });

  it('issues a cookie that reads back as an admin session', () => {
    const cookie = createSessionCookie('editor@artmento.com');

    expect(readSession(cookie.value)).toMatchObject({
      sub: 'editor@artmento.com',
      role: 'admin',
    });
  });

  it('marks the cookie httpOnly, same-site and path-scoped', () => {
    const cookie = createSessionCookie('editor@artmento.com');

    expect(cookie.options.httpOnly).toBe(true);
    expect(cookie.options.sameSite).toBe('lax');
    expect(cookie.options.path).toBe('/');
  });

  it('rejects a cookie signed with a different secret', () => {
    const cookie = createSessionCookie('editor@artmento.com');
    process.env.NEXTAUTH_SECRET = 'x'.repeat(32);

    expect(readSession(cookie.value)).toBeNull();
  });

  it('rejects nonsense', () => {
    expect(readSession('not-a-token')).toBeNull();
    expect(readSession(undefined)).toBeNull();
  });

  it('mints a short-lived api token carrying the admin role', () => {
    const payload = jwt.verify(adminApiToken('editor@artmento.com'), SECRET, {
      algorithms: ['HS256'],
      audience: 'api',
    }) as jwt.JwtPayload;

    expect(payload.sub).toBe('editor@artmento.com');
    expect(payload.role).toBe('admin');
    expect(payload.exp! - payload.iat!).toBeLessThanOrEqual(60);
  });

  it('refuses an api token as a session cookie, so the cookie is the only session', () => {
    expect(readSession(adminApiToken('editor@artmento.com'))).toBeNull();
  });

  it('refuses a non-admin role', () => {
    const customer = jwt.sign({ role: 'customer' }, SECRET, {
      algorithm: 'HS256',
      subject: 'buyer-1',
      expiresIn: 60,
    });

    expect(readSession(customer)).toBeNull();
  });

  it('fails loudly when no secret is configured rather than issuing an unsigned session', () => {
    delete process.env.NEXTAUTH_SECRET;

    expect(() => createSessionCookie('editor@artmento.com')).toThrow(/NEXTAUTH_SECRET/);
  });
});
