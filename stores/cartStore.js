import { create } from 'zustand';
import { persist } from 'zustand/middleware';

// One line per product. A full pallet is just a quantity: the API applies
// the pallet price by itself once the quantity reaches units-per-pallet.
function mergeLines(items) {
  const merged = new Map();
  for (const { variantId, quantity } of items ?? []) {
    merged.set(variantId, {
      variantId,
      quantity: (merged.get(variantId)?.quantity ?? 0) + quantity,
    });
  }
  return [...merged.values()];
}

export const useCartStore = create(
  persist(
    (set) => ({
      items: [],
      // { code, type, value, discountAmount } once a coupon has been
      // validated and applied - null otherwise. Persisted so it survives
      // closing the drawer.
      discountCode: null,
      // Why the API dropped the applied code (expired, cart below its minimum).
      discountNotice: null,

      applyDiscountCode: (discountCode) => set({ discountCode, discountNotice: null }),
      clearDiscountCode: () => set({ discountCode: null, discountNotice: null }),
      rejectDiscountCode: (discountNotice) => set({ discountCode: null, discountNotice }),

      addItem: (variantId, quantity = 1) =>
        set((state) => ({ items: mergeLines([...state.items, { variantId, quantity }]) })),

      removeItem: (variantId) =>
        set((state) => ({
          items: state.items.filter((item) => item.variantId !== variantId),
        })),

      updateQuantity: (variantId, quantity) =>
        set((state) => ({
          items: state.items.map((item) =>
            item.variantId === variantId ? { ...item, quantity } : item
          ),
        })),

      clear: () => set({ items: [], discountCode: null, discountNotice: null }),
    }),
    {
      name: 'esk-guest-cart',
      version: 1,
      // v0 carts could hold the same product twice (unit line + "full pallet" line).
      migrate: (state) => ({ ...state, items: mergeLines(state?.items) }),
    }
  )
);
