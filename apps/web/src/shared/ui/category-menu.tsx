'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { Locale } from '@art-mento/shared-types';
import { CATALOG_MENU, PRIMARY_NAV, localeHref } from '@/shared/config/navigation';
import { Container } from './container';
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
} from './navigation-menu';

const PANEL_LINK = 'block py-1.5 text-sm text-ink-900 transition-colors hover:text-gold-500';
const TOP_LINK = 'type-micro block py-2 text-ink-900 transition-colors hover:text-gold-500';

export function CategoryMenu({ locale }: { locale: Locale }) {
  const t = useTranslations();
  const [catalog, ...rest] = PRIMARY_NAV;

  return (
    <NavigationMenu delayDuration={100}>
      <NavigationMenuList className="flex items-center gap-8">
        <NavigationMenuItem>
          <NavigationMenuTrigger>{t(catalog.labelKey)}</NavigationMenuTrigger>
          <NavigationMenuContent>
            <Container className="grid grid-cols-2 gap-x-12 gap-y-1 py-10 md:grid-cols-4">
              {CATALOG_MENU.map((entry) => (
                <NavigationMenuLink asChild key={entry.href}>
                  <Link href={localeHref(locale, entry.href)} className={PANEL_LINK}>
                    {t(entry.labelKey)}
                  </Link>
                </NavigationMenuLink>
              ))}
            </Container>
          </NavigationMenuContent>
        </NavigationMenuItem>

        {rest.map((entry) => (
          <NavigationMenuItem key={entry.href}>
            <NavigationMenuLink asChild>
              <Link href={localeHref(locale, entry.href)} className={TOP_LINK}>
                {t(entry.labelKey)}
              </Link>
            </NavigationMenuLink>
          </NavigationMenuItem>
        ))}
      </NavigationMenuList>
    </NavigationMenu>
  );
}
