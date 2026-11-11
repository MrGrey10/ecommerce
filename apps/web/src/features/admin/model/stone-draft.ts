import type { ProductDraftInput, ProductStoneView } from '@art-mento/shared-types';

export const stonesToDraft = (stones: ProductStoneView[]): ProductDraftInput['stones'] =>
  stones.map((stone) => ({
    kind: stone.kind as ProductDraftInput['stones'][number]['kind'],
    color: stone.color ?? undefined,
    caratTotal: stone.caratTotal ?? undefined,
    count: stone.count ?? undefined,
    cut: stone.cut ?? undefined,
    origin: (stone.origin ?? undefined) as ProductDraftInput['stones'][number]['origin'],
    certificate: (stone.certificate ?? undefined) as ProductDraftInput['stones'][number]['certificate'],
  }));
