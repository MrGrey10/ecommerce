import { beforeEach, describe, expect, it } from 'vitest';
import { adminApiToken, createSessionCookie, readSession } from './session';

const SECRET = 's'.repeat(32);

describe('admin session', () => {
  beforeEach(() => {
    process.env.NEXTAUTH_SECRET = SECRET;
  });

  it('issues a cookie that reads back as an admin session', () => {
    const cookie = createSessionCookie('editor@artmento.com');

    expect(readSession(cookie.value)).toMatchObject({ sub: 'editor@artmento.com', role: 'admin' });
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
    const token = adminApiToken('editor@artmento.com');
    const claims = readSession(token);

    expect(claims).toMatchObject({ sub: 'editor@artmento.com', role: 'admin' });
  });

  it('fails loudly when no secret is configured rather than issuing an unsigned session', () => {
    delete process.env.NEXTAUTH_SECRET;

    expect(() => createSessionCookie('editor@artmento.com')).toThrow(/NEXTAUTH_SECRET/);
  });
});
