import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SignInForm } from './sign-in-form';

const { replace, refresh } = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn() }));

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace, refresh }) }));

const originalFetch = global.fetch;

const answer = (status: number, headers: Record<string, string> = {}) => {
  global.fetch = (() =>
    Promise.resolve(new Response(null, { status, headers }))) as unknown as typeof fetch;
};

const signIn = async (password: string) => {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Password'), password);
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
};

describe('SignInForm', () => {
  beforeEach(() => {
    replace.mockClear();
    refresh.mockClear();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('offers no way to submit an empty password', () => {
    render(<SignInForm />);

    expect(screen.getByRole('button', { name: 'Sign in' }).hasAttribute('disabled')).toBe(true);
  });

  it('says the password did not match when it did not', async () => {
    answer(401);
    render(<SignInForm />);

    await signIn('wrong');

    expect(await screen.findByText('That password does not match.')).toBeDefined();
  });

  it('says how long to wait when the attempts ran out', async () => {
    answer(429, { 'retry-after': '900' });
    render(<SignInForm />);

    await signIn('wrong');

    expect(await screen.findByText('Too many attempts. Try again in 900 seconds.')).toBeDefined();
  });

  it('still names the wait when the header is missing', async () => {
    answer(429);
    render(<SignInForm />);

    await signIn('wrong');

    expect(await screen.findByText('Too many attempts. Try again later.')).toBeDefined();
  });

  it('says the editor is unconfigured only when the server says so', async () => {
    answer(500);
    render(<SignInForm />);

    await signIn('anything');

    expect(await screen.findByText('The editor is not configured.')).toBeDefined();
  });

  it('goes to the editor once the password matches', async () => {
    answer(204);
    render(<SignInForm />);

    await signIn('right');

    expect(replace).toHaveBeenCalledWith('/admin');
    expect(refresh).toHaveBeenCalled();
  });
});
