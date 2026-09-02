import { Fragment } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { Locale } from '@art-mento/shared-types';
import { localeHref } from '@/shared/config/navigation';
import { breadcrumbJsonLd, jsonLdScript } from '@/shared/lib/jsonld';

export interface Crumb {
  label: string;
  href: string;
}

export function Breadcrumbs({ locale, items }: { locale: Locale; items: Crumb[] }) {
  const t = useTranslations();
  const trail: Crumb[] = [{ label: t('nav.home'), href: '/' }, ...items];

  return (
    <nav aria-label={t('nav.breadcrumbs')} className="type-micro text-ink-600">
      <ol className="flex flex-wrap items-center gap-2">
        {trail.map((crumb, index) => (
          <Fragment key={`${crumb.href}-${index}`}>
            {index > 0 ? <li aria-hidden>·</li> : null}
            <li>
              {index < trail.length - 1 ? (
                <Link
                  href={localeHref(locale, crumb.href)}
                  className="transition-colors hover:text-gold-500"
                >
                  {crumb.label}
                </Link>
              ) : (
                <span aria-current="page" className="text-ink-900">
                  {crumb.label}
                </span>
              )}
            </li>
          </Fragment>
        ))}
      </ol>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLdScript(
            breadcrumbJsonLd({
              locale,
              trail: trail.map((crumb) => ({
                name: crumb.label,
                url: localeHref(locale, crumb.href),
              })),
            }),
          ),
        }}
      />
    </nav>
  );
}
