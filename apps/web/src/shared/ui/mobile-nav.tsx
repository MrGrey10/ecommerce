'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Menu, X } from 'lucide-react';
import type { Locale } from '@art-mento/shared-types';
import {
  CATALOG_MENU,
  FOOTER_GROUPS,
  PRIMARY_NAV,
  localeHref,
  type NavEntry,
} from '@/shared/config/navigation';
import { Button } from './button';
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from './sheet';

const HELP_GROUP = FOOTER_GROUPS.find((group) => group.labelKey === 'footer.group.help');

export function MobileNav({ locale }: { locale: Locale }) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  const [, ...secondary] = PRIMARY_NAV;

  const section = (entries: NavEntry[], className: string) => (
    <ul className={className}>
      {entries.map((entry) => (
        <li key={entry.href}>
          <SheetClose asChild>
            <Link
              href={localeHref(locale, entry.href)}
              className="block py-2 transition-colors hover:text-gold-500"
            >
              {t(entry.labelKey)}
            </Link>
          </SheetClose>
        </li>
      ))}
    </ul>
  );

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="quiet" size="icon" aria-label={t('nav.menu')} className="-ml-3">
          <Menu aria-hidden className="size-5" />
        </Button>
      </SheetTrigger>

      <SheetContent aria-describedby={undefined}>
        <div className="flex items-center justify-between border-b border-ink-300/40 px-6 py-4">
          <SheetTitle className="type-micro">{t('nav.menu')}</SheetTitle>
          <SheetClose asChild>
            <Button variant="quiet" size="icon" aria-label={t('nav.close')} className="-mr-3">
              <X aria-hidden className="size-5" />
            </Button>
          </SheetClose>
        </div>

        <nav className="px-6 py-6">
          {section(CATALOG_MENU, 'font-display text-2xl leading-snug')}
          {section(secondary, 'mt-8 border-t border-ink-300/40 pt-6 text-sm')}
          {HELP_GROUP ? section(HELP_GROUP.items, 'mt-6 type-micro text-ink-600') : null}
        </nav>
      </SheetContent>
    </Sheet>
  );
}
