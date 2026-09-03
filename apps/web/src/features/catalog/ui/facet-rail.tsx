'use client';

import { useTranslations } from 'next-intl';
import { Check } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/shared/ui/accordion';
import { facetGroupLabel, facetValueLabel } from '../model/facet-labels';
import type { FacetGroup, FacetKey, Filters } from '../model/facets';

export function FacetRail({
  groups,
  filters,
  collectionNames,
  onToggle,
}: {
  groups: FacetGroup[];
  filters: Filters;
  collectionNames: Record<string, string>;
  onToggle: (key: FacetKey, value: string) => void;
}) {
  const t = useTranslations();
  const shown = groups.filter((group) => group.values.length > 0);

  return (
    <aside aria-label={t('facet.title')}>
      <Accordion
        type="multiple"
        defaultValue={shown.slice(0, 4).map((group) => group.key)}
        className="border-t border-ink-300/40"
      >
        {shown.map((group) => (
          <AccordionItem key={group.key} value={group.key}>
            <AccordionTrigger className="type-micro">
              {facetGroupLabel(group.key, t)}
            </AccordionTrigger>

            <AccordionContent>
              <ul className="space-y-1">
                {group.values.map((value) => {
                  const checked = filters[group.key]?.includes(value.value) ?? false;
                  const label = facetValueLabel(group.key, value.value, t, collectionNames);

                  return (
                    <li key={value.value}>
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={checked}
                        onClick={() => onToggle(group.key, value.value)}
                        className="flex w-full items-center gap-3 py-1.5 text-left text-sm transition-colors hover:text-gold-500"
                      >
                        <span
                          aria-hidden
                          className={cn(
                            'flex size-4 shrink-0 items-center justify-center rounded-sm border',
                            checked ? 'border-ink-900 bg-ink-900' : 'border-ink-300',
                          )}
                        >
                          {checked ? <Check className="size-3 text-paper" /> : null}
                        </span>
                        <span className="flex-1">{label}</span>
                        <span className="type-price text-xs text-ink-600">{value.count}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </aside>
  );
}
