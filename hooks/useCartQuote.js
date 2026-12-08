'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';

async function fetchQuote(items, discountCode) {
  const { data } = await api.post('/orders/quote', {
    items,
    ...(discountCode ? { discountCode } : {}),
  });
  return data;
}

// Server-computed prices for the current cart: quantity tiers, the logged-in
// customer's own prices and the discount code are all applied by the API, the
// same way they will be when the payment is created. `items` are cart store
// entries; only variantId/quantity are sent.
export function useCartQuote(items, discountCode) {
  const userId = useAuthStore((state) => state.user?.id ?? null);
  const payload = items.map(({ variantId, quantity }) => ({ variantId, quantity }));

  return useQuery({
    queryKey: ['cart-quote', payload, discountCode ?? null, userId],
    queryFn: async () => {
      try {
        return await fetchQuote(payload, discountCode);
      } catch (error) {
        // A code that stopped being valid (expired, cart fell below its
        // minimum) must not take the whole price display down with it:
        // quote again without it and report why it was dropped.
        if (discountCode && error?.response?.status === 400) {
          const withoutCode = await fetchQuote(payload, null);
          return {
            ...withoutCode,
            rejectedDiscountCode: {
              code: discountCode,
              message: error.response.data?.message ?? 'This discount code no longer applies.',
            },
          };
        }
        throw error;
      }
    },
    enabled: payload.length > 0 && payload.every((item) => Number.isInteger(item.quantity) && item.quantity > 0),
    placeholderData: keepPreviousData,
    staleTime: 30 * 1000,
  });
}
