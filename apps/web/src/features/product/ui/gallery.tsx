'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';
import type { Locale } from '@art-mento/shared-types';
import type { ProductImage } from '@/shared/api/content.types';
import { pickLocalized } from '@/shared/lib/localized';
import { cdnUrl } from '@/shared/lib/cdn';
import {
  Carousel,
  CarouselNext,
  CarouselPrevious,
  CarouselSlide,
  CarouselThumb,
  CarouselViewport,
} from '@/shared/ui/carousel';

const FRAME = 'relative aspect-[3/4] overflow-hidden rounded-sm bg-sand-100';

export function Gallery({
  images,
  locale,
  name,
}: {
  images: ProductImage[];
  locale: Locale;
  name: string;
}) {
  const t = useTranslations();
  const altOf = (image: ProductImage) => pickLocalized(image.alt, locale) || name;

  const photo = (image: ProductImage, index: number) => (
    <Image
      src={cdnUrl(image.key)}
      alt={altOf(image)}
      fill
      sizes="(min-width: 1024px) 50vw, 100vw"
      className="object-cover"
      priority={index === 0}
      {...(image.lqip ? { placeholder: 'blur' as const, blurDataURL: image.lqip } : {})}
    />
  );

  if (images.length === 0) {
    return <div className={FRAME} />;
  }

  if (images.length === 1) {
    return <div className={FRAME}>{photo(images[0], 0)}</div>;
  }

  return (
    <Carousel options={{ loop: false }}>
      <CarouselViewport>
        {images.map((image, index) => (
          <CarouselSlide key={image.assetId}>
            <div className={FRAME}>{photo(image, index)}</div>
          </CarouselSlide>
        ))}
      </CarouselViewport>

      <div className="pointer-events-none absolute inset-x-4 top-1/2 flex -translate-y-1/2 justify-between">
        <CarouselPrevious label={t('gallery.previous')} className="pointer-events-auto" />
        <CarouselNext label={t('gallery.next')} className="pointer-events-auto" />
      </div>

      <ul className="mt-4 flex gap-3 overflow-x-auto">
        {images.map((image, index) => (
          <li key={`thumb-${image.assetId}`}>
            <CarouselThumb index={index} label={altOf(image)}>
              <Image
                src={cdnUrl(image.key)}
                alt=""
                fill
                sizes="80px"
                className="object-cover"
              />
            </CarouselThumb>
          </li>
        ))}
      </ul>
    </Carousel>
  );
}
