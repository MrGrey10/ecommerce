import type { ComponentProps, ElementType } from 'react';
import { cn } from '@/shared/lib/cn';

type Props = ComponentProps<'div'> & { as?: ElementType };

export function Container({ as, className, ...props }: Props) {
  const Component = as ?? 'div';

  return <Component className={cn('mx-auto w-full max-w-[1280px] px-6', className)} {...props} />;
}
