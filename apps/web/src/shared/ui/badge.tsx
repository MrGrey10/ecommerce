import type { ReactNode } from 'react';

const TONE = {
  quiet: 'border-ink-300 text-ink-600',
  sale: 'border-sale bg-paper text-sale',
  gold: 'border-gold-500 text-gold-500',
} as const;

export function Badge({
  children,
  tone = 'quiet',
}: {
  children: ReactNode;
  tone?: keyof typeof TONE;
}) {
  return (
    <span className={`type-micro inline-block rounded-sm border px-2 py-1 ${TONE[tone]}`}>
      {children}
    </span>
  );
}
