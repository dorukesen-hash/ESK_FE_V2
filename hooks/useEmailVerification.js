'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

// Confirms the address as soon as the emailed link is opened. The API call
// is idempotent, so React re-running it (StrictMode, refocus) is harmless.
export function useVerifyEmail(token) {
  return useQuery({
    queryKey: ['verify-email', token],
    queryFn: async () => {
      const { data } = await api.post('/auth/verify-email', { token });
      return data;
    },
    retry: false,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
}

export function useResendVerification() {
  return useMutation({
    mutationFn: async (email) => {
      const { data } = await api.post('/auth/resend-verification', { email });
      return data;
    },
  });
}
