'use client';

import { useEffect } from 'react';
import { useCart } from '@/features/cart/model/store';
import { CartDrawer } from '@/features/cart/ui/cart-drawer';

export default function CartPage() {
  const view = useCart((state) => state.view);
  const status = useCart((state) => state.status);
  const load = useCart((state) => state.load);
  const setQuantity = useCart((state) => state.setQuantity);
  const remove = useCart((state) => state.remove);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <main className="mx-auto max-w-[1280px] px-6 py-10">
      <CartDrawer
        view={view}
        status={status}
        onSetQuantity={(sku, quantity) => void setQuantity(sku, quantity)}
        onRemove={(sku) => void remove(sku)}
      />
    </main>
  );
}
