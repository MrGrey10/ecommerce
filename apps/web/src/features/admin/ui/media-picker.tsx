'use client';

import { useState } from 'react';
import type { FieldErrors, ProductImageInput } from '@art-mento/shared-types';
import { finishUpload, startUpload } from '@/features/admin/actions';
import { cdnUrl } from '@/shared/lib/cdn';
import { readImageFile, sha256 } from '@/features/admin/model/upload';
import { FieldError, errorProps } from './field-error';
import { FocalPicker } from './focal-picker';

interface Props {
  images: ProductImageInput[];
  onChange: (images: ProductImageInput[]) => void;
  errors?: FieldErrors;
}

interface KnownAsset extends ProductImageInput {
  key?: string;
}

export function MediaPicker({ images, onChange, errors = {} }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [keys, setKeys] = useState<Record<string, string>>({});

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
        alt: { uk: file.name, en: file.name },
      });

      if (!finished.ok) {
        throw new Error(finished.message ?? 'the asset could not be registered');
      }

      setKeys((current) => ({ ...current, [presigned.assetId]: presigned.key }));
      onChange([
        ...images,
        {
          assetId: presigned.assetId,
          alt: { uk: file.name, en: file.name },
          order: images.length,
        },
      ]);
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'the upload failed');
    } finally {
      setBusy(false);
    }
  };

  const known = images as KnownAsset[];

  return (
    <div className="space-y-4">
      <label className="inline-block cursor-pointer rounded-sm border border-ink-900 px-4 py-2 text-sm">
        {busy ? 'Uploading' : 'Add photo'}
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

      {images.length === 0 ? (
        <p className="text-sm text-ink-600">A published product needs at least one photo.</p>
      ) : (
        <ul className="grid grid-cols-3 gap-4 sm:grid-cols-4">
          {known.map((image, index) => {
            const key = image.key ?? keys[image.assetId];

            return (
              <li key={image.assetId} className="space-y-2">
                {key ? (
                  <FocalPicker
                    src={cdnUrl(key)}
                    alt={image.alt.en}
                    focal={image.focal}
                    onChange={(focal) =>
                      onChange(
                        images.map((candidate, position) =>
                          position === index ? { ...candidate, focal } : candidate,
                        ),
                      )
                    }
                  />
                ) : (
                  <div className="relative aspect-[3/4] overflow-hidden rounded-sm bg-sand-100" />
                )}
                <input
                  value={image.alt.uk}
                  onChange={(event) =>
                    onChange(
                      images.map((candidate, position) =>
                        position === index
                          ? { ...candidate, alt: { ...candidate.alt, uk: event.target.value } }
                          : candidate,
                      ),
                    )
                  }
                  aria-label={`Alt text uk for photo ${index + 1}`}
                  {...errorProps(errors, `images.${index}.alt.uk`)}
                  className="w-full rounded-sm border border-ink-300 px-2 py-1 text-xs"
                />
                <FieldError errors={errors} path={`images.${index}.alt.uk`} />
                <input
                  value={image.alt.en}
                  onChange={(event) =>
                    onChange(
                      images.map((candidate, position) =>
                        position === index
                          ? { ...candidate, alt: { ...candidate.alt, en: event.target.value } }
                          : candidate,
                      ),
                    )
                  }
                  aria-label={`Alt text en for photo ${index + 1}`}
                  {...errorProps(errors, `images.${index}.alt.en`)}
                  className="w-full rounded-sm border border-ink-300 px-2 py-1 text-xs"
                />
                <FieldError errors={errors} path={`images.${index}.alt.en`} />
                <button
                  type="button"
                  onClick={() =>
                    onChange(
                      images
                        .filter((_, position) => position !== index)
                        .map((candidate, position) => ({ ...candidate, order: position })),
                    )
                  }
                  className="type-micro text-sale"
                >
                  remove
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
