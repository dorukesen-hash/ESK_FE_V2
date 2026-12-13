import { create } from 'zustand';
import { persist } from 'zustand/middleware';

const MAX_AGE_MS = 24 * 60 * 60 * 1000;

// The checkout session the shopper last paid for: { paymentIntentId,
// clientSecret }. The order-confirmation page asks the API for the order
// with it (POST /checkout/sessions/status) - persisted so a refresh of that
// page still works.
export const useLastOrderStore = create(
  persist(
    (set) => ({
      session: null,
      savedAt: null,
      setSession: (session) => set({ session, savedAt: Date.now() }),
      clear: () => set({ session: null, savedAt: null }),
    }),
    {
      name: 'esk-last-order',
      // A day-old session is useless (the API drops unpaid ones after 2 hours)
      // and its client secret should not sit in the browser for ever.
      merge: (persisted, current) =>
        persisted?.savedAt > Date.now() - MAX_AGE_MS ? { ...current, ...persisted } : current,
    }
  )
);
