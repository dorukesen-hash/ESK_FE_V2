'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

// Starts (or, when `session` is the previous answer, replaces) a checkout:
// the API writes the order as "awaiting payment" with final prices and
// answers { paymentIntentId, clientSecret, subtotal, discountAmount, shipping, total }.
export function useCreateCheckoutSession() {
  return useMutation({
    mutationFn: async ({ items, shipping, discountCode, billing, recipient, session }) => {
      const { data } = await api.post('/checkout/sessions', {
        items: items.map(({ variantId, quantity }) => ({ variantId, quantity })),
        shipping,
        billing,
        recipient,
        ...(discountCode ? { discountCode } : {}),
        ...(session ? { session } : {}),
      });
      return data;
    },
  });
}

export async function fetchCheckoutStatus({ paymentIntentId, clientSecret }) {
  const { data } = await api.post('/checkout/sessions/status', { paymentIntentId, clientSecret });
  return data;
}

// The order behind a checkout session. Asks again every few seconds until
// the payment shows as received.
export function useCheckoutStatus(session) {
  return useQuery({
    queryKey: ['checkout-status', session?.paymentIntentId ?? null],
    queryFn: () => fetchCheckoutStatus(session),
    enabled: Boolean(session?.paymentIntentId && session?.clientSecret),
    refetchInterval: (query) => (query.state.data?.status === 'paid' || query.state.error ? false : 3000),
    retry: false,
    staleTime: Infinity,
  });
}
