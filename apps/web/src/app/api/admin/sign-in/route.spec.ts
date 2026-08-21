import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ADMIN_COOKIE } from '@/shared/admin/session';

const post = async (body: unknown, ip = '1.2.3.4') => {
  const { POST } = await import('./route');

  return POST(
    new Request('http://localhost:3000/api/admin/sign-in', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
      body: JSON.stringify(body),
    }),
  );
};

describe('POST /api/admin/sign-in', () => {
  beforeEach(async () => {
    vi.resetModules();
    process.env.NEXTAUTH_SECRET = 's'.repeat(32);
    process.env.ADMIN_PASSWORD = 'correct-horse-battery';
  });

  it('reads the hop our own proxy appended, not a header the client forged', async () => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await post({ password: 'wrong' }, 'forged, 203.0.113.9');
    }

    const locked = await post({ password: 'wrong' }, 'another-forgery, 203.0.113.9');

    expect(locked.status).toBe(429);
  });

  it('does not hand out fresh attempts for every forged header value', async () => {
    let refused = 0;

    for (let attempt = 0; attempt < 60; attempt += 1) {
      const response = await post({ password: 'wrong' }, `10.1.1.${attempt}`);

      if (response.status === 429) {
        refused += 1;
      }
    }

    expect(refused).toBeGreaterThan(0);
  });

  it('locks a caller out after repeated wrong passwords', async () => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      expect((await post({ password: 'wrong' }, '9.9.9.9')).status).toBe(401);
    }

    const locked = await post({ password: 'wrong' }, '9.9.9.9');

    expect(locked.status).toBe(429);
    expect(Number(locked.headers.get('retry-after'))).toBeGreaterThan(0);
    expect(
      ((await locked.json()) as { error: { code: string } }).error.code,
    ).toBe('RATE_LIMITED');
  });

  it('refuses the right password too while a caller is locked out', async () => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await post({ password: 'wrong' }, '8.8.8.8');
    }

    expect((await post({ password: 'correct-horse-battery' }, '8.8.8.8')).status).toBe(429);
  });

  it('keeps the failures of one caller away from another', async () => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await post({ password: 'wrong' }, '7.7.7.7');
    }

    expect((await post({ password: 'correct-horse-battery' }, '6.6.6.6')).status).toBe(204);
  });

  it('names the 401 as unauthorized, not forbidden', async () => {
    const response = await post({ password: 'wrong' }, '4.4.4.4');

    expect(
      ((await response.json()) as { error: { code: string } }).error.code,
    ).toBe('UNAUTHORIZED');
  });

  it('sets a session cookie for the right password', async () => {
    const response = await post({ password: 'correct-horse-battery' });

    expect(response.status).toBe(204);
    expect(response.headers.get('set-cookie')).toContain(ADMIN_COOKIE);
    expect(response.headers.get('set-cookie')).toContain('HttpOnly');
  });

  it('refuses a wrong password without setting a cookie', async () => {
    const response = await post({ password: 'guess' });

    expect(response.status).toBe(401);
    expect(response.headers.get('set-cookie')).toBeNull();
  });

  it('refuses a password of a different length', async () => {
    const response = await post({ password: 'x' });

    expect(response.status).toBe(401);
  });

  it('refuses a missing password', async () => {
    expect((await post({})).status).toBe(401);
  });

  it('fails closed when no admin password is configured', async () => {
    delete process.env.ADMIN_PASSWORD;

    const response = await post({ password: 'anything' });

    expect(response.status).toBe(500);
    expect(response.headers.get('set-cookie')).toBeNull();
  });
});
