import { productDraftInputSchema, type ProductStoneView } from '@art-mento/shared-types';
import { describe, expect, it } from 'vitest';
import { stonesToDraft } from './stone-draft';

const parseStones = (stones: ReturnType<typeof stonesToDraft>) =>
  productDraftInputSchema.shape.stones.safeParse(stones);

describe('stonesToDraft', () => {
  it('turns every null optional column into an absent field the schema accepts', () => {
    const stored: ProductStoneView[] = [
      {
        kind: 'diamond',
        color: null,
        caratTotal: null,
        count: null,
        cut: null,
        origin: null,
        certificate: null,
      },
    ];

    const stones = stonesToDraft(stored);

    expect(stones).toEqual([
      {
        kind: 'diamond',
        color: undefined,
        caratTotal: undefined,
        count: undefined,
        cut: undefined,
        origin: undefined,
        certificate: undefined,
      },
    ]);
    expect(parseStones(stones).success).toBe(true);
  });

  it('keeps the values a stone does have', () => {
    const stones = stonesToDraft([
      {
        kind: 'diamond',
        color: 'D',
        caratTotal: 0.5,
        count: 1,
        cut: 'round',
        origin: 'lab-grown',
        certificate: { lab: 'GIA', number: 'GIA12345' },
      },
    ]);

    expect(stones[0].certificate).toEqual({ lab: 'GIA', number: 'GIA12345' });
    expect(parseStones(stones).success).toBe(true);
  });
});
