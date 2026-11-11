'use client';

import type { FieldErrors, VariantInput } from '@art-mento/shared-types';
import { numberFromInput } from '@/shared/lib/numeric';

interface Props {
  variants: VariantInput[];
  onChange: (variants: VariantInput[]) => void;
  errors?: FieldErrors;
}

const cell = 'w-full rounded-sm border border-ink-300 px-2 py-1 text-sm focus:border-ink-900';

export function VariantGrid({ variants, onChange, errors = {} }: Props) {
  if (variants.length === 0) {
    return (
      <p className="text-sm text-ink-600">
        Pick at least one metal colour to build the variant grid.
      </p>
    );
  }

  const invalid = (index: number, key: keyof VariantInput) =>
    errors[`variants.${index}.${key}`] ? ('true' as const) : undefined;

  const errorFor = (index: number, key: keyof VariantInput) =>
    errors[`variants.${index}.${key}`] ? (
      <span role="alert" className="block text-sm text-sale">
        {errors[`variants.${index}.${key}`]}
      </span>
    ) : null;

  const update = (index: number, changes: Partial<VariantInput>) =>
    onChange(variants.map((variant, position) => (position === index ? { ...variant, ...changes } : variant)));

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-ink-300/60 text-left type-micro text-ink-600">
            <th className="py-2 pr-3 font-medium">Article</th>
            <th className="py-2 pr-3 font-medium">Colour</th>
            <th className="py-2 pr-3 font-medium">Size</th>
            <th className="py-2 pr-3 font-medium">Price, kopiyky</th>
            <th className="py-2 pr-3 font-medium">Old price</th>
            <th className="py-2 font-medium">Weight, g</th>
          </tr>
        </thead>
        <tbody>
          {variants.map((variant, index) => (
            <tr key={`${variant.metalColor}-${variant.size ?? 'one'}-${index}`} className="border-b border-ink-300/30">
              <td className="py-2 pr-3">
                <input
                  value={variant.sku}
                  onChange={(event) => update(index, { sku: event.target.value.toUpperCase() })}
                  className={`${cell} type-price`}
                  aria-label={`Article for row ${index + 1}`}
                  aria-invalid={invalid(index, 'sku')}
                />
                {errorFor(index, 'sku')}
              </td>
              <td className="py-2 pr-3 type-micro">{variant.metalColor}</td>
              <td className="py-2 pr-3 type-price">
                {variant.size ?? '—'}
                {errorFor(index, 'size')}
              </td>
              <td className="py-2 pr-3">
                <input
                  type="number"
                  value={variant.priceUah}
                  onChange={(event) => update(index, { priceUah: numberFromInput(event.target.value) })}
                  className={`${cell} type-price`}
                  aria-label={`Price for ${variant.sku}`}
                  aria-invalid={invalid(index, 'priceUah')}
                />
                {errorFor(index, 'priceUah')}
              </td>
              <td className="py-2 pr-3">
                <input
                  type="number"
                  value={variant.compareAtPriceUah ?? ''}
                  onChange={(event) =>
                    update(index, {
                      compareAtPriceUah: numberFromInput(event.target.value),
                    })
                  }
                  className={`${cell} type-price`}
                  aria-label={`Old price for ${variant.sku}`}
                  aria-invalid={invalid(index, 'compareAtPriceUah')}
                />
                {errorFor(index, 'compareAtPriceUah')}
              </td>
              <td className="py-2">
                <input
                  type="number"
                  step="0.01"
                  value={variant.weightGrams ?? ''}
                  onChange={(event) =>
                    update(index, { weightGrams: numberFromInput(event.target.value) })
                  }
                  className={`${cell} type-price`}
                  aria-label={`Weight for ${variant.sku}`}
                  aria-invalid={invalid(index, 'weightGrams')}
                />
                {errorFor(index, 'weightGrams')}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
