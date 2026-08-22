import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { CartView } from '@art-mento/shared-types';
import { useCart } from './store';

const view = (over: Partial<CartView> = {}): CartView => ({
  lines: [],
  itemCount: 0,
  subtotalUah: 0,
  currency: 'UAH',
  issues: [],
  checkoutReady: false,
  updatedAt: '2026-08-22T10:00:00.000Z',
  ...over,
});

const originalFetch = global.fetch;

const answering = (body: CartView): { calls: [string, RequestInit][] } => {
  const calls: [string, RequestInit][] = [];

  global.fetch = ((path: string, init: RequestInit) => {
    calls.push([path, init]);

    return Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
  }) as unknown as typeof fetch;

  return { calls };
};

describe('useCart', () => {
  beforeEach(() => {
    useCart.setState({ view: view(), status: 'idle' });
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('takes the server answer as the truth', async () => {
    global.fetch = (() =>
      Promise.resolve(new Response(JSON.stringify(view({ itemCount: 3 })), { status: 200 }))) as
      unknown as typeof fetch;

    await useCart.getState().load();

    expect(useCart.getState().view.itemCount).toBe(3);
    expect(useCart.getState().status).toBe('idle');
  });

  it('reports the cart unavailable when the proxy answers 503', async () => {
    global.fetch = (() =>
      Promise.resolve(new Response('{}', { status: 503 }))) as unknown as typeof fetch;

    await useCart.getState().load();

    expect(useCart.getState().status).toBe('unavailable');
  });

  it('counts optimistically while an add is in flight, then reconciles', async () => {
    let release: (value: Response) => void = () => undefined;
    global.fetch = (() => new Promise<Response>((resolve) => (release = resolve))) as
      unknown as typeof fetch;

    const pending = useCart.getState().add('AM-1', 2);
    expect(useCart.getState().view.itemCount).toBe(2);

    release(new Response(JSON.stringify(view({ itemCount: 5 })), { status: 200 }));
    await pending;

    expect(useCart.getState().view.itemCount).toBe(5);
    expect(useCart.getState().status).toBe('idle');
  });

  it('rolls the optimistic count back when the add fails', async () => {
    global.fetch = (() =>
      Promise.resolve(new Response('{}', { status: 503 }))) as unknown as typeof fetch;

    await useCart.getState().add('AM-1', 2);

    expect(useCart.getState().view.itemCount).toBe(0);
    expect(useCart.getState().status).toBe('unavailable');
  });

  it('patches one line by its escaped sku and keeps the priced answer', async () => {
    const { calls } = answering(view({ itemCount: 4, subtotalUah: 18396000 }));

    await useCart.getState().setQuantity('AM/1 W', 4);

    expect(calls).toHaveLength(1);
    expect(calls[0][0]).toBe('/api/cart/items/AM%2F1%20W');
    expect(calls[0][1].method).toBe('PATCH');
    expect(calls[0][1].body).toBe('{"quantity":4}');
    expect(useCart.getState().view.subtotalUah).toBe(18396000);
  });

  it('deletes one line by its escaped sku', async () => {
    const { calls } = answering(view());

    await useCart.getState().remove('AM/1 W');

    expect(calls).toHaveLength(1);
    expect(calls[0][0]).toBe('/api/cart/items/AM%2F1%20W');
    expect(calls[0][1].method).toBe('DELETE');
    expect(useCart.getState().status).toBe('idle');
  });
});
