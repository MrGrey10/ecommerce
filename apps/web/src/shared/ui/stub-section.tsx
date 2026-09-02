import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { routing } from '@/i18n/routing';
import { asLocale } from '@/shared/lib/locale';
import { stubEntry, stubSlugs, type StubSection } from '@/shared/config/navigation';
import { StubPage, stubMetadata } from './stub-page';

type SectionParams = Promise<{ locale: string; slug: string }>;
type LocaleParams = Promise<{ locale: string }>;

const entryOrNotFound = (section: StubSection, slug: string) => {
  const entry = stubEntry(section, slug);

  if (!entry?.copyKey) {
    notFound();
  }

  return entry as { href: string; copyKey: string };
};

export const stubSectionParams = (section: StubSection) => () =>
  routing.locales.flatMap((locale) => stubSlugs(section).map((slug) => ({ locale, slug })));

export const stubSectionMetadata =
  (section: StubSection) =>
  async ({ params }: { params: SectionParams }): Promise<Metadata> => {
    const { locale: requested, slug } = await params;
    const locale = asLocale(requested);
    const entry = entryOrNotFound(section, slug);
    const t = await getTranslations({ locale });

    return stubMetadata({
      title: t(`${entry.copyKey}.title`),
      description: t(`${entry.copyKey}.intro`),
    });
  };

export const stubSectionPage = (section: StubSection) =>
  async function SectionStubPage({ params }: { params: SectionParams }) {
    const { locale: requested, slug } = await params;
    const locale = asLocale(requested);
    setRequestLocale(locale);
    const entry = entryOrNotFound(section, slug);

    return <StubPage locale={locale} copyKey={entry.copyKey} href={entry.href} />;
  };

export const stubPageParams = () => routing.locales.map((locale) => ({ locale }));

export const stubPageMetadata =
  (copyKey: string) =>
  async ({ params }: { params: LocaleParams }): Promise<Metadata> => {
    const locale = asLocale((await params).locale);
    const t = await getTranslations({ locale });

    return stubMetadata({
      title: t(`${copyKey}.title`),
      description: t(`${copyKey}.intro`),
    });
  };

export const stubStaticPage = (copyKey: string, href: string) =>
  async function StaticStubPage({ params }: { params: LocaleParams }) {
    const locale = asLocale((await params).locale);
    setRequestLocale(locale);

    return <StubPage locale={locale} copyKey={copyKey} href={href} />;
  };
