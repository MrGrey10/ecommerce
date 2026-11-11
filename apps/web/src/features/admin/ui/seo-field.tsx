'use client';

import type { FieldErrors, ProductDraftInput } from '@art-mento/shared-types';
import { FieldError, errorProps } from './field-error';

type Seo = ProductDraftInput['seo'];

interface Props {
  seo: Seo;
  onChange: (seo: Seo) => void;
  errors?: FieldErrors;
}

const DESCRIPTION_BUDGET = 160;

const field = 'mt-1 w-full rounded-sm border border-ink-300 px-3 py-2 text-sm';
const small = 'block type-micro text-ink-600';

const emptyish = (seo: NonNullable<Seo>): boolean =>
  !seo.title?.uk &&
  !seo.title?.en &&
  !seo.description?.uk &&
  !seo.description?.en &&
  !seo.ogAssetId;

export function SeoField({ seo, onChange, errors = {} }: Props) {
  const write = (changes: Partial<NonNullable<Seo>>) => {
    const next = { ...(seo ?? {}), ...changes } as NonNullable<Seo>;

    onChange(emptyish(next) ? undefined : next);
  };

  const title = seo?.title ?? { uk: '', en: '' };
  const description = seo?.description ?? { uk: '', en: '' };

  return (
    <fieldset className="space-y-3">
      <legend className="type-micro text-ink-600">Search and sharing</legend>

      <label className={small}>
        SEO title, uk
        <input
          className={field}
          {...errorProps(errors, 'seo.title.uk')}
          value={title.uk}
          onChange={(event) => write({ title: { ...title, uk: event.target.value } })}
        />
      </label>
      <FieldError errors={errors} path="seo.title.uk" />

      <label className={small}>
        SEO title, en
        <input
          className={field}
          {...errorProps(errors, 'seo.title.en')}
          value={title.en}
          onChange={(event) => write({ title: { ...title, en: event.target.value } })}
        />
      </label>
      <FieldError errors={errors} path="seo.title.en" />

      <label className={small}>
        SEO description, uk
        <textarea
          className={field}
          {...errorProps(errors, 'seo.description.uk')}
          rows={2}
          value={description.uk}
          onChange={(event) =>
            write({ description: { ...description, uk: event.target.value } })
          }
        />
        <span className="type-micro text-ink-300">
          {description.uk.length} / {DESCRIPTION_BUDGET}
        </span>
      </label>
      <FieldError errors={errors} path="seo.description.uk" />

      <label className={small}>
        SEO description, en
        <textarea
          className={field}
          {...errorProps(errors, 'seo.description.en')}
          rows={2}
          value={description.en}
          onChange={(event) =>
            write({ description: { ...description, en: event.target.value } })
          }
        />
        <span className="type-micro text-ink-300">
          {description.en.length} / {DESCRIPTION_BUDGET}
        </span>
      </label>
      <FieldError errors={errors} path="seo.description.en" />
    </fieldset>
  );
}
