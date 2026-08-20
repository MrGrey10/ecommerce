import Link from 'next/link';
import { listAdminProducts } from '@/shared/admin/client';
import { requireAdmin } from '@/shared/admin/require-admin';
import { formatUah } from '@/shared/lib/money';
import { ProductFilters } from '@/features/admin/ui/product-filters';

export const dynamic = 'force-dynamic';

const STATUS_TONE: Record<string, string> = {
  published: 'text-success',
  draft: 'text-ink-600',
  archived: 'text-ink-300',
};

export default async function AdminProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; search?: string }>;
}) {
  const claims = await requireAdmin();
  const { status, search } = await searchParams;
  const products = await listAdminProducts(claims.sub, { status, search });

  return (
    <div>
      <div className="flex items-baseline justify-between gap-6">
        <h1 className="font-display text-3xl">Products</h1>
        <Link
          href="/admin/products/new"
          className="rounded-sm bg-ink-900 px-4 py-2 text-sm text-paper"
        >
          New product
        </Link>
      </div>

      <ProductFilters status={status} search={search} />

      {products.length === 0 ? (
        <p className="mt-10 text-sm text-ink-600">
          Nothing here yet. Create a product, or clear the filters.
        </p>
      ) : (
        <table className="mt-8 w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-ink-300/60 text-left type-micro text-ink-600">
              <th className="py-3 pr-4 font-medium">Name</th>
              <th className="py-3 pr-4 font-medium">Status</th>
              <th className="py-3 pr-4 font-medium">Variants</th>
              <th className="py-3 pr-4 font-medium">Price</th>
              <th className="py-3 font-medium">Updated</th>
            </tr>
          </thead>
          <tbody>
            {products.map((product) => (
              <tr key={product.id} className="border-b border-ink-300/30 hover:bg-sand-50">
                <td className="py-3 pr-4">
                  <Link href={`/admin/products/${product.id}`} className="hover:text-gold-500">
                    {product.name.uk || product.name.en || product.slug}
                  </Link>
                  <span className="block type-micro text-ink-300">{product.slug}</span>
                </td>
                <td className={`py-3 pr-4 type-micro ${STATUS_TONE[product.status] ?? ''}`}>
                  {product.status}
                </td>
                <td className="py-3 pr-4 type-price">{product.variantCount}</td>
                <td className="py-3 pr-4 type-price">
                  {product.fromPriceUah === null
                    ? '—'
                    : product.fromPriceUah === product.toPriceUah
                      ? formatUah(product.fromPriceUah, 'uk')
                      : `${formatUah(product.fromPriceUah, 'uk')} – ${formatUah(product.toPriceUah ?? product.fromPriceUah, 'uk')}`}
                </td>
                <td className="py-3 type-micro text-ink-600">
                  {new Date(product.updatedAt).toISOString().slice(0, 16).replace('T', ' ')}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
