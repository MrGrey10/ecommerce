import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  engravingInputSchema,
  type ProductDraftInput,
} from '@art-mento/shared-types';
import { describe, expect, it } from 'vitest';
import { EngravingField } from './engraving-field';

type Engraving = ProductDraftInput['engraving'];

function Harness({ initial }: { initial?: Engraving }) {
  const [engraving, setEngraving] = useState<Engraving>(initial);

  return (
    <>
      <EngravingField engraving={engraving} onChange={setEngraving} />
      <output>{JSON.stringify(engraving ?? null)}</output>
    </>
  );
}

const written = () =>
  JSON.parse(screen.getByRole('status').textContent ?? 'null') as Engraving;

describe('EngravingField', () => {
  it('offers nothing but a switch while engraving is off', () => {
    render(<Harness />);

    expect(written()).toBeNull();
    expect(screen.queryByLabelText(/maximum characters/i)).toBeNull();
  });

  it('turning it on produces settings the contract accepts', async () => {
    render(<Harness />);

    await userEvent.click(screen.getByLabelText(/allow engraving/i));

    const value = written();
    expect(value?.enabled).toBe(true);
    expect(engravingInputSchema.safeParse(value).success).toBe(true);
  });

  it('turning it off clears the settings rather than keeping a disabled block', async () => {
    render(
      <Harness
        initial={{ enabled: true, maxChars: 20, fonts: ['Cormorant'], priceUah: 20000 }}
      />,
    );

    await userEvent.click(screen.getByLabelText(/allow engraving/i));

    expect(written()).toBeNull();
  });

  it('keeps the price in whole kopiyky', async () => {
    render(
      <Harness
        initial={{ enabled: true, maxChars: 20, fonts: ['Cormorant'], priceUah: 20000 }}
      />,
    );

    const price = screen.getByLabelText(/engraving price/i);
    await userEvent.clear(price);
    await userEvent.type(price, '35000');

    expect(written()?.priceUah).toBe(35000);
  });

  it('reads fonts as a comma separated list', async () => {
    render(
      <Harness
        initial={{ enabled: true, maxChars: 20, fonts: ['Cormorant'], priceUah: 0 }}
      />,
    );

    const fonts = screen.getByLabelText(/fonts/i);
    await userEvent.clear(fonts);
    await userEvent.type(fonts, 'Cormorant, Inter');

    expect(written()?.fonts).toEqual(['Cormorant', 'Inter']);
  });

  it('refuses more characters than the contract allows', async () => {
    render(
      <Harness
        initial={{ enabled: true, maxChars: 20, fonts: ['Cormorant'], priceUah: 0 }}
      />,
    );

    const maxChars = screen.getByLabelText(/maximum characters/i);
    await userEvent.clear(maxChars);
    await userEvent.type(maxChars, '90');

    expect(engravingInputSchema.safeParse(written()).success).toBe(false);
    expect(screen.getByText(/at most 60/i)).toBeDefined();
  });
});
