'use client';

import { create } from 'zustand';
import type { PlaceOrderInput, PlacedOrder, PriceChangedLine } from '@art-mento/shared-types';

type CheckoutStatus = 'idle' | 'placing' | 'failed';

interface CheckoutFailure {
  code: string;
  lines: PriceChangedLine[];
  actualTotalUah: number | null;
}

interface CheckoutState {
  status: CheckoutStatus;
  failure: CheckoutFailure | null;
  place: (input: PlaceOrderInput) => Promise<PlacedOrder | null>;
}

export const useCheckout = create<CheckoutState>((set) => ({
  status: 'idle',
  failure: null,
  place: async (input) => {
    set({ status: 'placing', failure: null });

    try {
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
      });

      const payload = (await response.json()) as PlacedOrder & {
        error?: {
          code?: string;
          details?: { lines?: PriceChangedLine[]; actualTotalUah?: number };
        };
      };

      if (!response.ok) {
        set({
          status: 'failed',
          failure: {
            code: payload.error?.code ?? 'INTERNAL',
            lines: payload.error?.details?.lines ?? [],
            actualTotalUah: payload.error?.details?.actualTotalUah ?? null,
          },
        });

        return null;
      }

      set({ status: 'idle', failure: null });

      return payload;
    } catch {
      set({
        status: 'failed',
        failure: { code: 'SERVICE_UNAVAILABLE', lines: [], actualTotalUah: null },
      });

      return null;
    }
  },
}));
