import type { Metadata } from 'next';
import { useTranslations } from 'next-intl';
import type { Locale } from '@art-mento/shared-types';
import { Breadcrumbs } from './breadcrumbs';
import { Container } from './container';

export const stubMetadata = ({
  title,
  description,
}: {
  title: string;
  description: string;
}): Metadata => ({
  title,
  description,
  robots: { index: false, follow: true },
});

export function StubPage({
  locale,
  copyKey,
  href,
}: {
  locale: Locale;
  copyKey: string;
  href: string;
}) {
  const t = useTranslations();

  return (
    <Container as="main" className="py-16">
      <Breadcrumbs locale={locale} items={[{ label: t(`${copyKey}.label`), href }]} />

      <header className="mt-8 max-w-2xl">
        <h1 className="font-display text-4xl leading-tight">{t(`${copyKey}.title`)}</h1>
        <p className="mt-4 text-ink-600">{t(`${copyKey}.intro`)}</p>
      </header>
    </Container>
  );
}
