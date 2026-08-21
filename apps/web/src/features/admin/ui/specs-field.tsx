'use client';

import { useState } from 'react';
import {
  coatingSchema,
  genderSchema,
  type ProductDraftInput,
} from '@art-mento/shared-types';

type Specs = Pick<
  ProductDraftInput,
  'coating' | 'dimensionsMm' | 'subtype' | 'gender'
>;

interface Props {
  specs: Specs;
  onChange: (changes: Partial<Specs>) => void;
}

const COATINGS = coatingSchema.options;
const GENDERS = genderSchema.options;

const field = 'mt-1 w-full rounded-sm border border-ink-300 px-3 py-2 text-sm';
const small = 'block type-micro text-ink-600';

const dimension = (raw: string): number | null => {
  if (raw.trim() === '') {
    return null;
  }

  const parsed = Number(raw);

  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
};

type Edge = 'length' | 'width' | 'height';

const edgesOf = (box: Specs['dimensionsMm']): Record<Edge, string> => ({
  length: box ? String(box.length) : '',
  width: box ? String(box.width) : '',
  height: box ? String(box.height) : '',
});

export function SpecsField({ specs, onChange }: Props) {
  const [edges, setEdges] = useState(() => edgesOf(specs.dimensionsMm));

  const writeDimension = (edge: Edge, raw: string) => {
    const next = { ...edges, [edge]: raw };
    setEdges(next);

    const length = dimension(next.length);
    const width = dimension(next.width);
    const height = dimension(next.height);

    onChange({
      dimensionsMm:
        length !== null && width !== null && height !== null
          ? { length, width, height }
          : undefined,
    });
  };

  return (
    <fieldset className="space-y-3">
      <legend className="type-micro text-ink-600">Specification</legend>

      <label className={small}>
        Subtype
        <input
          className={field}
          value={specs.subtype ?? ''}
          onChange={(event) =>
            onChange({ subtype: event.target.value || undefined })
          }
        />
      </label>

      <label className={small}>
        Coating
        <select
          className={field}
          value={specs.coating ?? ''}
          onChange={(event) =>
            onChange({
              coating: (event.target.value || undefined) as Specs['coating'],
            })
          }
        >
          <option value="">unset</option>
          {COATINGS.map((coating) => (
            <option key={coating} value={coating}>
              {coating}
            </option>
          ))}
        </select>
      </label>

      <label className={small}>
        Gender
        <select
          className={field}
          value={specs.gender ?? ''}
          onChange={(event) =>
            onChange({
              gender: (event.target.value || undefined) as Specs['gender'],
            })
          }
        >
          <option value="">unset</option>
          {GENDERS.map((gender) => (
            <option key={gender} value={gender}>
              {gender}
            </option>
          ))}
        </select>
      </label>

      <div className="grid grid-cols-3 gap-3">
        <label className={small}>
          Length, mm
          <input
            className={field}
            inputMode="decimal"
            value={edges.length}
            onChange={(event) => writeDimension('length', event.target.value)}
          />
        </label>
        <label className={small}>
          Width, mm
          <input
            className={field}
            inputMode="decimal"
            value={edges.width}
            onChange={(event) => writeDimension('width', event.target.value)}
          />
        </label>
        <label className={small}>
          Height, mm
          <input
            className={field}
            inputMode="decimal"
            value={edges.height}
            onChange={(event) => writeDimension('height', event.target.value)}
          />
        </label>
      </div>
    </fieldset>
  );
}
