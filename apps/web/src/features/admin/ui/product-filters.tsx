'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

const STATUSES = ['', 'draft', 'published', 'archived'];

export function ProductFilters({ status, search }: { status?: string; search?: string }) {
  const router = useRouter();
  const [term, setTerm] = useState(search ?? '');

  const apply = (next: { status?: string; search?: string }) => {
    const query = new URLSearchParams();
    const nextStatus = next.status ?? status;
    const nextSearch = next.search ?? term;

    if (nextStatus) {
      query.set('status', nextStatus);
    }
    if (nextSearch) {
      query.set('search', nextSearch);
    }

    router.push(query.size > 0 ? `/admin?${query.toString()}` : '/admin');
  };

  return (
    <div className="mt-6 flex flex-wrap items-center gap-3">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          apply({});
        }}
      >
        <input
          value={term}
          onChange={(event) => setTerm(event.target.value)}
          placeholder="Search name or slug"
          className="w-64 rounded-sm border border-ink-300 px-3 py-2 text-sm focus:border-ink-900"
        />
      </form>
      <div className="flex gap-2">
        {STATUSES.map((candidate) => (
          <button
            key={candidate || 'all'}
            type="button"
            onClick={() => apply({ status: candidate })}
            aria-pressed={(status ?? '') === candidate}
            className={`rounded-sm border px-3 py-2 type-micro ${
              (status ?? '') === candidate
                ? 'border-ink-900 bg-ink-900 text-paper'
                : 'border-ink-300 hover:border-ink-900'
            }`}
          >
            {candidate || 'all'}
          </button>
        ))}
      </div>
    </div>
  );
}
