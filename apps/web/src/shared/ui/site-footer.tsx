import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { Locale } from '@art-mento/shared-types';
import { FOOTER_GROUPS, localeHref } from '@/shared/config/navigation';
import { Container } from './container';

export function SiteFooter({ locale }: { locale: Locale }) {
  const t = useTranslations();
  const year = String(new Date().getFullYear());

  return (
    <footer className="border-t border-ink-300/40 bg-paper">
      <Container className="py-16">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-5">
          {FOOTER_GROUPS.map((group) => (
            <nav key={group.labelKey} aria-labelledby={group.labelKey}>
              <h2 id={group.labelKey} className="type-micro text-ink-900">
                {t(group.labelKey)}
              </h2>
              <ul className="mt-4 space-y-2 text-sm text-ink-600">
                {group.items.map((entry) => (
                  <li key={entry.href}>
                    <Link
                      href={localeHref(locale, entry.href)}
                      className="transition-colors hover:text-gold-500"
                    >
                      {t(entry.labelKey)}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <div className="type-micro mt-14 flex flex-wrap items-baseline justify-between gap-4 border-t border-ink-300/40 pt-8 text-ink-600">
          <p>{`${t('nav.brand')} · ${t('footer.city')}`}</p>
          <p>{t('footer.rights', { year })}</p>
        </div>
      </Container>
    </footer>
  );
}
