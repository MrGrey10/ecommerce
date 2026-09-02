import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Container } from '@/shared/ui/container';

export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('home');

  return (
    <Container as="main" className="py-24">
      <h1 className="max-w-3xl font-display text-5xl leading-[1.05]">{t('title')}</h1>
      <p className="mt-6 max-w-xl text-ink-600">{t('description')}</p>
    </Container>
  );
}
