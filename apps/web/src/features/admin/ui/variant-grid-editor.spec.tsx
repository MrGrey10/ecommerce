import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { VariantInput } from '@art-mento/shared-types';
import { describe, expect, it, vi } from 'vitest';
import { VariantGrid } from './variant-grid-editor';

const variant = (over: Partial<VariantInput> = {}): VariantInput =>
  ({
    sku: 'AM-RING-W-16',
    metalColor: 'white',
    size: '16',
    priceUah: 4599000,
    order: 0,
    ...over,
  }) as VariantInput;

function Harness({ initial }: { initial: VariantInput[] }) {
  const [variants, setVariants] = useState(initial);

  return <VariantGrid variants={variants} onChange={setVariants} />;
}

describe('VariantGrid', () => {
  it('asks for a metal colour when there is nothing to show', () => {
    render(<VariantGrid variants={[]} onChange={vi.fn()} />);

    expect(screen.getByText(/pick at least one metal colour/i)).toBeDefined();
  });

  it('renders one row per variant, labelled by article', () => {
    render(
      <VariantGrid
        variants={[variant(), variant({ sku: 'AM-RING-W-17', size: '17', order: 1 })]}
        onChange={vi.fn()}
      />,
    );

    expect(screen.getByLabelText('Price for AM-RING-W-16')).toBeDefined();
    expect(screen.getByLabelText('Price for AM-RING-W-17')).toBeDefined();
  });

  it('keeps an edited price as an integer number of kopiyky', async () => {
    render(<Harness initial={[variant()]} />);

    const price = screen.getByLabelText('Price for AM-RING-W-16');
    await userEvent.clear(price);
    await userEvent.type(price, '5100000');

    expect((price as HTMLInputElement).value).toBe('5100000');
  });

  it('upper-cases an article as it is typed, so skus stay uniform', async () => {
    render(<Harness initial={[variant({ sku: '' })]} />);

    await userEvent.type(screen.getByLabelText('Article for row 1'), 'am-1');

    expect(screen.getByLabelText('Article for row 1')).toHaveProperty('value', 'AM-1');
  });

  it('reports an emptied price as no value rather than as NaN', async () => {
    const onChange = vi.fn();
    render(<VariantGrid variants={[variant()]} onChange={onChange} errors={{}} />);
    const user = userEvent.setup();

    await user.clear(screen.getByLabelText('Price for AM-RING-W-16'));

    const variants = onChange.mock.calls.at(-1)?.[0] as VariantInput[];

    expect(variants[0].priceUah).toBeUndefined();
    expect(Number.isNaN(variants[0].priceUah)).toBe(false);
  });

  it('shows the error its parent passed for a variant field', () => {
    render(
      <VariantGrid
        variants={[variant()]}
        onChange={vi.fn()}
        errors={{ 'variants.0.priceUah': 'Too small: expected number to be >0' }}
      />,
    );

    expect(screen.getByRole('alert').textContent).toContain('Too small');
  });

  it('points an errored control at its error line', () => {
    render(
      <VariantGrid
        variants={[variant()]}
        onChange={vi.fn()}
        errors={{ 'variants.0.priceUah': 'Too small' }}
      />,
    );

    const input = screen.getByLabelText('Price for AM-RING-W-16');

    expect(input.getAttribute('aria-describedby')).toBe(screen.getByRole('alert').id);
  });
});
