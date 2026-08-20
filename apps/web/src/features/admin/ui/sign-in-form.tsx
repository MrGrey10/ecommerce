'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

export function SignInForm() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);

    const response = await fetch('/api/admin/sign-in', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password }),
    });

    setBusy(false);

    if (!response.ok) {
      setError(response.status === 401 ? 'That password does not match.' : 'The editor is not configured.');

      return;
    }

    router.replace('/admin');
    router.refresh();
  };

  return (
    <form onSubmit={submit} className="mt-8 space-y-4">
      <label className="block">
        <span className="type-micro text-ink-600">Password</span>
        <input
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoComplete="current-password"
          className="mt-2 w-full rounded-sm border border-ink-300 px-3 py-2 focus:border-ink-900"
        />
      </label>
      {error ? <p className="text-sm text-sale">{error}</p> : null}
      <button
        type="submit"
        disabled={busy || password.length === 0}
        className="w-full rounded-sm bg-ink-900 px-4 py-3 text-sm text-paper disabled:opacity-40"
      >
        {busy ? 'Signing in' : 'Sign in'}
      </button>
    </form>
  );
}
