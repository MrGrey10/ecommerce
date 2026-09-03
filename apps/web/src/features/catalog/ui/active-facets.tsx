'use client';

import { useTranslations } from 'next-intl';
import { X } from 'lucide-react';
import { facetValueLabel } from '../model/facet-labels';
import { FACET_KEYS, type FacetKey, type Filters } from '../model/facets';

export function ActiveFacets({
  filters,
  collectionNames,
  onToggle,
  onClear,
}: {
  filters: Filters;
  collectionNames: Record<string, string>;
  onToggle: (key: FacetKey, value: string) => void;
  onClear: () => void;
}) {
  const t = useTranslations();

  const chips = FACET_KEYS.flatMap((key) =>
    (filters[key] ?? []).map((value) => ({
      key,
      value,
      label: facetValueLabel(key, value, t, collectionNames),
    })),
  );

  if (chips.length === 0) {
    return null;
  }

  return (
    <ul className="flex flex-wrap items-center gap-2">
      {chips.map((chip) => (
        <li key={`${chip.key}-${chip.value}`}>
          <button
            type="button"
            aria-label={t('facet.remove', { label: chip.label })}
            onClick={() => onToggle(chip.key, chip.value)}
            className="type-micro flex items-center gap-2 rounded-sm border border-ink-300 px-3 py-1.5 transition-colors hover:border-ink-900"
          >
            {chip.label}
            <X aria-hidden className="size-3" />
          </button>
        </li>
      ))}

      <li>
        <button
          type="button"
          onClick={onClear}
          className="type-micro px-2 py-1.5 text-ink-600 underline transition-colors hover:text-gold-500"
        >
          {t('facet.clearAll')}
        </button>
      </li>
    </ul>
  );
}
