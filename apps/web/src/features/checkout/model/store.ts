'use client';

import { create } from 'zustand';
import type {
  FieldIssues,
  PlaceOrderInput,
  PlacedOrder,
  PriceChangedLine,
} from '@art-mento/shared-types';

type CheckoutStatus = 'idle' | 'placing' | 'failed';

interface CheckoutFailure {
  code: string;
  lines: PriceChangedLine[];
  actualTotalUah: number | null;
}

interface CheckoutState {
  status: CheckoutStatus;
  failure: CheckoutFailure | null;
  fieldIssues: FieldIssues;
  place: (input: PlaceOrderInput) => Promise<PlacedOrder | null>;
}

export const useCheckout = create<CheckoutState>((set) => ({
  status: 'idle',
  failure: null,
  fieldIssues: {},
  place: async (input) => {
    set({ status: 'placing', failure: null, fieldIssues: {} });

    try {
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
      });

      const payload = (await response.json()) as PlacedOrder & {
        error?: {
          code?: string;
          details?: {
            lines?: PriceChangedLine[];
            actualTotalUah?: number;
            issues?: FieldIssues;
          };
        };
      };

      if (!response.ok) {
        set({
          status: 'failed',
          fieldIssues: payload.error?.details?.issues ?? {},
          failure: {
            code: payload.error?.code ?? 'INTERNAL',
            lines: payload.error?.details?.lines ?? [],
            actualTotalUah: payload.error?.details?.actualTotalUah ?? null,
          },
        });

        return null;
      }

      set({ status: 'idle', failure: null, fieldIssues: {} });

      return payload;
    } catch {
      set({
        status: 'failed',
        fieldIssues: {},
        failure: {
          code: 'SERVICE_UNAVAILABLE',
          lines: [],
          actualTotalUah: null,
        },
      });

      return null;
    }
  },
}));
