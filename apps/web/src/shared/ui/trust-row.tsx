import { useTranslations } from 'next-intl';
import { BadgeCheck, Lock, RefreshCcw, ShieldCheck } from 'lucide-react';
import { Container } from './container';

const ITEMS = [
  { key: 'trust.assayMark', Icon: BadgeCheck },
  { key: 'trust.warranty', Icon: ShieldCheck },
  { key: 'trust.exchange', Icon: RefreshCcw },
  { key: 'trust.payment', Icon: Lock },
] as const;

export function TrustRow() {
  const t = useTranslations();

  return (
    <section className="border-y border-ink-300/40 bg-sand-100">
      <Container className="grid gap-6 py-8 sm:grid-cols-2 lg:grid-cols-4">
        {ITEMS.map(({ key, Icon }) => (
          <p key={key} className="type-micro flex items-center gap-3 text-ink-600">
            <Icon aria-hidden className="size-4 shrink-0 text-gold-500" />
            {t(key)}
          </p>
        ))}
      </Container>
    </section>
  );
}
