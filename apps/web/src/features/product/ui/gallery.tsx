import Image from 'next/image';
import type { Locale } from '@art-mento/shared-types';
import type { ProductImage } from '@/shared/api/content.types';
import { pickLocalized } from '@/shared/lib/localized';
import { cdnUrl } from '@/shared/lib/cdn';

export function Gallery({
  images,
  locale,
  name,
}: {
  images: ProductImage[];
  locale: Locale;
  name: string;
}) {
  if (images.length === 0) {
    return <div className="aspect-[3/4] rounded-sm bg-sand-100" />;
  }

  return (
    <div className="space-y-4">
      {images.map((image, index) => (
        <div key={image.assetId} className="relative aspect-[3/4] overflow-hidden rounded-sm bg-sand-100">
          <Image
            src={cdnUrl(image.key)}
            alt={pickLocalized(image.alt, locale) || name}
            fill
            sizes="(min-width: 1024px) 50vw, 100vw"
            className="object-cover"
            priority={index === 0}
            {...(image.lqip ? { placeholder: 'blur' as const, blurDataURL: image.lqip } : {})}
          />
        </div>
      ))}
    </div>
  );
}
