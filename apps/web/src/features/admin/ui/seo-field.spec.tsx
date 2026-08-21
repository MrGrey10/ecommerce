import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ProductDraftInput } from '@art-mento/shared-types';
import { describe, expect, it } from 'vitest';
import { SeoField } from './seo-field';

type Seo = ProductDraftInput['seo'];

function Harness({ initial }: { initial?: Seo }) {
  const [seo, setSeo] = useState<Seo>(initial);

  return (
    <>
      <SeoField seo={seo} onChange={setSeo} />
      <output>{JSON.stringify(seo ?? null)}</output>
    </>
  );
}

describe('SeoField', () => {
  it('starts empty without inventing an object', () => {
    render(<Harness />);

    expect(screen.getByRole('status').textContent).toBe('null');
  });

  it('writes a localized title', async () => {
    render(<Harness />);

    await userEvent.type(screen.getByLabelText(/seo title, uk/i), 'Каблучка');

    expect(screen.getByRole('status').textContent).toContain('Каблучка');
  });

  it('keeps the other locale when one is edited', async () => {
    render(<Harness initial={{ title: { uk: 'Каблучка', en: 'Ring' } }} />);

    await userEvent.clear(screen.getByLabelText(/seo title, en/i));
    await userEvent.type(screen.getByLabelText(/seo title, en/i), 'Gold ring');

    const written = JSON.parse(screen.getByRole('status').textContent ?? '{}') as {
      title: { uk: string; en: string };
    };
    expect(written.title).toEqual({ uk: 'Каблучка', en: 'Gold ring' });
  });

  it('drops back to nothing when every field is cleared', async () => {
    render(<Harness initial={{ title: { uk: 'a', en: 'b' } }} />);

    await userEvent.clear(screen.getByLabelText(/seo title, uk/i));
    await userEvent.clear(screen.getByLabelText(/seo title, en/i));

    expect(screen.getByRole('status').textContent).toBe('null');
  });

  it('counts the description against the length search engines show', async () => {
    render(<Harness />);

    await userEvent.type(screen.getByLabelText(/seo description, uk/i), 'a'.repeat(30));

    expect(screen.getByText(/30 \/ 160/)).toBeDefined();
  });
});
