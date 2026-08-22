'use client';

import { create } from 'zustand';
import type { CartView } from '@art-mento/shared-types';

export type CartStatus = 'idle' | 'loading' | 'unavailable';

interface CartState {
  view: CartView;
  status: CartStatus;
  load: () => Promise<void>;
  add: (sku: string, quantity: number) => Promise<void>;
  setQuantity: (sku: string, quantity: number) => Promise<void>;
  remove: (sku: string) => Promise<void>;
}

const EMPTY: CartView = {
  lines: [],
  itemCount: 0,
  subtotalUah: 0,
  currency: 'UAH',
  issues: [],
  checkoutReady: false,
  updatedAt: new Date(0).toISOString(),
};

export const useCart = create<CartState>((set, get) => {
  const send = async (
    path: string,
    init: RequestInit,
    optimistic?: () => void,
    rollback?: () => void,
  ): Promise<void> => {
    optimistic?.();
    set({ status: 'loading' });

    try {
      const response = await fetch(path, {
        ...init,
        headers: { 'content-type': 'application/json' },
      });

      if (!response.ok) {
        rollback?.();
        set({ status: 'unavailable' });

        return;
      }

      set({ view: (await response.json()) as CartView, status: 'idle' });
    } catch {
      rollback?.();
      set({ status: 'unavailable' });
    }
  };

  return {
    view: EMPTY,
    status: 'idle',
    load: () => send('/api/cart', { method: 'GET' }),
    add: (sku, quantity) => {
      const before = get().view;

      return send(
        '/api/cart/items',
        { method: 'POST', body: JSON.stringify({ sku, quantity }) },
        () => set({ view: { ...before, itemCount: before.itemCount + quantity } }),
        () => set({ view: before }),
      );
    },
    setQuantity: (sku, quantity) =>
      send(`/api/cart/items/${encodeURIComponent(sku)}`, {
        method: 'PATCH',
        body: JSON.stringify({ quantity }),
      }),
    remove: (sku) => send(`/api/cart/items/${encodeURIComponent(sku)}`, { method: 'DELETE' }),
  };
});
