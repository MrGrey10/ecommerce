export interface StoredCartLine {
  sku: string;
  quantity: number;
  addedPriceUah: number;
  addedAt: string;
}

export interface StoredCart {
  lines: StoredCartLine[];
  updatedAt: string;
}

export interface CartStore {
  read(sessionId: string): Promise<StoredCart | null>;
  write(sessionId: string, cart: StoredCart): Promise<void>;
  clear(sessionId: string): Promise<void>;
  ttlSeconds(sessionId: string): Promise<number>;
}

export const CART_STORE = Symbol('CART_STORE');
