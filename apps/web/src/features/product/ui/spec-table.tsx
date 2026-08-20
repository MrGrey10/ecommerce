import { useTranslations } from 'next-intl';
import type { Locale } from '@art-mento/shared-types';
import type { ProductDetail, ProductVariant } from '@/shared/api/content.types';

const COLOR_KEY = { white: 'colorWhite', yellow: 'colorYellow', red: 'colorRed' } as const;

export function SpecTable({
  product,
  variant,
  locale,
}: {
  product: ProductDetail;
  variant: ProductVariant;
  locale: Locale;
}) {
  const t = useTranslations();
  const empty = t('spec.empty');
  const numberFormat = new Intl.NumberFormat(locale === 'uk' ? 'uk-UA' : 'en-US');

  const grams = (value?: number | null) =>
    value ? t('spec.grams', { value: numberFormat.format(value) }) : empty;

  const stones = product.stones.filter((stone) => stone.kind !== 'none');
  const certificate = stones.find((stone) => stone.certificate)?.certificate;

  const rows: { label: string; value: string }[] = [
    { label: t('spec.sku'), value: variant.sku },
    {
      label: t('spec.metal'),
      value: t(product.metal === 'gold' ? 'spec.metalGold' : 'spec.metalSilver'),
    },
    { label: t('spec.fineness'), value: product.fineness },
    { label: t('spec.metalColor'), value: t(`spec.${COLOR_KEY[variant.metalColor]}`) },
    { label: t('spec.coating'), value: product.coating ?? empty },
    {
      label: variant.weightGrams ? t('spec.weightExact') : t('spec.weight'),
      value: grams(variant.weightGrams ?? product.averageWeightGrams),
    },
    {
      label: t('spec.dimensions'),
      value: product.dimensionsMm
        ? t('spec.millimetres', {
            value: `${product.dimensionsMm.length} × ${product.dimensionsMm.width} × ${product.dimensionsMm.height}`,
          })
        : empty,
    },
    {
      label: t('spec.stones'),
      value:
        stones.length > 0
          ? stones
              .map((stone) =>
                [stone.kind, stone.count ? `×${stone.count}` : null, stone.caratTotal ? `${stone.caratTotal} ct` : null]
                  .filter(Boolean)
                  .join(' '),
              )
              .join(', ')
          : empty,
    },
    {
      label: t('spec.certificate'),
      value: certificate ? `${certificate.lab} ${certificate.number}` : empty,
    },
    {
      label: t('spec.assayMark'),
      value: product.hasAssayMark ? t('spec.assayMarkYes') : t('spec.assayMarkNo'),
    },
  ];

  return (
    <section className="mt-12">
      <h2 className="font-display text-2xl">{t('product.specTitle')}</h2>
      <dl className="mt-4 divide-y divide-ink-300/40 border-t border-ink-300/40 text-sm">
        {rows.map((row) => (
          <div key={row.label} className="flex justify-between gap-6 py-3">
            <dt className="text-ink-600">{row.label}</dt>
            <dd className="text-right">{row.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
