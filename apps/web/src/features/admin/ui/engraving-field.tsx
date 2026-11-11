'use client';

import { useState } from 'react';
import type { FieldErrors, ProductDraftInput } from '@art-mento/shared-types';

type Engraving = ProductDraftInput['engraving'];

interface Props {
  engraving: Engraving;
  onChange: (engraving: Engraving) => void;
  errors?: FieldErrors;
}

const MAX_CHARS_CEILING = 60;

const DEFAULTS: NonNullable<Engraving> = {
  enabled: true,
  maxChars: 20,
  fonts: ['Cormorant'],
  priceUah: 0,
};

const field = 'mt-1 w-full rounded-sm border border-ink-300 px-3 py-2 text-sm';
const small = 'block type-micro text-ink-600';

const whole = (raw: string): number => {
  const parsed = Number.parseInt(raw, 10);

  return Number.isFinite(parsed) ? parsed : 0;
};

export function EngravingField({ engraving, onChange, errors = {} }: Props) {
  const invalid = (path: string) => (errors[path] ? ('true' as const) : undefined);

  const errorFor = (path: string) =>
    errors[path] ? (
      <span role="alert" className="block text-sm text-sale">
        {errors[path]}
      </span>
    ) : null;

  const [fontsText, setFontsText] = useState(() =>
    (engraving?.fonts ?? DEFAULTS.fonts).join(', '),
  );

  const write = (changes: Partial<NonNullable<Engraving>>) =>
    onChange({ ...(engraving ?? DEFAULTS), ...changes });

  const overCeiling = (engraving?.maxChars ?? 0) > MAX_CHARS_CEILING;

  return (
    <fieldset className="space-y-3">
      <legend className="type-micro text-ink-600">Engraving</legend>

      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={Boolean(engraving)}
          onChange={(event) => onChange(event.target.checked ? { ...DEFAULTS, fonts: [...DEFAULTS.fonts] } : undefined)}
        />
        Allow engraving
      </label>

      {engraving ? (
        <>
          <label className={small}>
            Maximum characters
            <input
              className={field}
              aria-invalid={invalid('engraving.maxChars')}
              inputMode="numeric"
              value={engraving.maxChars}
              onChange={(event) => write({ maxChars: whole(event.target.value) })}
            />
            {errorFor('engraving.maxChars')}
            {overCeiling ? (
              <span className="type-micro text-sale">
                Engraving fits at most {MAX_CHARS_CEILING} characters.
              </span>
            ) : null}
          </label>

          <label className={small}>
            Fonts, comma separated
            <input
              className={field}
              aria-invalid={invalid('engraving.fonts')}
              value={fontsText}
              onChange={(event) => {
                setFontsText(event.target.value);
                write({
                  fonts: event.target.value
                    .split(',')
                    .map((font) => font.trim())
                    .filter((font) => font.length > 0),
                });
              }}
            />
            {errorFor('engraving.fonts')}
          </label>

          <label className={small}>
            Engraving price, kopiyky
            <input
              className={field}
              aria-invalid={invalid('engraving.priceUah')}
              inputMode="numeric"
              value={engraving.priceUah}
              onChange={(event) => write({ priceUah: whole(event.target.value) })}
            />
            {errorFor('engraving.priceUah')}
          </label>
        </>
      ) : null}
    </fieldset>
  );
}
