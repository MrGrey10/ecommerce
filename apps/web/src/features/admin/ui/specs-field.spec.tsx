import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ProductDraftInput } from '@art-mento/shared-types';
import { describe, expect, it, vi } from 'vitest';
import { SpecsField } from './specs-field';

type Specs = Pick<
  ProductDraftInput,
  'coating' | 'dimensionsMm' | 'subtype' | 'gender'
>;

function Harness({ initial = {} as Specs }: { initial?: Specs }) {
  const [specs, setSpecs] = useState<Specs>(initial);

  return (
    <>
      <SpecsField specs={specs} onChange={(changes) => setSpecs({ ...specs, ...changes })} />
      <output>{JSON.stringify(specs)}</output>
    </>
  );
}

const written = () =>
  JSON.parse(screen.getByRole('status').textContent ?? '{}') as Specs;

describe('SpecsField', () => {
  it('leaves every optional spec unset to begin with', () => {
    render(<Harness />);

    expect(written()).toEqual({});
  });

  it('records a coating from the allowed list', async () => {
    render(<Harness />);

    await userEvent.selectOptions(screen.getByLabelText(/coating/i), 'rhodium');

    expect(written().coating).toBe('rhodium');
  });

  it('clears the coating back to unset', async () => {
    render(<Harness initial={{ coating: 'rhodium' }} />);

    await userEvent.selectOptions(screen.getByLabelText(/coating/i), '');

    expect(written().coating).toBeUndefined();
  });

  it('records who the piece is for', async () => {
    render(<Harness />);

    await userEvent.selectOptions(screen.getByLabelText(/gender/i), 'unisex');

    expect(written().gender).toBe('unisex');
  });

  it('keeps a subtype as free text', async () => {
    render(<Harness />);

    await userEvent.type(screen.getByLabelText(/subtype/i), 'signet');

    expect(written().subtype).toBe('signet');
  });

  it('only writes dimensions once all three are given', async () => {
    render(<Harness />);

    await userEvent.type(screen.getByLabelText(/length/i), '18');
    expect(written().dimensionsMm).toBeUndefined();

    await userEvent.type(screen.getByLabelText(/width/i), '4');
    await userEvent.type(screen.getByLabelText(/height/i), '2');

    expect(written().dimensionsMm).toEqual({ length: 18, width: 4, height: 2 });
  });

  it('drops dimensions when one is emptied, rather than sending a partial box', async () => {
    render(<Harness initial={{ dimensionsMm: { length: 18, width: 4, height: 2 } }} />);

    await userEvent.clear(screen.getByLabelText(/width/i));

    expect(written().dimensionsMm).toBeUndefined();
  });

  it('shows the error its parent passed on a dimension', () => {
    render(
      <SpecsField
        specs={{ dimensionsMm: { length: 0, width: 4, height: 2 } }}
        onChange={vi.fn()}
        errors={{ 'dimensionsMm.length': 'Too small: expected number to be >0' }}
      />,
    );

    const input = screen.getByLabelText('Length, mm');

    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe(screen.getByRole('alert').id);
  });

  it('keeps a zero dimension so the contract can report it', async () => {
    render(<Harness initial={{ dimensionsMm: { length: 18, width: 4, height: 2 } }} />);

    const length = screen.getByLabelText(/length/i);
    await userEvent.clear(length);
    await userEvent.type(length, '0');

    expect(written().dimensionsMm).toEqual({ length: 0, width: 4, height: 2 });
  });
});
