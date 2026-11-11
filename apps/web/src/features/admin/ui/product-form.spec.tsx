import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ProductDraftInput } from '@art-mento/shared-types';
import { describe, expect, it, vi } from 'vitest';
import { ProductForm } from './product-form';

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }) }));
vi.mock('@/features/admin/actions', () => ({
  saveProduct: vi.fn(() => Promise.resolve({ ok: true, data: { id: 'p1' } })),
  publish: vi.fn(() => Promise.resolve({ ok: true, data: { skus: [] } })),
  restoreRevision: vi.fn(() => Promise.resolve({ ok: true })),
}));

const draft = (over: Partial<ProductDraftInput> = {}): ProductDraftInput =>
  ({
    slug: 'diamond-times-ring',
    name: { uk: 'Каблучка', en: 'Ring' },
    type: 'ring',
    metal: 'gold',
    metalColors: ['white'],
    fineness: '585',
    hasAssayMark: true,
    stones: [],
    averageWeightGrams: 3.2,
    shippingWeightGrams: 40,
    images: [],
    variants: [
      { sku: 'AM-DTR-585-W15', metalColor: 'white', size: '15', priceUah: 5299000, order: 0 },
    ],
    tags: [],
    relatedProductIds: [],
    ...over,
  }) as ProductDraftInput;

const renderForm = (initial: ProductDraftInput = draft()) =>
  render(
    <ProductForm productId="p1" initial={initial} status="draft" revisions={[]} />,
  );

const slugField = () => screen.getByLabelText('Slug') as HTMLInputElement;

describe('ProductForm', () => {
  it('marks a malformed slug on the field itself', async () => {
    renderForm();
    const user = userEvent.setup();

    await user.clear(slugField());
    await user.type(slugField(), 'Not A Slug');

    expect(slugField().getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByRole('alert').textContent).toContain('slug must be lowercase');
  });

  it('says nothing about a field that is good', () => {
    renderForm();

    expect(slugField().getAttribute('aria-invalid')).toBeNull();
  });

  it('reports a duplicate sku as a whole-product problem, not a field one', () => {
    renderForm(
      draft({
        variants: [
          { sku: 'AM-DTR-585-W15', metalColor: 'white', size: '15', priceUah: 5299000, order: 0 },
          { sku: 'AM-DTR-585-W15', metalColor: 'white', size: '16', priceUah: 5299000, order: 1 },
        ],
      }) as ProductDraftInput,
    );

    expect(screen.getByTestId('product-root-error').textContent).not.toBe('');
  });

  it('refuses to publish while any field is bad', async () => {
    renderForm();
    const user = userEvent.setup();

    await user.clear(slugField());
    await user.type(slugField(), 'Not A Slug');

    expect(screen.getByRole('button', { name: 'Publish' }).hasAttribute('disabled')).toBe(true);
  });

  it('shows no raw path prefixes any more', async () => {
    renderForm();
    const user = userEvent.setup();

    await user.clear(slugField());

    expect(screen.queryByText(/^slug: /)).toBeNull();
  });

  it('names an error on a path no control renders in the sidebar', () => {
    renderForm(draft({ aboutCollection: { uk: 'not a doc', en: 'not a doc' } } as unknown as Partial<ProductDraftInput>));

    expect(screen.getByTestId('product-unrendered-errors').textContent).toContain('aboutCollection.uk');
  });

  it('does not repeat in the sidebar an error already shown at its field', async () => {
    renderForm();
    const user = userEvent.setup();

    await user.clear(slugField());
    await user.type(slugField(), 'Not A Slug');

    expect(screen.queryByTestId('product-unrendered-errors')).toBeNull();
  });

  it('keeps the weight inputs controlled when emptied', async () => {
    const warn = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    renderForm();
    const user = userEvent.setup();
    const weight = screen.getByLabelText(/average weight/i) as HTMLInputElement;

    await user.clear(weight);
    await user.type(weight, '4');

    expect(warn.mock.calls.flat().join(' ')).not.toMatch(/uncontrolled|controlled/);
    warn.mockRestore();
  });

  it('flags an emptied engraving price on its own field', async () => {
    renderForm();
    const user = userEvent.setup();

    await user.click(screen.getByLabelText(/allow engraving/i));
    await user.clear(screen.getByLabelText(/engraving price/i));

    expect(screen.getByLabelText(/engraving price/i).getAttribute('aria-invalid')).toBe('true');
  });
});
