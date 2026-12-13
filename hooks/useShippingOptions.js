'use client';

import { useMemo } from 'react';
import { useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api';

// The two carrier groups the API can price separately. UPS answers in a few
// seconds, the freight broker can take half a minute - asked side by side so
// the first answer is on screen without waiting for the slower one.
const SOURCES = [
  { source: 'ups', label: 'UPS' },
  { source: 'freight', label: 'freight carriers' },
];

function useSourceRates(source) {
  return useMutation({
    mutationFn: async ({ recipient, items }) => {
      const { data } = await api.post(
        '/services/combined-shipping-options',
        { recipient, items, source },
        // A carrier that never answers must not leave the shopper waiting for ever.
        { timeout: 45000 }
      );
      return data.options ?? [];
    },
  });
}

// Same shape as a single mutation, for all carrier groups together:
//   isPending  - nothing to show yet, still asking
//   isSuccess  - there are options, or every group answered
//   data       - options received so far, cheapest first
//   stillChecking - label of the groups not answered yet ("freight carriers"), or null
//   isError    - every group failed
export function useShippingOptions() {
  const ups = useSourceRates('ups');
  const freight = useSourceRates('freight');
  const requests = [ups, freight];

  const data = useMemo(
    () =>
      [...(ups.data ?? []), ...(freight.data ?? [])].sort(
        (a, b) => Number(a.priceTotal) - Number(b.priceTotal)
      ),
    [ups.data, freight.data]
  );

  const pending = SOURCES.filter((_, index) => requests[index].isPending);
  const failed = requests.filter((request) => request.isError);
  const isSettled = pending.length === 0 && requests.some((request) => !request.isIdle);

  return {
    mutate: (variables) => requests.forEach((request) => request.mutate(variables)),
    data,
    isPending: pending.length > 0 && data.length === 0,
    isSuccess: data.length > 0 || (isSettled && failed.length < requests.length),
    isError: isSettled && failed.length === requests.length,
    error: failed[0]?.error ?? null,
    stillChecking: pending.length > 0 ? pending.map(({ label }) => label).join(' and ') : null,
  };
}
