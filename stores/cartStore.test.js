import { describe, it, expect, beforeEach } from 'vitest';
import { useCartStore } from './cartStore';

describe('useCartStore', () => {
  beforeEach(() => {
    useCartStore.getState().clear();
  });

  it('adds a new item', () => {
    useCartStore.getState().addItem('variant-1', 2);
    expect(useCartStore.getState().items).toEqual([
      { variantId: 'variant-1', quantity: 2 },
    ]);
  });

  it('increments quantity when adding the same variant again', () => {
    useCartStore.getState().addItem('variant-1', 2);
    useCartStore.getState().addItem('variant-1', 3);
    expect(useCartStore.getState().items).toEqual([
      { variantId: 'variant-1', quantity: 5 },
    ]);
  });

  it('merges the duplicate lines an older saved cart could hold', async () => {
    localStorage.setItem(
      'esk-guest-cart',
      JSON.stringify({
        state: {
          items: [
            { variantId: 1, quantity: 2, isPallet: false },
            { variantId: 1, quantity: 48, isPallet: true },
          ],
          discountCode: null,
        },
        version: 0,
      })
    );
    await useCartStore.persist.rehydrate();
    expect(useCartStore.getState().items).toEqual([{ variantId: 1, quantity: 50 }]);
  });

  it('updates quantity for a specific line', () => {
    useCartStore.getState().addItem('variant-1', 1);
    useCartStore.getState().updateQuantity('variant-1', 9);
    expect(useCartStore.getState().items[0].quantity).toBe(9);
  });

  it('removes a specific line', () => {
    useCartStore.getState().addItem('variant-1', 1);
    useCartStore.getState().addItem('variant-2', 1);
    useCartStore.getState().removeItem('variant-1');
    expect(useCartStore.getState().items).toEqual([
      { variantId: 'variant-2', quantity: 1 },
    ]);
  });

  it('clears all items', () => {
    useCartStore.getState().addItem('variant-1', 1);
    useCartStore.getState().clear();
    expect(useCartStore.getState().items).toEqual([]);
  });
});
