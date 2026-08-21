'use client';

import Image from 'next/image';
import { useState } from 'react';
import type { LocalizedString } from '@art-mento/shared-types';
import { cdnUrl } from '@/shared/lib/cdn';

export interface GridAsset {
  id: string;
  key: string;
  mime: string;
  width: number | null;
  height: number | null;
  bytes: number;
  lqip: string | null;
  alt: LocalizedString | null;
  ready: boolean;
  createdAt: string;
  referenceCount: number;
}

type Outcome = Promise<{ ok: boolean; message?: string }>;

interface Props {
  assets: GridAsset[];
  onDelete: (assetId: string) => Outcome;
  onAltChange: (assetId: string, alt: LocalizedString) => Outcome;
}

const tile = 'space-y-2 rounded-sm border border-ink-300/60 p-3';
const small = 'w-full rounded-sm border border-ink-300 px-2 py-1 text-xs';
const action =
  'type-micro rounded-sm border border-ink-300 px-2 py-1 hover:border-ink-900 disabled:cursor-not-allowed disabled:opacity-50';

export function AssetGrid({ assets, onDelete, onAltChange }: Props) {
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, LocalizedString>>({});

  if (assets.length === 0) {
    return <p className="text-sm text-ink-600">No photos yet. Upload one above.</p>;
  }

  const altOf = (asset: GridAsset): LocalizedString =>
    drafts[asset.id] ?? asset.alt ?? { uk: '', en: '' };

  const run = async (assetId: string, work: () => Outcome) => {
    setError(null);
    setBusy(assetId);

    const result = await work();

    setBusy(null);
    setConfirming(null);

    if (!result.ok) {
      setError(result.message ?? 'that did not work');
    }
  };

  return (
    <div className="space-y-4">
      {error ? <p className="text-sm text-sale">{error}</p> : null}
      <ul className="grid grid-cols-1 gap-6 sm:grid-cols-3 lg:grid-cols-4">
        {assets.map((asset) => {
          const alt = altOf(asset);
          const inUse = asset.referenceCount > 0;

          return (
            <li key={asset.id} className={tile}>
              <div className="relative aspect-[3/4] overflow-hidden rounded-sm bg-sand-100">
                <Image
                  src={cdnUrl(asset.key)}
                  alt={alt.en}
                  fill
                  sizes="240px"
                  className="object-cover"
                  placeholder={asset.lqip ? 'blur' : 'empty'}
                  blurDataURL={asset.lqip ?? undefined}
                />
              </div>
              <p className="type-micro text-ink-600">
                {asset.width}×{asset.height}
              </p>
              <label className="block type-micro text-ink-600">
                Alt, uk
                <input
                  className={small}
                  value={alt.uk}
                  onChange={(event) =>
                    setDrafts((current) => ({
                      ...current,
                      [asset.id]: { ...alt, uk: event.target.value },
                    }))
                  }
                />
              </label>
              <label className="block type-micro text-ink-600">
                Alt, en
                <input
                  className={small}
                  value={alt.en}
                  onChange={(event) =>
                    setDrafts((current) => ({
                      ...current,
                      [asset.id]: { ...alt, en: event.target.value },
                    }))
                  }
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={action}
                  disabled={busy !== null}
                  onClick={() =>
                    void run(asset.id, () => onAltChange(asset.id, altOf(asset)))
                  }
                >
                  Save alt
                </button>
                {confirming === asset.id ? (
                  <>
                    <button
                      type="button"
                      className={action}
                      disabled={busy !== null}
                      onClick={() => void run(asset.id, () => onDelete(asset.id))}
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      className={action}
                      onClick={() => setConfirming(null)}
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className={action}
                    disabled={inUse || busy !== null}
                    onClick={() => setConfirming(asset.id)}
                  >
                    Delete
                  </button>
                )}
              </div>
              {inUse ? (
                <p className="type-micro text-ink-600">
                  Used in {asset.referenceCount} places, so it cannot be deleted.
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
