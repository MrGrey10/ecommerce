'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  deleteAsset,
  finishUpload,
  setAssetAlt,
  startUpload,
} from '@/features/admin/actions';
import { readImageFile, sha256 } from '@/features/admin/model/upload';
import { AssetGrid, type GridAsset } from './asset-grid';

interface Props {
  assets: GridAsset[];
}

export function MediaLibrary({ assets }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const upload = async (file: File) => {
    setBusy(true);
    setError(null);

    try {
      const checksum = await sha256(file);
      const started = await startUpload({ mime: file.type, bytes: file.size, checksum });
      const presigned = started.data;

      if (!started.ok || !presigned) {
        throw new Error(started.message ?? 'the upload could not start');
      }

      const put = await fetch(presigned.uploadUrl, {
        method: 'PUT',
        body: file,
        headers: { 'content-type': file.type },
      });

      if (!put.ok) {
        throw new Error(`the bucket refused the upload with ${put.status}`);
      }

      const measured = await readImageFile(file);
      const finished = await finishUpload({
        assetId: presigned.assetId,
        width: measured.width,
        height: measured.height,
        lqip: measured.lqip,
      });

      if (!finished.ok) {
        throw new Error(finished.message ?? 'the asset could not be registered');
      }

      router.refresh();
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'the upload failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-8 space-y-6">
      <label className="inline-block cursor-pointer rounded-sm border border-ink-900 px-4 py-2 text-sm">
        {busy ? 'Uploading' : 'Upload photo'}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif"
          className="hidden"
          disabled={busy}
          onChange={(event) => {
            const file = event.target.files?.[0];

            if (file) {
              void upload(file);
            }

            event.target.value = '';
          }}
        />
      </label>

      {error ? <p className="text-sm text-sale">{error}</p> : null}

      <AssetGrid
        assets={assets}
        onDelete={(assetId) =>
          deleteAsset(assetId).then((result) => {
            if (result.ok) {
              router.refresh();
            }

            return result;
          })
        }
        onAltChange={(assetId, alt) =>
          setAssetAlt(assetId, alt).then((result) => {
            if (result.ok) {
              router.refresh();
            }

            return result;
          })
        }
      />
    </div>
  );
}
