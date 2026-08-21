'use client';

import { useState } from 'react';

export interface RevisionSummary {
  id: string;
  createdAt: string;
  status?: string | null;
  tags?: string[];
}

interface Props {
  revisions: RevisionSummary[];
  onRestore: (revisionId: string) => Promise<{ ok: boolean; message?: string }>;
}

const stamp = (createdAt: string) =>
  new Date(createdAt).toISOString().slice(0, 16).replace('T', ' ');

export function RevisionList({ revisions, onRestore }: Props) {
  const [running, setRunning] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (revisions.length === 0) {
    return null;
  }

  const restore = async (revisionId: string) => {
    if (running) {
      return;
    }

    setError(null);
    setRunning(revisionId);

    const result = await onRestore(revisionId);

    setRunning(null);

    if (!result.ok) {
      setError(result.message ?? 'the restore failed');
    }
  };

  return (
    <div className="rounded-sm border border-ink-300/60 p-4">
      <p className="type-micro text-ink-600">Revisions</p>
      <ul className="mt-2 space-y-1 text-sm">
        {revisions.slice(0, 8).map((revision) => (
          <li key={revision.id} className="flex items-center justify-between gap-3">
            <span className="text-ink-600">{stamp(revision.createdAt)}</span>
            <span className="type-micro">{revision.status ?? 'draft'}</span>
            <button
              type="button"
              onClick={() => void restore(revision.id)}
              disabled={running !== null}
              className="type-micro rounded-sm border border-ink-300 px-2 py-1 hover:border-ink-900 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {running === revision.id ? 'Restoring…' : 'Restore'}
            </button>
          </li>
        ))}
      </ul>
      {error ? <p className="mt-3 text-sm text-sale">{error}</p> : null}
    </div>
  );
}
