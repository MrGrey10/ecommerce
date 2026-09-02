import type { ComponentProps } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/shared/lib/cn';

const badgeVariants = cva('type-micro inline-block rounded-sm border px-2 py-1', {
  variants: {
    tone: {
      quiet: 'border-ink-300 text-ink-600',
      sale: 'border-sale bg-paper text-sale',
      gold: 'border-gold-500 text-gold-500',
    },
  },
  defaultVariants: { tone: 'quiet' },
});

export type BadgeProps = ComponentProps<'span'> & VariantProps<typeof badgeVariants>;

export function Badge({ className, tone, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}

export { badgeVariants };
