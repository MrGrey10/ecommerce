import { listAssets } from '@/features/admin/actions';
import { requireAdmin } from '@/shared/admin/require-admin';
import { MediaLibrary } from '@/features/admin/ui/media-library';

export const dynamic = 'force-dynamic';

export default async function MediaPage() {
  await requireAdmin();
  const assets = await listAssets();

  return (
    <div>
      <h1 className="font-display text-3xl">Media</h1>
      <p className="mt-2 text-sm text-ink-600">
        Photos upload straight to the bucket. jpeg, png, webp or avif, up to 15 MB.
      </p>
      <MediaLibrary assets={assets} />
    </div>
  );
}
