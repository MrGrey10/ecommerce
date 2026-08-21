import jwt from 'jsonwebtoken';
import { beforeEach, describe, expect, it } from 'vitest';
import { adminApiToken, createSessionCookie, readSession } from './session';

const SECRET = 's'.repeat(32);

describe('admin session', () => {
  beforeEach(() => {
    process.env.NEXTAUTH_SECRET = SECRET;
  });

  it('reads back the session it signed', () => {
    const cookie = createSessionCookie('admin-1');

    expect(readSession(cookie.value)).toEqual({ sub: 'admin-1', role: 'admin' });
    expect(cookie.options.httpOnly).toBe(true);
    expect(cookie.options.sameSite).toBe('lax');
  });

  it('mints an api token for the api audience only', () => {
    const payload = jwt.verify(adminApiToken('admin-1'), SECRET, {
      algorithms: ['HS256'],
      audience: 'api',
    });

    expect(typeof payload).not.toBe('string');
    expect((payload as jwt.JwtPayload).sub).toBe('admin-1');
  });

  it('refuses an api token as a session cookie', () => {
    expect(readSession(adminApiToken('admin-1'))).toBeNull();
  });

  it('refuses a session signed with another secret', () => {
    const other = jwt.sign({ role: 'admin' }, 'x'.repeat(32), {
      algorithm: 'HS256',
      subject: 'admin-1',
      expiresIn: 60,
    });

    expect(readSession(other)).toBeNull();
  });

  it('refuses a non-admin role', () => {
    const customer = jwt.sign({ role: 'customer' }, SECRET, {
      algorithm: 'HS256',
      subject: 'buyer-1',
      expiresIn: 60,
    });

    expect(readSession(customer)).toBeNull();
  });
});
