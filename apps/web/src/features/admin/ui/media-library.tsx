'use client';

import Image from 'next/image';
import { useState } from 'react';
import { finishUpload, startUpload } from '@/features/admin/actions';
import { cdnUrl } from '@/shared/lib/cdn';
import { readImageFile, sha256 } from '@/features/admin/model/upload';

interface Uploaded {
  assetId: string;
  key: string;
  width: number;
  height: number;
}

export function MediaLibrary() {
  const [uploaded, setUploaded] = useState<Uploaded[]>([]);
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

      setUploaded((current) => [
        { assetId: presigned.assetId, key: presigned.key, width: measured.width, height: measured.height },
        ...current,
      ]);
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

      {uploaded.length === 0 ? (
        <p className="text-sm text-ink-600">Uploads from this session appear here.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-6 sm:grid-cols-4">
          {uploaded.map((asset) => (
            <li key={asset.assetId} className="space-y-2">
              <div className="relative aspect-[3/4] overflow-hidden rounded-sm bg-sand-100">
                <Image src={cdnUrl(asset.key)} alt="" fill sizes="240px" className="object-cover" />
              </div>
              <p className="type-micro text-ink-600">
                {asset.width}×{asset.height}
              </p>
              <p className="break-all text-xs text-ink-300">{asset.key}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
