'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, useTransition } from 'react';
import type { LexicalDoc, MetalColor, ProductDraftInput, VariantInput } from '@art-mento/shared-types';
import { fieldErrorsOf, productDraftInputSchema, ROOT_FIELD } from '@art-mento/shared-types';
import { publish, restoreRevision, saveProduct } from '@/features/admin/actions';
import { buildVariantGrid } from '@/features/admin/model/variant-grid';
import { Autosave, type AutosaveState } from '@/features/admin/model/autosave';
import type { AdminRevision } from '@/shared/admin/client';
import { numberFromInput } from '@/shared/lib/numeric';
import { FieldError, errorProps } from './field-error';
import { RichTextField } from './rich-text-field';
import { MediaPicker } from './media-picker';
import { VariantGrid } from './variant-grid-editor';
import { SpecsField } from './specs-field';
import { StonesField } from './stones-field';
import { EngravingField } from './engraving-field';
import { SeoField } from './seo-field';
import { RevisionList } from './revision-list';

const COLORS: MetalColor[] = ['white', 'yellow', 'red'];
const TYPES = ['ring', 'earrings', 'necklace', 'pendant', 'bracelet', 'chain', 'other'] as const;
const FINENESS = { gold: ['585', '750'], silver: ['925'] } as const;
const RING_SIZES = ['15', '15.5', '16', '16.5', '17', '17.5', '18', '18.5', '19', '19.5', '20'];

interface Props {
  productId: string | null;
  initial: ProductDraftInput;
  status: string;
  revisions: AdminRevision[];
  previewUrl?: string;
}

const field = 'mt-2 w-full rounded-sm border border-ink-300 px-3 py-2 text-sm focus:border-ink-900';
const label = 'block';
const legend = 'type-micro text-ink-600';
const AUTOSAVE_DELAY_MS = 1200;

const AUTOSAVE_LABEL: Record<AutosaveState, string> = {
  saving: 'Saving the draft…',
  saved: 'Draft saved',
  failed: 'The draft did not save',
};

