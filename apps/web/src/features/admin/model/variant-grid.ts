import type { MetalColor, VariantInput } from '@art-mento/shared-types';

const COLOR_LETTER: Record<MetalColor, string> = { white: 'W', yellow: 'Y', red: 'R' };

export const suggestSku = (prefix: string, color: MetalColor, size?: string): string => {
  const cleanPrefix = prefix.toUpperCase().replace(/[^A-Z0-9-]/g, '');
  const cleanSize = (size ?? '').replace(/[^0-9A-Za-z]/g, '').toUpperCase();

  return `${cleanPrefix}-${COLOR_LETTER[color]}${cleanSize}`;
};

interface BuildGridInput {
  skuPrefix: string;
  colors: MetalColor[];
  sizes: string[];
  existing: VariantInput[];
  basePriceUah: number;
}

export const buildVariantGrid = ({
  skuPrefix,
  colors,
  sizes,
  existing,
  basePriceUah,
}: BuildGridInput): VariantInput[] => {
  const sizeSlots: (string | undefined)[] = sizes.length > 0 ? sizes : [undefined];
  const taken = new Set<string>();
  const rows: VariantInput[] = [];

  for (const color of colors) {
    for (const size of sizeSlots) {
      const kept = existing.find(
        (variant) => variant.metalColor === color && (variant.size ?? undefined) === size,
      );

      let sku = kept?.sku ?? suggestSku(skuPrefix, color, size);

      while (taken.has(sku)) {
        sku = `${sku}-${rows.length + 1}`;
      }

      taken.add(sku);

      rows.push({
        sku,
        metalColor: color,
        size,
        caratTotal: kept?.caratTotal,
        priceUah: kept?.priceUah ?? basePriceUah,
        compareAtPriceUah: kept?.compareAtPriceUah,
        weightGrams: kept?.weightGrams,
        order: rows.length,
      });
    }
  }

  return rows;
};
