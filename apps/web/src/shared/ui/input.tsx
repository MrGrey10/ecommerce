import type { ComponentProps } from 'react';
import { cn } from '@/shared/lib/cn';

export function Input({ className, type = 'text', ...props }: ComponentProps<'input'>) {
  return (
    <input
      type={type}
      className={cn(
        'h-11 w-full rounded-sm border border-ink-300 bg-paper px-4 text-sm text-ink-900 transition-colors placeholder:text-ink-300 hover:border-ink-600 disabled:cursor-not-allowed disabled:bg-sand-100',
        className,
      )}
      {...props}
    />
  );
}
