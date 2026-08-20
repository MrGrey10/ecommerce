import { beforeEach, describe, expect, it } from 'vitest';
import { ADMIN_COOKIE } from '@/shared/admin/session';

const post = async (body: unknown) => {
  const { POST } = await import('./route');

  return POST(
    new Request('http://localhost:3000/api/admin/sign-in', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );
};

describe('POST /api/admin/sign-in', () => {
  beforeEach(() => {
    process.env.NEXTAUTH_SECRET = 's'.repeat(32);
    process.env.ADMIN_PASSWORD = 'correct-horse-battery';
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
