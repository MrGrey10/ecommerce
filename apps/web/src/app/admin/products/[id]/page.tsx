import { notFound } from 'next/navigation';
import type { ProductDraftInput } from '@art-mento/shared-types';
import {
  AdminApiError,
  adminGetProduct,
  adminListRevisions,
  adminPreviewToken,
} from '@/shared/admin/client';
import { requireAdmin } from '@/shared/admin/require-admin';
import { stonesToDraft } from '@/features/admin/model/stone-draft';
import { ProductForm } from '@/features/admin/ui/product-form';

export const dynamic = 'force-dynamic';

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  const claims = await requireAdmin();
  const { id } = await params;

  try {
    const [product, revisions, preview] = await Promise.all([
      adminGetProduct(claims.sub, id),
      adminListRevisions(claims.sub, id),
      adminPreviewToken(claims.sub, id),
    ]);

    const previewSku = product.variants[0]?.sku ?? '';

    const initial: ProductDraftInput = {
      slug: product.slug,
      name: product.name,
      description: product.description ?? undefined,
      aboutCollection: product.aboutCollection ?? undefined,
      careNotes: product.careNotes ?? undefined,
      type: product.type as ProductDraftInput['type'],
      subtype: product.subtype ?? undefined,
      collectionId: undefined,
      gender: (product.gender ?? undefined) as ProductDraftInput['gender'],
      metal: product.metal,
      metalColors: product.metalColors,
      fineness: product.fineness,
      coating: (product.coating ?? undefined) as ProductDraftInput['coating'],
      hasAssayMark: product.hasAssayMark,
      stones: stonesToDraft(product.stones),
      averageWeightGrams: product.averageWeightGrams,
      dimensionsMm: product.dimensionsMm ?? undefined,
      shippingWeightGrams: product.shippingWeightGrams,
      images: product.images.map((image, index) => ({
        assetId: image.assetId,
        alt: image.alt,
        focal: image.focal ?? undefined,
        order: image.order ?? index,
      })),
      engraving: (product.engraving ?? undefined) as ProductDraftInput['engraving'],
      madeToOrderDays: product.madeToOrderDays ?? undefined,
      variants: product.variants.map((variant, index) => ({
        sku: variant.sku,
        metalColor: variant.metalColor,
        size: variant.size ?? undefined,
        caratTotal: variant.caratTotal ?? undefined,
        priceUah: variant.priceUah,
        compareAtPriceUah: variant.compareAtPriceUah ?? undefined,
        weightGrams: variant.weightGrams ?? undefined,
        order: variant.order ?? index,
      })),
      tags: product.tags as ProductDraftInput['tags'],
      seo: (product.seo ?? undefined) as ProductDraftInput['seo'],
      relatedProductIds: [],
    };

    return (
      <div>
        <h1 className="font-display text-3xl">{product.name.uk || product.name.en || product.slug}</h1>
        <p className="mt-2 type-micro text-ink-600">{product.slug}</p>
        <div className="mt-8">
          <ProductForm
            productId={product.id}
            initial={initial}
            status={product.status}
            revisions={revisions}
            previewUrl={
              previewSku
                ? `/api/preview?id=${product.id}&token=${preview.token}&slug=${product.slug}&sku=${previewSku}`
                : undefined
            }
          />
        </div>
      </div>
    );
  } catch (error) {
    if (error instanceof AdminApiError && error.status === 404) {
      notFound();
    }

    throw error;
  }
}
