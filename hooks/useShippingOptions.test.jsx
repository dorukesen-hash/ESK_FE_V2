import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useShippingOptions } from './useShippingOptions';

vi.mock('@/lib/api', () => ({
  api: { post: vi.fn() },
}));

function wrapper({ children }) {
  const queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });
  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

describe('useShippingOptions', () => {
  beforeEach(() => {
    api.post.mockReset();
  });

  const variables = { recipient: { PostalCode: '75201' }, items: [{ variantId: 327, quantity: 2 }] };

  it('asks UPS and freight separately and shows the first answer while the other is still loading', async () => {
    let answerFreight;
    api.post.mockImplementation((url, body) =>
      body.source === 'ups'
        ? Promise.resolve({ data: { options: [{ carrierName: 'UPS Ground', priceTotal: '40.00' }] } })
        : new Promise((resolve) => { answerFreight = resolve; })
    );
    const { result } = renderHook(() => useShippingOptions(), { wrapper });

    result.current.mutate(variables);
    expect(result.current.isSuccess).toBe(false);

    await waitFor(() => expect(result.current.data).toHaveLength(1));
    // 45 s: a carrier that never answers must end as a failure, not hang.
    expect(api.post).toHaveBeenCalledWith('/services/combined-shipping-options', { ...variables, source: 'ups' }, { timeout: 45000 });
    expect(api.post).toHaveBeenCalledWith('/services/combined-shipping-options', { ...variables, source: 'freight' }, { timeout: 45000 });
    expect(result.current.isPending).toBe(false);
    expect(result.current.isSuccess).toBe(true);
    expect(result.current.stillChecking).toBe('freight carriers');

    answerFreight({ data: { options: [{ carrierName: 'Estes', priceTotal: 25 }] } });
    await waitFor(() => expect(result.current.stillChecking).toBe(null));
    expect(result.current.data.map((option) => option.carrierName)).toEqual(['Estes', 'UPS Ground']);
  });

  it('is a success with no options when the carriers answer with nothing', async () => {
    api.post.mockResolvedValue({ data: {} });
    const { result } = renderHook(() => useShippingOptions(), { wrapper });
    result.current.mutate(variables);
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual([]);
  });

  it('still offers the options of the carrier group that worked when the other fails', async () => {
    api.post.mockImplementation((url, body) =>
      body.source === 'ups'
        ? Promise.reject(new Error('ups down'))
        : Promise.resolve({ data: { options: [{ carrierName: 'Estes', priceTotal: 25 }] } })
    );
    const { result } = renderHook(() => useShippingOptions(), { wrapper });
    result.current.mutate(variables);
    await waitFor(() => expect(result.current.stillChecking).toBe(null));
    expect(result.current.isError).toBe(false);
    expect(result.current.data).toHaveLength(1);
  });

  it('is an error only when every carrier group failed', async () => {
    api.post.mockRejectedValue({ response: { status: 400, data: { error: 'bad zip' } } });
    const { result } = renderHook(() => useShippingOptions(), { wrapper });
    result.current.mutate(variables);
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error.response.data.error).toBe('bad zip');
  });
});