export function ProductForm({ productId, initial, status, revisions, previewUrl }: Props) {
  const router = useRouter();
  const [draft, setDraft] = useState<ProductDraftInput>(initial);
  const [sizes, setSizes] = useState<string[]>(
    [...new Set(initial.variants.map((variant) => variant.size).filter((size): size is string => Boolean(size)))],
  );
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [autosaveState, setAutosaveState] = useState<AutosaveState | null>(null);

  const [autosave] = useState(
    () =>
      new Autosave<ProductDraftInput>({
        delayMs: AUTOSAVE_DELAY_MS,
        save: (payload) => saveProduct(productId, payload),
        onState: (state, failure) => {
          setAutosaveState(state);

          if (state === 'failed') {
            setError(failure ?? 'the autosave failed');
          }
        },
      }),
  );

  const patch = (changes: Partial<ProductDraftInput>) => setDraft((current) => ({ ...current, ...changes }));

  const errors = useMemo(() => {
    const parsed = productDraftInputSchema.safeParse(draft);

    return parsed.success ? {} : fieldErrorsOf(parsed.error);
  }, [draft]);

  const errorCount = Object.keys(errors).length;
  const [unrendered, setUnrendered] = useState<string[]>([]);

  useEffect(() => {
    const next = Object.keys(errors).filter(
      (path) => path !== ROOT_FIELD && !document.getElementById(`${path}-error`),
    );

    // eslint-disable-next-line react-hooks/set-state-in-effect
    setUnrendered((current) => (current.join() === next.join() ? current : next));
  }, [errors]);

  useEffect(() => {
    if (!productId || errorCount > 0) {
      return;
    }

    autosave.schedule({ status, payload: draft });
  }, [autosave, draft, errorCount, productId, status]);

  useEffect(() => () => autosave.cancel(), [autosave]);

  const regenerateVariants = (colors: MetalColor[], nextSizes: string[]) => {
    patch({
      metalColors: colors,
      variants: buildVariantGrid({
        skuPrefix: draft.slug || 'am',
        colors,
        sizes: nextSizes,
        existing: draft.variants,
        basePriceUah: draft.variants[0]?.priceUah ?? 100000,
      }),
    });
  };

  const save = () =>
    startTransition(async () => {
      setError(null);
      setMessage(null);
      const result = await saveProduct(productId, draft);

      if (!result.ok) {
        setError(result.message ?? 'the save failed');

        return;
      }

      setMessage('Draft saved');

      if (!productId && result.data) {
        router.replace(`/admin/products/${result.data.id}`);
      } else {
        router.refresh();
      }
    });

  const goLive = () =>
    startTransition(async () => {
      setError(null);
      setMessage(null);
      const saved = await saveProduct(productId, draft);

      if (!saved.ok || !saved.data) {
        setError(saved.message ?? 'the save failed');

        return;
      }

      const result = await publish(saved.data.id);

      if (!result.ok) {
        setError(result.message ?? 'the publish failed');

        return;
      }

      setMessage(`Published ${result.data?.skus.length ?? 0} variants`);
      router.refresh();
    });

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="space-y-10">
        <section className="space-y-4">
          <h2 className="font-display text-2xl">Content</h2>
          <div>
            <label className={label}>
              <span className={legend}>Slug</span>
              <input
                value={draft.slug}
                onChange={(event) => patch({ slug: event.target.value })}
                className={field}
                {...errorProps(errors, 'slug')}
              />
            </label>
            <FieldError errors={errors} path='slug' />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={label}>
                <span className={legend}>Name uk</span>
                <input
                  value={draft.name.uk}
                  onChange={(event) => patch({ name: { ...draft.name, uk: event.target.value } })}
                  className={field}
                  {...errorProps(errors, 'name.uk')}
                />
              </label>
              <FieldError errors={errors} path='name.uk' />
            </div>
            <div>
              <label className={label}>
                <span className={legend}>Name en</span>
                <input
                  value={draft.name.en}
                  onChange={(event) => patch({ name: { ...draft.name, en: event.target.value } })}
                  className={field}
                  {...errorProps(errors, 'name.en')}
                />
              </label>
              <FieldError errors={errors} path='name.en' />
            </div>
          </div>
          <RichTextField
            label="Description uk"
            value={draft.description?.uk}
            onChange={(doc) => patch({ description: mergeDoc(draft.description, 'uk', doc) })}
            errors={errors}
            path="description.uk"
          />
          <RichTextField
            label="Description en"
            value={draft.description?.en}
            onChange={(doc) => patch({ description: mergeDoc(draft.description, 'en', doc) })}
            errors={errors}
            path="description.en"
          />
        </section>

        <section className="space-y-4">
          <h2 className="font-display text-2xl">Specification</h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className={label}>
                <span className={legend}>Type</span>
                <select
                  value={draft.type}
                  onChange={(event) => patch({ type: event.target.value as ProductDraftInput['type'] })}
                  className={field}
                  {...errorProps(errors, 'type')}
                >
                  {TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </label>
              <FieldError errors={errors} path='type' />
            </div>
            <div>
              <label className={label}>
                <span className={legend}>Metal</span>
                <select
                  value={draft.metal}
                  onChange={(event) => {
                    const metal = event.target.value as 'gold' | 'silver';

                    patch({ metal, fineness: FINENESS[metal][0] });
                  }}
                  className={field}
                  {...errorProps(errors, 'metal')}
                >
                  <option value="gold">gold</option>
                  <option value="silver">silver</option>
                </select>
              </label>
              <FieldError errors={errors} path='metal' />
            </div>
            <div>
              <label className={label}>
                <span className={legend}>Fineness</span>
                <select
                  value={draft.fineness}
                  onChange={(event) => patch({ fineness: event.target.value as ProductDraftInput['fineness'] })}
                  className={field}
                  {...errorProps(errors, 'fineness')}
                >
                  {FINENESS[draft.metal].map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </label>
              <FieldError errors={errors} path='fineness' />
            </div>
            <div>
              <label className={label}>
                <span className={legend}>Average weight, g</span>
                <input
                  type="number"
                  step="0.01"
                  value={draft.averageWeightGrams ?? ''}
                  onChange={(event) => patch({ averageWeightGrams: numberFromInput(event.target.value) })}
                  className={field}
                  {...errorProps(errors, 'averageWeightGrams')}
                />
              </label>
              <FieldError errors={errors} path='averageWeightGrams' />
            </div>
            <div>
              <label className={label}>
                <span className={legend}>Shipping weight, g</span>
                <input
                  type="number"
                  step="0.01"
                  value={draft.shippingWeightGrams ?? ''}
                  onChange={(event) => patch({ shippingWeightGrams: numberFromInput(event.target.value) })}
                  className={field}
                  {...errorProps(errors, 'shippingWeightGrams')}
                />
              </label>
              <FieldError errors={errors} path='shippingWeightGrams' />
            </div>
            <div>
              <label className={label}>
                <span className={legend}>Made to order, days</span>
                <input
                  type="number"
                  value={draft.madeToOrderDays ?? ''}
                  onChange={(event) =>
                    patch({ madeToOrderDays: numberFromInput(event.target.value) })
                  }
                  className={field}
                  {...errorProps(errors, 'madeToOrderDays')}
                />
              </label>
              <FieldError errors={errors} path='madeToOrderDays' />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={draft.hasAssayMark}
              onChange={(event) => patch({ hasAssayMark: event.target.checked })}
            />
            State assay mark
          </label>
        </section>

        <section className="space-y-4">
          <h2 className="font-display text-2xl">Variants</h2>
          <fieldset>
            <legend className={legend}>Metal colours</legend>
            <div className="mt-2 flex gap-2">
              {COLORS.map((color) => {
                const active = draft.metalColors.includes(color);

                return (
                  <button
                    key={color}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      regenerateVariants(
                        active
                          ? draft.metalColors.filter((candidate) => candidate !== color)
                          : [...draft.metalColors, color],
                        sizes,
                      )
                    }
                    className={`rounded-sm border px-3 py-2 type-micro ${
                      active ? 'border-ink-900 bg-ink-900 text-paper' : 'border-ink-300'
                    }`}
                  >
                    {color}
                  </button>
                );
              })}
            </div>
          </fieldset>
          <fieldset>
            <legend className={legend}>Sizes</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {RING_SIZES.map((size) => {
                const active = sizes.includes(size);

                return (
                  <button
                    key={size}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      const next = active ? sizes.filter((candidate) => candidate !== size) : [...sizes, size].sort();

                      setSizes(next);
                      regenerateVariants(draft.metalColors, next);
                    }}
                    className={`rounded-sm border px-3 py-2 type-price text-sm ${
                      active ? 'border-ink-900 bg-ink-900 text-paper' : 'border-ink-300'
                    }`}
                  >
                    {size}
                  </button>
                );
              })}
            </div>
          </fieldset>
          <FieldError errors={errors} path='metalColors' />
          <VariantGrid
            variants={draft.variants}
            onChange={(variants: VariantInput[]) => patch({ variants })}
            errors={errors}
          />
        </section>

        <section className="space-y-4">
          <h2 className="font-display text-2xl">Media</h2>
          <MediaPicker images={draft.images} onChange={(images) => patch({ images })} errors={errors} />
        </section>

        <section className="space-y-4">
          <h2 className="font-display text-2xl">Details</h2>
          <SpecsField
            specs={{
              coating: draft.coating,
              dimensionsMm: draft.dimensionsMm,
              subtype: draft.subtype,
              gender: draft.gender,
            }}
            onChange={(changes) => patch(changes)}
            errors={errors}
          />
          <StonesField stones={draft.stones} onChange={(stones) => patch({ stones })} errors={errors} />
          <EngravingField
            engraving={draft.engraving}
            onChange={(engraving) => patch({ engraving })}
            errors={errors}
          />
        </section>

        <section className="space-y-4">
          <h2 className="font-display text-2xl">Search</h2>
          <SeoField seo={draft.seo} onChange={(seo) => patch({ seo })} errors={errors} />
        </section>
      </div>

      <aside className="space-y-6 lg:sticky lg:top-6 lg:self-start">
        <div className="rounded-sm border border-ink-300/60 p-4">
          <p className="type-micro text-ink-600">Status</p>
          <p className="mt-1 font-display text-xl">{status}</p>
          {status === 'draft' && autosaveState ? (
            <p className="mt-1 type-micro text-ink-600">{AUTOSAVE_LABEL[autosaveState]}</p>
          ) : null}

          <div className="mt-4 space-y-2">
            <button
              type="button"
              onClick={save}
              disabled={pending}
              className="w-full rounded-sm border border-ink-900 px-4 py-2 text-sm disabled:opacity-40"
            >
              Save draft
            </button>
            <button
              type="button"
              onClick={goLive}
              disabled={pending || errorCount > 0}
              className="w-full rounded-sm bg-ink-900 px-4 py-2 text-sm text-paper disabled:opacity-40"
            >
              Publish
            </button>
            {previewUrl ? (
              <a
                href={previewUrl}
                className="block w-full rounded-sm border border-ink-300 px-4 py-2 text-center text-sm hover:border-ink-900"
              >
                Preview
              </a>
            ) : null}
          </div>

          {message ? <p className="mt-3 text-sm text-success">{message}</p> : null}
          {error ? <p className="mt-3 text-sm text-sale">{error}</p> : null}
        </div>

        {errorCount > 0 ? (
          <div className="rounded-sm border border-sale/40 p-4">
            <p className="type-micro text-sale">Not ready to publish</p>
            <p data-testid="product-root-error" className="mt-2 text-sm text-ink-600">
              {errors[ROOT_FIELD] ?? `${errorCount} field${errorCount === 1 ? '' : 's'} need fixing`}
            </p>
            {unrendered.length > 0 ? (
              <ul data-testid="product-unrendered-errors" className="mt-2 space-y-1 text-sm text-ink-600">
                {unrendered.map((path) => (
                  <li key={path}>
                    {path}: {errors[path]}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}

        <RevisionList
          revisions={revisions}
          onRestore={async (revisionId) => {
            const result = await restoreRevision(productId ?? '', revisionId);

            if (result.ok) {
              router.refresh();
            }

            return result;
          }}
        />
      </aside>
    </div>
  );
}

const mergeDoc = (
  current: { uk: LexicalDoc; en: LexicalDoc } | undefined,
  locale: 'uk' | 'en',
  doc: LexicalDoc | null,
): { uk: LexicalDoc; en: LexicalDoc } | undefined => {
  const empty: LexicalDoc = { root: { type: 'root', version: 1, children: [] } };
  const next = { uk: current?.uk ?? empty, en: current?.en ?? empty, [locale]: doc ?? empty } as {
    uk: LexicalDoc;
    en: LexicalDoc;
  };

  const hasContent = next.uk.root.children.length > 0 || next.en.root.children.length > 0;

  return hasContent ? next : undefined;
};
