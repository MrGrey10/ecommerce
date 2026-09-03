'use client';

import { useTranslations } from 'next-intl';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui/select';
import type { SortOrder } from '../model/facets';

const DEFAULT = 'default';

export function SortSelect({
  value,
  onChange,
}: {
  value: SortOrder | undefined;
  onChange: (next: SortOrder | undefined) => void;
}) {
  const t = useTranslations();

  return (
    <Select
      value={value ?? DEFAULT}
      onValueChange={(next) => onChange(next === DEFAULT ? undefined : (next as SortOrder))}
    >
      <SelectTrigger aria-label={t('sort.label')} className="type-micro h-9">
        <SelectValue />
      </SelectTrigger>

      <SelectContent>
        <SelectItem value={DEFAULT}>{t('sort.default')}</SelectItem>
        <SelectItem value="price-asc">{t('sort.priceAsc')}</SelectItem>
        <SelectItem value="price-desc">{t('sort.priceDesc')}</SelectItem>
      </SelectContent>
    </Select>
  );
}
