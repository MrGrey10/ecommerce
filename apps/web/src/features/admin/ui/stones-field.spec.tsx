import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ProductDraftInput } from '@art-mento/shared-types';
import { productDraftInputSchema } from '@art-mento/shared-types';
import { describe, expect, it, vi } from 'vitest';
import { StonesField } from './stones-field';

type Stones = ProductDraftInput['stones'];

function Harness({ initial = [] as Stones }: { initial?: Stones }) {
  const [stones, setStones] = useState<Stones>(initial);

  return <StonesField stones={stones} onChange={setStones} />;
}

const validParent = (stones: Stones) =>
  productDraftInputSchema.safeParse({
    slug: 'ring',
    name: { uk: 'Каблучка', en: 'Ring' },
    type: 'ring',
    metal: 'gold',
    metalColors: ['white'],
    fineness: '585',
    hasAssayMark: true,
    averageWeightGrams: 2.4,
    shippingWeightGrams: 60,
    stones,
    images: [],
    variants: [],
    tags: [],
    relatedProductIds: [],
  });

describe('StonesField', () => {
  it('starts with no stones and says so', () => {
    render(<Harness />);

    expect(screen.getByText(/no stones/i)).toBeDefined();
  });

  it('adds a stone with a kind already chosen', async () => {
    render(<Harness />);

    await userEvent.click(screen.getByRole('button', { name: /add stone/i }));

    expect(screen.getByLabelText(/kind for stone 1/i)).toHaveProperty('value', 'diamond');
  });

  it('keeps every stone it is given', () => {
    render(
      <Harness
        initial={[
          { kind: 'diamond', caratTotal: 0.25, count: 3 },
          { kind: 'sapphire', color: 'blue' },
        ]}
      />,
    );

    expect(screen.getByLabelText(/kind for stone 1/i)).toHaveProperty('value', 'diamond');
    expect(screen.getByLabelText(/kind for stone 2/i)).toHaveProperty('value', 'sapphire');
  });

  it('removes the stone whose remove button was pressed', async () => {
    render(
      <Harness
        initial={[
          { kind: 'diamond' },
          { kind: 'ruby' },
        ]}
      />,
    );

    await userEvent.click(screen.getAllByRole('button', { name: /remove stone/i })[0]);

    expect(screen.getByLabelText(/kind for stone 1/i)).toHaveProperty('value', 'ruby');
    expect(screen.queryByLabelText(/kind for stone 2/i)).toBeNull();
  });

  it('produces a carat the contract accepts', async () => {
    render(<Harness initial={[{ kind: 'diamond' }]} />);

    await userEvent.type(screen.getByLabelText(/carat total for stone 1/i), '0.35');

    expect(validParent([{ kind: 'diamond', caratTotal: 0.35 }]).success).toBe(true);
  });

  it('offers a certificate only once a lab is picked', async () => {
    render(<Harness initial={[{ kind: 'diamond' }]} />);

    expect(screen.queryByLabelText(/certificate number for stone 1/i)).toBeNull();

    await userEvent.selectOptions(screen.getByLabelText(/certificate lab for stone 1/i), 'GIA');

    expect(screen.getByLabelText(/certificate number for stone 1/i)).toBeDefined();
  });

  it('rejects a certificate number the contract would refuse', () => {
    expect(
      validParent([
        { kind: 'diamond', certificate: { lab: 'GIA', number: 'no' } },
      ]).success,
    ).toBe(false);
  });

  it('keeps unparseable carat input out of the draft instead of storing NaN', async () => {
    render(<Harness initial={[{ kind: 'diamond' }]} />);

    await userEvent.type(screen.getByLabelText(/carat total for stone 1/i), 'abc');

    expect(screen.getByLabelText(/carat total for stone 1/i)).toHaveProperty('value', '');
    expect(validParent([{ kind: 'diamond', caratTotal: undefined }]).success).toBe(true);
  });

  it('shows a stone error outside the label and points the control at it', () => {
    render(
      <StonesField
        stones={[{ kind: 'diamond', caratTotal: -1 }]}
        onChange={vi.fn()}
        errors={{ 'stones.0.caratTotal': 'Too small: expected number to be >0' }}
      />,
    );

    const input = screen.getByLabelText('Carat total for stone 1');
    const alert = screen.getByRole('alert');

    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe(alert.id);
    expect(alert.closest('label')).toBeNull();
  });

  it('shows an origin error and a whole-certificate error on the stone', () => {
    render(
      <StonesField
        stones={[{ kind: 'diamond' }]}
        onChange={vi.fn()}
        errors={{
          'stones.0.origin': 'pick an origin',
          'stones.0.certificate': 'certificate is malformed',
        }}
      />,
    );

    expect(
      screen.getByLabelText('Origin for stone 1').getAttribute('aria-invalid'),
    ).toBe('true');
    expect(screen.getByText('pick an origin')).toBeDefined();
    expect(screen.getByText('certificate is malformed')).toBeDefined();
  });
});
