'use client';

import {
  stoneKindSchema,
  stoneOriginSchema,
  type FieldErrors,
  type ProductDraftInput,
} from '@art-mento/shared-types';
import { numberFromInput } from '@/shared/lib/numeric';
import { FieldError, errorProps } from './field-error';

type Stones = ProductDraftInput['stones'];
type Stone = Stones[number];

interface Props {
  stones: Stones;
  onChange: (stones: Stones) => void;
  errors?: FieldErrors;
}

const KINDS = stoneKindSchema.options;
const ORIGINS = stoneOriginSchema.options;
const LABS = ['GIA', 'IGI', 'other'] as const;

const cell = 'mt-1 w-full rounded-sm border border-ink-300 px-2 py-1 text-sm';
const small = 'type-micro text-ink-600';
const action =
  'type-micro rounded-sm border border-ink-300 px-2 py-1 hover:border-ink-900';

export function StonesField({ stones, onChange, errors = {} }: Props) {
  const update = (index: number, changes: Partial<Stone>) =>
    onChange(
      stones.map((stone, position) =>
        position === index ? { ...stone, ...changes } : stone,
      ),
    );

  const remove = (index: number) =>
    onChange(stones.filter((_, position) => position !== index));

  const add = () => onChange([...stones, { kind: 'diamond' }]);

  return (
    <fieldset className="space-y-4">
      <legend className={small}>Stones</legend>

      {stones.length === 0 ? (
        <p className="text-sm text-ink-600">No stones on this product.</p>
      ) : (
        <ul className="space-y-4">
          {stones.map((stone, index) => {
            const position = index + 1;

            return (
              <li
                key={`stone-${index}`}
                className="grid grid-cols-2 gap-3 rounded-sm border border-ink-300/60 p-3 sm:grid-cols-3"
              >
                <div>
                  <label className={small}>
                    Kind for stone {position}
                    <select
                      className={cell}
                      {...errorProps(errors, `stones.${index}.kind`)}
                      value={stone.kind}
                      onChange={(event) =>
                        update(index, { kind: event.target.value as Stone['kind'] })
                      }
                    >
                      {KINDS.map((kind) => (
                        <option key={kind} value={kind}>
                          {kind}
                        </option>
                      ))}
                    </select>
                  </label>
                  <FieldError errors={errors} path={`stones.${index}.kind`} />
                </div>

                <div>
                  <label className={small}>
                    Colour for stone {position}
                    <input
                      className={cell}
                      {...errorProps(errors, `stones.${index}.color`)}
                      value={stone.color ?? ''}
                      onChange={(event) =>
                        update(index, { color: event.target.value || undefined })
                      }
                    />
                  </label>
                  <FieldError errors={errors} path={`stones.${index}.color`} />
                </div>

                <div>
                  <label className={small}>
                    Carat total for stone {position}
                    <input
                      className={cell}
                      {...errorProps(errors, `stones.${index}.caratTotal`)}
                      inputMode="decimal"
                      value={stone.caratTotal ?? ''}
                      onChange={(event) =>
                        update(index, { caratTotal: numberFromInput(event.target.value) })
                      }
                    />
                  </label>
                  <FieldError errors={errors} path={`stones.${index}.caratTotal`} />
                </div>

                <div>
                  <label className={small}>
                    Count for stone {position}
                    <input
                      className={cell}
                      {...errorProps(errors, `stones.${index}.count`)}
                      inputMode="numeric"
                      value={stone.count ?? ''}
                      onChange={(event) =>
                        update(index, { count: numberFromInput(event.target.value) })
                      }
                    />
                  </label>
                  <FieldError errors={errors} path={`stones.${index}.count`} />
                </div>

                <div>
                  <label className={small}>
                    Cut for stone {position}
                    <input
                      className={cell}
                      {...errorProps(errors, `stones.${index}.cut`)}
                      value={stone.cut ?? ''}
                      onChange={(event) =>
                        update(index, { cut: event.target.value || undefined })
                      }
                    />
                  </label>
                  <FieldError errors={errors} path={`stones.${index}.cut`} />
                </div>

                <div>
                  <label className={small}>
                    Origin for stone {position}
                    <select
                      className={cell}
                      {...errorProps(errors, `stones.${index}.origin`)}
                      value={stone.origin ?? ''}
                      onChange={(event) =>
                        update(index, {
                          origin: (event.target.value || undefined) as Stone['origin'],
                        })
                      }
                    >
                      <option value="">unspecified</option>
                      {ORIGINS.map((origin) => (
                        <option key={origin} value={origin}>
                          {origin}
                        </option>
                      ))}
                    </select>
                  </label>
                  <FieldError errors={errors} path={`stones.${index}.origin`} />

                  <label className={small}>
                    Certificate lab for stone {position}
                    <select
                      className={cell}
                      {...errorProps(errors, `stones.${index}.certificate.lab`)}
                      value={stone.certificate?.lab ?? ''}
                      onChange={(event) =>
                        update(index, {
                          certificate: event.target.value
                            ? {
                                lab: event.target.value as 'GIA' | 'IGI' | 'other',
                                number: stone.certificate?.number ?? '',
                                assetId: stone.certificate?.assetId,
                              }
                            : undefined,
                        })
                      }
                    >
                      <option value="">none</option>
                      {LABS.map((lab) => (
                        <option key={lab} value={lab}>
                          {lab}
                        </option>
                      ))}
                    </select>
                  </label>
                  <FieldError errors={errors} path={`stones.${index}.certificate.lab`} />
                  <FieldError errors={errors} path={`stones.${index}.certificate`} />
                </div>

                {stone.certificate ? (
                  <div>
                    <label className={small}>
                      Certificate number for stone {position}
                      <input
                        className={cell}
                        {...errorProps(errors, `stones.${index}.certificate.number`)}
                        value={stone.certificate.number}
                        onChange={(event) =>
                          update(index, {
                            certificate: {
                              ...stone.certificate!,
                              number: event.target.value,
                            },
                          })
                        }
                      />
                    </label>
                    <FieldError errors={errors} path={`stones.${index}.certificate.number`} />
                  </div>
                ) : null}

                <div className="flex items-end">
                  <button type="button" className={action} onClick={() => remove(index)}>
                    Remove stone {position}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <button type="button" className={action} onClick={add}>
        Add stone
      </button>
    </fieldset>
  );
}
