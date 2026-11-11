'use client';

import { useState } from 'react';
import {
  coatingSchema,
  genderSchema,
  type FieldErrors,
  type ProductDraftInput,
} from '@art-mento/shared-types';
import { numberFromInput } from '@/shared/lib/numeric';
import { FieldError, errorProps } from './field-error';

type Specs = Pick<
  ProductDraftInput,
  'coating' | 'dimensionsMm' | 'subtype' | 'gender'
>;

interface Props {
  specs: Specs;
  onChange: (changes: Partial<Specs>) => void;
  errors?: FieldErrors;
}

const COATINGS = coatingSchema.options;
const GENDERS = genderSchema.options;

const field = 'mt-1 w-full rounded-sm border border-ink-300 px-3 py-2 text-sm';
const small = 'block type-micro text-ink-600';

type Edge = 'length' | 'width' | 'height';

const edgesOf = (box: Specs['dimensionsMm']): Record<Edge, string> => ({
  length: box ? String(box.length) : '',
  width: box ? String(box.width) : '',
  height: box ? String(box.height) : '',
});

export function SpecsField({ specs, onChange, errors = {} }: Props) {
  const [edges, setEdges] = useState(() => edgesOf(specs.dimensionsMm));

  const writeDimension = (edge: Edge, raw: string) => {
    const next = { ...edges, [edge]: raw };
    setEdges(next);

    const length = numberFromInput(next.length);
    const width = numberFromInput(next.width);
    const height = numberFromInput(next.height);

    onChange({
      dimensionsMm:
        length !== undefined && width !== undefined && height !== undefined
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
          {...errorProps(errors, 'subtype')}
          value={specs.subtype ?? ''}
          onChange={(event) =>
            onChange({ subtype: event.target.value || undefined })
          }
        />
      </label>
      <FieldError errors={errors} path="subtype" />

      <label className={small}>
        Coating
        <select
          className={field}
          {...errorProps(errors, 'coating')}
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
      <FieldError errors={errors} path="coating" />

      <label className={small}>
        Gender
        <select
          className={field}
          {...errorProps(errors, 'gender')}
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
      <FieldError errors={errors} path="gender" />

      <div className="grid grid-cols-3 gap-3">
        <div>
          <label className={small}>
            Length, mm
            <input
              className={field}
              inputMode="decimal"
              {...errorProps(errors, 'dimensionsMm.length')}
              value={edges.length}
              onChange={(event) => writeDimension('length', event.target.value)}
            />
          </label>
          <FieldError errors={errors} path="dimensionsMm.length" />
        </div>
        <div>
          <label className={small}>
            Width, mm
            <input
              className={field}
              inputMode="decimal"
              {...errorProps(errors, 'dimensionsMm.width')}
              value={edges.width}
              onChange={(event) => writeDimension('width', event.target.value)}
            />
          </label>
          <FieldError errors={errors} path="dimensionsMm.width" />
        </div>
        <div>
          <label className={small}>
            Height, mm
            <input
              className={field}
              inputMode="decimal"
              {...errorProps(errors, 'dimensionsMm.height')}
              value={edges.height}
              onChange={(event) => writeDimension('height', event.target.value)}
            />
          </label>
          <FieldError errors={errors} path="dimensionsMm.height" />
        </div>
      </div>
    </fieldset>
  );
}
