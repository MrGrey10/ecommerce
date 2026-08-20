import type { ProductDraftInput } from '@art-mento/shared-types';
import { requireAdmin } from '@/shared/admin/require-admin';
import { ProductForm } from '@/features/admin/ui/product-form';

export const dynamic = 'force-dynamic';

const blank: ProductDraftInput = {
  slug: '',
  name: { uk: '', en: '' },
  type: 'ring',
  metal: 'gold',
  metalColors: ['white'],
  fineness: '585',
  hasAssayMark: true,
  stones: [],
  averageWeightGrams: 1,
  shippingWeightGrams: 40,
  images: [],
  variants: [],
  tags: [],
  relatedProductIds: [],
};

export default async function NewProductPage() {
  await requireAdmin();

  return (
    <div>
      <h1 className="font-display text-3xl">New product</h1>
      <p className="mt-2 text-sm text-ink-600">
        Save a draft at any point. Publishing needs a slug, both names, one photo and one variant.
      </p>
      <div className="mt-8">
        <ProductForm productId={null} initial={blank} status="new" revisions={[]} />
      </div>
    </div>
  );
}
