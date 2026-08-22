import type {
  CartAvailability,
  CartIssue,
  CartLineView,
  CartView,
} from '@art-mento/shared-types';
import type { PricedLine } from '../catalog/public-api';
import type {
  StoredCart,
  StoredCartLine,
} from './domain/ports/cart-store.port';

const availabilityOf = (
  line: StoredCartLine,
  priced: PricedLine | undefined,
): CartAvailability => {
  if (!priced) {
    return 'unavailable';
  }

  if (priced.isMadeToOrder) {
    return 'made-to-order';
  }

  return priced.available >= line.quantity ? 'in-stock' : 'insufficient';
};

const availableOf = (
  priced: PricedLine | undefined,
  availability: CartAvailability,
): number => {
  if (availability === 'made-to-order' || availability === 'unavailable') {
    return 0;
  }

  return priced?.available ?? 0;
};

const issueOf = (view: CartLineView): CartIssue | null => {
  if (view.availability === 'unavailable') {
    return { sku: view.sku, kind: 'unavailable' };
  }

  if (view.availability === 'insufficient') {
    return { sku: view.sku, kind: 'insufficient-stock' };
  }

  return view.priceChanged ? { sku: view.sku, kind: 'price-changed' } : null;
};

const toView = (
  line: StoredCartLine,
  priced: PricedLine | undefined,
): CartLineView => {
  const unitPriceUah = priced?.priceUah ?? 0;
  const availability = availabilityOf(line, priced);

  return {
    sku: line.sku,
    slug: priced?.slug ?? '',
    name: priced?.name ?? { uk: '', en: '' },
    image: priced?.image ?? null,
    metalColor: priced?.metalColor ?? 'white',
    size: priced?.size ?? null,
    quantity: line.quantity,
    unitPriceUah,
    lineTotalUah: unitPriceUah * line.quantity,
    addedPriceUah: line.addedPriceUah,
    priceChanged: Boolean(priced) && unitPriceUah !== line.addedPriceUah,
    availability,
    available: availableOf(priced, availability),
  };
};

export const priceCart = (cart: StoredCart, priced: PricedLine[]): CartView => {
  const lines = cart.lines.map((line) =>
    toView(
      line,
      priced.find((candidate) => candidate.sku === line.sku),
    ),
  );

  const issues = lines
    .map(issueOf)
    .filter((issue): issue is CartIssue => issue !== null);

  const blocking = issues.some((issue) => issue.kind !== 'price-changed');

  return {
    lines,
    itemCount: lines.reduce((total, line) => total + line.quantity, 0),
    subtotalUah: lines.reduce((total, line) => total + line.lineTotalUah, 0),
    currency: 'UAH',
    issues,
    checkoutReady: lines.length > 0 && !blocking,
    updatedAt: cart.updatedAt,
  };
};
