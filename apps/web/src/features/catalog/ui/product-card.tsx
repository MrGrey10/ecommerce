import Image from 'next/image';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { Locale, ProductListItem } from '@art-mento/shared-types';
import { pickLocalized } from '@/shared/lib/localized';
import { discountPercent, formatUah } from '@/shared/lib/money';
import { cdnUrl } from '@/shared/lib/cdn';
import { Badge } from '@/shared/ui/badge';

const BADGE_LABEL: Record<string, string> = {
  new: 'new',
  bestseller: 'bestseller',
  outlet: 'outlet',
  'price-of-week': 'priceOfWeek',
  engravable: 'engravable',
  certificate: 'certificate',
};

export function ProductCard({
  product,
  locale,
  headingLevel = 2,
}: {
  product: ProductListItem;
  locale: Locale;
  headingLevel?: 2 | 3;
}) {
  const t = useTranslations();
  const name = pickLocalized(product.name, locale);
  const discount = discountPercent(product.fromPriceUah, product.compareAtFromPriceUah);
  const badges = product.tags.map((tag) => BADGE_LABEL[tag]).filter(Boolean).slice(0, 2);
  const Heading = headingLevel === 3 ? 'h3' : 'h2';

  return (
    <Link
      href={`/${locale}/product/${product.slug}/${product.defaultSku}`}
      className="group block"
    >
      <div className="relative aspect-[3/4] overflow-hidden rounded-sm bg-sand-100">
        {product.card ? (
          <Image
            src={cdnUrl(product.card.key)}
            alt={pickLocalized(product.card.alt, locale) || name}
            fill
            sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"
            className="object-cover transition-transform duration-700 group-hover:scale-[1.03]"
            {...(product.card.lqip ? { placeholder: 'blur' as const, blurDataURL: product.card.lqip } : {})}
          />
        ) : null}
        {discount ? (
          <span className="absolute top-3 left-3">
            <Badge tone="sale">{t('badge.sale', { percent: discount })}</Badge>
          </span>
        ) : null}
      </div>

      <div className="mt-4 flex items-baseline justify-between gap-4">
        <Heading className="font-display text-xl leading-tight group-hover:text-gold-500">{name}</Heading>
        <p className="type-price shrink-0 text-lg">
          <span className="type-micro mr-1 align-middle text-ink-600">{`${t('shop.from')}\u00a0`}</span>
          {formatUah(product.fromPriceUah, locale)}
        </p>
      </div>

      <p className="mt-1 type-micro text-ink-600">
        {t(product.metal === 'gold' ? 'spec.metalGold' : 'spec.metalSilver')} · {product.fineness}
      </p>

      {badges.length > 0 ? (
        <p className="mt-3 flex gap-2">
          {badges.map((badge) => (
            <Badge key={badge}>{t(`badge.${badge}`)}</Badge>
          ))}
        </p>
      ) : null}
    </Link>
  );
}
