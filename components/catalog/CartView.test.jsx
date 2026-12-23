import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useCartStore } from '@/stores/cartStore';
import { useVariantsByIds } from '@/hooks/useVariantsByIds';
import { useCartQuote } from '@/hooks/useCartQuote';
import { CartView } from './CartView';

vi.mock('@/hooks/useCartQuote', () => ({
  useCartQuote: vi.fn(() => ({ data: undefined })),
}));

vi.mock('@/hooks/useVariantsByIds', () => ({
  useVariantsByIds: vi.fn(),
}));

describe('CartView', () => {
  beforeEach(() => {
    useCartStore.getState().clear();
  });

  it('shows an empty-cart message when there are no items', () => {
    useVariantsByIds.mockReturnValue({ data: undefined, isLoading: false, isError: false });
    render(<CartView />);
    expect(screen.getByRole('heading', { name: 'Your cart is empty' })).toBeInTheDocument();
  });

  it('renders a line per cart item with quantity, price and subtotal', () => {
    useCartStore.getState().addItem(327, 2);
    useCartStore.getState().addItem(405, 1);
    useVariantsByIds.mockReturnValue({
      data: [
        {
          id: 327,
          title: 'Composite Strapping',
          sku: 'CC40/2',
          price: 68,
          palletPrice: 53,
          unit: 'Coils',
          image: null,
          href: '/product/composite-strapping/327',
        },
        {
          id: 405,
          title: 'Wire Buckle',
          sku: 'WB1',
          price: 5,
          palletPrice: null,
          unit: 'Each',
          image: null,
          href: '/product/wire-buckle/405',
        },
      ],
      isLoading: false,
      isError: false,
    });
    render(<CartView />);

    expect(screen.getByRole('link', { name: 'Composite Strapping' })).toHaveAttribute(
      'href',
      '/product/composite-strapping/327'
    );
    expect(screen.getAllByLabelText('Qty')[0]).toHaveValue(2);
    // Line totals: 68*2=136 and 5*1=5; subtotal is their sum, 141 - all
    // distinct values so each assertion targets exactly one element.
    expect(screen.getByText('$136.00')).toBeInTheDocument();
    expect(screen.getByText('$5.00')).toBeInTheDocument();
    expect(screen.getByText('$141.00')).toBeInTheDocument();
  });

  it('removes a line when Remove is clicked', async () => {
    useCartStore.getState().addItem(327, 1);
    useVariantsByIds.mockReturnValue({
      data: [
        { id: 327, title: 'A', sku: null, price: 10, palletPrice: null, unit: null, image: null, href: '/x' },
      ],
      isLoading: false,
      isError: false,
    });
    render(<CartView />);

    await userEvent.click(screen.getByRole('button', { name: 'Remove A from cart' }));
    expect(useCartStore.getState().items).toEqual([]);
  });

  it('updates quantity via the qty input', async () => {
    useCartStore.getState().addItem(327, 1);
    useVariantsByIds.mockReturnValue({
      data: [
        { id: 327, title: 'A', sku: null, price: 10, palletPrice: null, unit: null, image: null, href: '/x' },
      ],
      isLoading: false,
      isError: false,
    });
    render(<CartView />);

    const qtyInput = screen.getByLabelText('Qty');
    await userEvent.clear(qtyInput);
    await userEvent.type(qtyInput, '5');

    expect(useCartStore.getState().items[0].quantity).toBe(5);
  });
  it('blocks checkout below the minimum order quantity and offers a one-click fix', async () => {
    useCartStore.getState().addItem(327, 1);
    useVariantsByIds.mockReturnValue({
      data: [
        {
          id: 327,
          title: 'Composite Strapping',
          sku: 'CC40/2',
          price: 68,
          palletPrice: null,
          image: null,
          href: '/product/composite-strapping/327',
          minQuantity: 2,
          available: true,
        },
      ],
      isLoading: false,
      isError: false,
    });
    render(<CartView />);
    expect(screen.getByRole('button', { name: 'Proceed to Checkout' })).toBeDisabled();
    expect(screen.queryByRole('link', { name: 'Proceed to Checkout' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Set to 2' }));
    expect(useCartStore.getState().items[0].quantity).toBe(2);
    expect(screen.getByRole('link', { name: 'Proceed to Checkout' })).toBeInTheDocument();
  });

  it('blocks checkout while an unavailable item is in the cart', () => {
    useCartStore.getState().addItem(327, 1);
    useVariantsByIds.mockReturnValue({
      data: [
        {
          id: 327,
          title: 'Composite Strapping',
          price: 68,
          palletPrice: null,
          image: null,
          href: '/product/composite-strapping/327',
          minQuantity: 1,
          available: false,
        },
      ],
      isLoading: false,
      isError: false,
    });
    render(<CartView />);
    expect(screen.getByText(/No longer available/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Proceed to Checkout' })).toBeDisabled();
  });

  it('labels the subtotal as estimated until the server quote covers the cart', () => {
    useCartStore.getState().addItem(327, 2);
    useVariantsByIds.mockReturnValue({
      data: [{ id: 327, title: 'Composite Strapping', price: 68, href: '/product/composite-strapping/327' }],
      isLoading: false,
      isError: false,
    });
    useCartQuote.mockReturnValue({ data: undefined });
    const { rerender } = render(<CartView />);
    expect(screen.getByText('Estimated subtotal').nextElementSibling).toHaveTextContent('$136.00');

    useCartQuote.mockReturnValue({
      data: { lines: [{ variantId: 327, quantity: 2, unitPrice: 60, lineTotal: 120 }], discountAmount: 0 },
    });
    rerender(<CartView />);
    expect(screen.getByText('Subtotal').nextElementSibling).toHaveTextContent('$120.00');
    expect(screen.queryByText('Estimated subtotal')).not.toBeInTheDocument();
    useCartQuote.mockReturnValue({ data: undefined });
  });
});
