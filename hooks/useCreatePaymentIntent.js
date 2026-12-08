'use client';

import { useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api';

export function useCreatePaymentIntent() {
  return useMutation({
    mutationFn: async ({ items, shipping, discountCode, billing, recipient }) => {
      const { data } = await api.post('/stripe/create-payment-intent', {
        items,
        shipping,
        // Optional: lets the API apply the code and keep the checkout details so
        // the order survives even if this tab closes right after paying.
        ...(discountCode ? { discountCode } : {}),
        ...(billing && recipient ? { billing, recipient } : {}),
      });
      return data;
    },
  });
}
