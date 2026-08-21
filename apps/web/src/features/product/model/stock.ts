import type { Availability } from '@/shared/api/content.types';

export type StockState = Availability[] | 'unknown' | null;

export type StockLabel =
  | 'checking'
  | 'unknown'
  | 'madeToOrder'
  | 'outOfStock'
  | 'lowStock'
  | 'inStock';

export const LOW_STOCK_THRESHOLD = 3;

const entryFor = (stock: StockState, sku: string): Availability | undefined =>
  Array.isArray(stock) ? stock.find((entry) => entry.sku === sku) : undefined;

export const stockLabelFor = ({
  stock,
  sku,
  madeToOrderDays,
  lowStockThreshold = LOW_STOCK_THRESHOLD,
}: {
  stock: StockState;
  sku: string;
  madeToOrderDays?: number | null;
  lowStockThreshold?: number;
}): StockLabel => {
  if (stock === null) {
    return 'checking';
  }

  if (madeToOrderDays) {
    return 'madeToOrder';
  }

  const entry = entryFor(stock, sku);

  if (!entry) {
    return 'unknown';
  }

  if (entry.available === 0) {
    return 'outOfStock';
  }

  return entry.available <= lowStockThreshold ? 'lowStock' : 'inStock';
};

export const isSoldOut = (stock: StockState, sku: string): boolean => {
  const entry = entryFor(stock, sku);

  return Boolean(entry) && !entry?.isMadeToOrder && entry?.available === 0;
};
