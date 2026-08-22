import { beforeEach, describe, expect, it } from 'vitest';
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

describe('useCart', () => {
  beforeEach(() => {
    useCart.setState({ view: view(), status: 'idle' });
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
  });

  it('rolls the optimistic count back when the add fails', async () => {
    global.fetch = (() =>
      Promise.resolve(new Response('{}', { status: 503 }))) as unknown as typeof fetch;

    await useCart.getState().add('AM-1', 2);

    expect(useCart.getState().view.itemCount).toBe(0);
    expect(useCart.getState().status).toBe('unavailable');
  });
});
