import Image from 'next/image';
import Link from 'next/link';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { PenLine, RefreshCcw, ShieldCheck, Truck } from 'lucide-react';
import { productTypeSchema, type ProductListItem } from '@art-mento/shared-types';
import { asLocale } from '@/shared/lib/locale';
import { listProducts } from '@/shared/api/content';
import { HERO_SLIDES } from '@/shared/config/hero';
import { categoryPath, localeHref } from '@/shared/config/navigation';
import { pickLocalized } from '@/shared/lib/localized';
import { cdnUrl } from '@/shared/lib/cdn';
import { Container } from '@/shared/ui/container';
import { HeroSlider } from '@/features/home/ui/hero-slider';
import { ProductRail } from '@/features/catalog/ui/product-rail';

export const revalidate = 3600;

const USP = [
  { key: 'home.uspEngraving', Icon: PenLine },
  { key: 'home.uspDelivery', Icon: Truck },
  { key: 'home.uspExchange', Icon: RefreshCcw },
  { key: 'home.uspAssay', Icon: ShieldCheck },
] as const;

const withPhoto = (products: ProductListItem[]): ProductListItem[] =>
  products.filter((product) => product.card);

const bestsellers = (products: ProductListItem[]): ProductListItem[] => {
  const tagged = products.filter((product) => product.tags.includes('bestseller'));

  return (tagged.length >= 4 ? tagged : products).slice(0, 8);
};

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = asLocale((await params).locale);
  setRequestLocale(locale);

  const t = await getTranslations();
  const products = await listProducts();
  const photographed = withPhoto(products);

  const categories = productTypeSchema.options.flatMap((type) => {
    const product = photographed.find((candidate) => candidate.type === type);

    return product?.card ? [{ type, card: product.card }] : [];
  });

  const story = photographed[3];

  return (
    <main>
      <HeroSlider slides={HERO_SLIDES} locale={locale} />

      <Container className="py-16 lg:py-24">
        <h2 className="font-display text-3xl leading-tight">{t('home.categories')}</h2>

        <ul className="mt-10 grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-4">
          {categories.map(({ type, card }) => (
            <li key={type}>
              <Link href={localeHref(locale, categoryPath(type))} className="group block">
                <span className="relative block aspect-square overflow-hidden rounded-sm bg-sand-100">
                  <Image
                    src={cdnUrl(card.key)}
                    alt=""
                    fill
                    sizes="(min-width: 1024px) 25vw, 50vw"
                    className="object-cover transition-transform duration-700 group-hover:scale-[1.03]"
                    {...(card.lqip ? { placeholder: 'blur' as const, blurDataURL: card.lqip } : {})}
                  />
                </span>
                <span className="type-micro mt-4 block transition-colors group-hover:text-gold-500">
                  {t(`menu.type.${type}`)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Container>

      <Container className="pb-16 lg:pb-24">
        <ProductRail
          products={bestsellers(products)}
          locale={locale}
          title={t('home.bestsellers')}
          href="/shop"
        />
      </Container>

      <section className="border-y border-ink-300/40 bg-paper">
        <Container className="grid gap-8 py-14 sm:grid-cols-2 lg:grid-cols-4">
          {USP.map(({ key, Icon }) => (
            <p key={key} className="flex items-start gap-3 text-sm text-ink-600">
              <Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-gold-500" />
              {t(key)}
            </p>
          ))}
        </Container>
      </section>

      <Container className="grid items-center gap-12 py-16 lg:grid-cols-2 lg:gap-20 lg:py-24">
        {story?.card ? (
          <span className="relative block aspect-[4/3] overflow-hidden rounded-sm bg-sand-100">
            <Image
              src={cdnUrl(story.card.key)}
              alt={pickLocalized(story.card.alt, locale)}
              fill
              sizes="(min-width: 1024px) 50vw, 100vw"
              className="object-cover"
            />
          </span>
        ) : null}

        <div className="max-w-lg">
          <h2 className="font-display text-3xl leading-tight">{t('home.storyTitle')}</h2>
          <p className="mt-5 text-ink-600">{t('home.storyText')}</p>
          <Link
            href={localeHref(locale, '/about')}
            className="type-micro mt-8 inline-block border-b border-ink-900 pb-2 transition-colors hover:border-gold-500 hover:text-gold-500"
          >
            {t('home.storyCta')}
          </Link>
        </div>
      </Container>
    </main>
  );
}
