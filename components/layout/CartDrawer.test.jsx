import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useCartStore } from '@/stores/cartStore';
import { useUIStore } from '@/stores/uiStore';
import { useVariantsByIds } from '@/hooks/useVariantsByIds';
import { useValidateDiscountCode } from '@/hooks/useValidateDiscountCode';
import { useCartQuote } from '@/hooks/useCartQuote';
import { CartDrawer } from './CartDrawer';

vi.mock('@/hooks/useCartQuote', () => ({
  useCartQuote: vi.fn(),
}));

vi.mock('@/hooks/useVariantsByIds', () => ({
  useVariantsByIds: vi.fn(),
}));

vi.mock('@/hooks/useValidateDiscountCode', () => ({
  useValidateDiscountCode: vi.fn(),
}));

describe('CartDrawer', () => {
  beforeEach(() => {
    useCartQuote.mockReturnValue({ data: undefined });
    useCartStore.getState().clear();
    useUIStore.setState({ isCartDrawerOpen: false });
    useVariantsByIds.mockReturnValue({ data: undefined, isLoading: false, isError: false });
    useValidateDiscountCode.mockReturnValue({ mutateAsync: vi.fn(), isPending: false });
  });

  it('renders nothing when closed', () => {
    render(<CartDrawer />);
    expect(screen.queryByText('Your Cart')).not.toBeInTheDocument();
  });

  it('shows an empty state when there are no items', () => {
    useUIStore.setState({ isCartDrawerOpen: true });
    render(<CartDrawer />);
    expect(screen.getByText('Your cart is empty.')).toBeInTheDocument();
  });

  it('shows a fallback label while variant details are still loading', () => {
    useCartStore.getState().addItem(327, 2);
    useUIStore.setState({ isCartDrawerOpen: true });
    render(<CartDrawer />);
    expect(screen.getByText('Item 327')).toBeInTheDocument();
  });

  it('shows the real title/image once loaded, and removes the line on click', async () => {
    useCartStore.getState().addItem(327, 2);
    useVariantsByIds.mockReturnValue({
      data: [
        {
          id: 327,
          title: 'Composite Strapping',
          sku: 'CC40/2',
          image: 'https://cdn.example.com/a.jpg',
          href: '/product/composite-strapping/327',
        },
      ],
      isLoading: false,
      isError: false,
    });
    useUIStore.setState({ isCartDrawerOpen: true });
    render(<CartDrawer />);
    expect(screen.getByText('Composite Strapping')).toBeInTheDocument();
    expect(screen.getByText('SKU: CC40/2')).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole('button', { name: 'Remove Composite Strapping from cart' })
    );
    expect(useCartStore.getState().items).toEqual([]);
  });

  it('closes the drawer via the close button', async () => {
    useUIStore.setState({ isCartDrawerOpen: true });
    render(<CartDrawer />);
    await userEvent.click(screen.getByRole('button', { name: 'Close cart' }));
    expect(useUIStore.getState().isCartDrawerOpen).toBe(false);
  });

  it('shows how much more is needed for free shipping when under the threshold', () => {
    useCartStore.getState().addItem(327, 1);
    useVariantsByIds.mockReturnValue({
      data: [{ id: 327, title: 'Composite Strapping', price: 500 }],
      isLoading: false,
      isError: false,
    });
    useUIStore.setState({ isCartDrawerOpen: true });
    render(<CartDrawer />);
    expect(screen.getByText('Add $500.00 more for free shipping')).toBeInTheDocument();
  });

  it('shows free shipping unlocked once the threshold is met', () => {
    useCartStore.getState().addItem(327, 5);
    useVariantsByIds.mockReturnValue({
      data: [{ id: 327, title: 'Composite Strapping', price: 500 }],
      isLoading: false,
      isError: false,
    });
    useUIStore.setState({ isCartDrawerOpen: true });
    render(<CartDrawer />);
    expect(screen.getByText("You've unlocked free shipping")).toBeInTheDocument();
  });

  it('applies a valid coupon and shows the discount against the subtotal', async () => {
    useCartStore.getState().addItem(327, 1);
    useVariantsByIds.mockReturnValue({
      data: [{ id: 327, title: 'Composite Strapping', price: 500 }],
      isLoading: false,
      isError: false,
    });
    const mutateAsync = vi.fn().mockResolvedValue({
      code: 'SAVE10',
      type: 'percent',
      value: 10,
      applied: true,
      discountAmount: 50,
      message: null,
    });
    useValidateDiscountCode.mockReturnValue({ mutateAsync, isPending: false });
    // The amounts shown come from the server quote for the cart + code.
    useCartQuote.mockImplementation((items, code) => ({
      data: {
        lines: [{ variantId: 327, quantity: 1, unitPrice: 500, lineTotal: 500 }],
        discountCode: code ?? null,
        discountAmount: code ? 50 : 0,
        freeShipping: false,
        freeShippingThreshold: 1000,
      },
    }));
    useUIStore.setState({ isCartDrawerOpen: true });
    render(<CartDrawer />);

    await userEvent.type(screen.getByLabelText('Discount code'), 'save10');
    await userEvent.click(screen.getByRole('button', { name: 'Apply' }));

    expect(mutateAsync).toHaveBeenCalledWith({
      items: [{ variantId: 327, quantity: 1 }],
      discountCode: 'save10',
    });
    expect(await screen.findByText('SAVE10 applied')).toBeInTheDocument();
    expect(screen.getByText('Discount (SAVE10)')).toBeInTheDocument();
    expect(screen.getByText('-$50.00')).toBeInTheDocument();
    expect(useCartStore.getState().discountCode).toEqual({
      code: 'SAVE10',
      type: 'percent',
      value: 10,
      applied: true,
      discountAmount: 50,
      message: null,
    });
  });

  it('shows an error when the coupon code is invalid', async () => {
    useCartStore.getState().addItem(327, 1);
    useVariantsByIds.mockReturnValue({
      data: [{ id: 327, title: 'Composite Strapping', price: 500 }],
      isLoading: false,
      isError: false,
    });
    const mutateAsync = vi.fn().mockRejectedValue({
      response: { data: { message: 'Invalid discount code.' } },
    });
    useValidateDiscountCode.mockReturnValue({ mutateAsync, isPending: false });
    useUIStore.setState({ isCartDrawerOpen: true });
    render(<CartDrawer />);

    await userEvent.type(screen.getByLabelText('Discount code'), 'BADCODE');
    await userEvent.click(screen.getByRole('button', { name: 'Apply' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid discount code.');
    expect(useCartStore.getState().discountCode).toBeNull();
  });

  it('lets the applied coupon be removed', async () => {
    useCartStore.getState().addItem(327, 1);
    useCartStore.getState().applyDiscountCode({
      code: 'SAVE10',
      type: 'percent',
      value: 10,
      discountAmount: 50,
    });
    useVariantsByIds.mockReturnValue({
      data: [{ id: 327, title: 'Composite Strapping', price: 500 }],
      isLoading: false,
      isError: false,
    });
    useUIStore.setState({ isCartDrawerOpen: true });
    render(<CartDrawer />);

    expect(screen.getByText('SAVE10 applied')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(useCartStore.getState().discountCode).toBeNull();
  });

  it('counts the discount toward the free-shipping bar', () => {
    useCartStore.getState().addItem(327, 1);
    useVariantsByIds.mockReturnValue({
      data: [{ id: 327, title: 'Composite Strapping', price: 1100 }],
      isLoading: false,
      isError: false,
    });
    useCartQuote.mockReturnValue({
      data: {
        lines: [{ variantId: 327, quantity: 1, unitPrice: 1100, lineTotal: 1100 }],
        discountCode: 'SAVE200',
        discountAmount: 200,
        freeShipping: false,
        freeShippingThreshold: 1000,
      },
    });
    useUIStore.setState({ isCartDrawerOpen: true });
    render(<CartDrawer />);
    expect(screen.getByText('Add $100.00 more for free shipping')).toBeInTheDocument();
  });

  it('drops a code the API no longer accepts and says why in the coupon form', async () => {
    useCartStore.getState().addItem(327, 1);
    useCartStore.getState().applyDiscountCode({ code: 'OLD10', type: 'percent', value: 10 });
    useVariantsByIds.mockReturnValue({
      data: [{ id: 327, title: 'Composite Strapping', price: 500 }],
      isLoading: false,
      isError: false,
    });
    useCartQuote.mockReturnValue({
      data: {
        lines: [{ variantId: 327, quantity: 1, unitPrice: 500, lineTotal: 500 }],
        discountAmount: 0,
        rejectedDiscountCode: { code: 'OLD10', message: 'This discount code has expired.' },
      },
    });
    useUIStore.setState({ isCartDrawerOpen: true });
    render(<CartDrawer />);

    expect(await screen.findByRole('alert')).toHaveTextContent('This discount code has expired.');
    expect(useCartStore.getState().discountCode).toBeNull();
    expect(screen.getByLabelText('Discount code')).toBeInTheDocument();
  });

  it('labels the subtotal as estimated until the server quote covers the cart', () => {
    useCartStore.getState().addItem(327, 2);
    useVariantsByIds.mockReturnValue({
      data: [{ id: 327, title: 'Composite Strapping', price: 68 }],
      isLoading: false,
      isError: false,
    });
    useCartQuote.mockReturnValue({ data: undefined });
    useUIStore.setState({ isCartDrawerOpen: true });
    const { rerender } = render(<CartDrawer />);
    expect(screen.getByText('Estimated subtotal').nextElementSibling).toHaveTextContent('$136.00');

    useCartQuote.mockReturnValue({
      data: { lines: [{ variantId: 327, quantity: 2, unitPrice: 60, lineTotal: 120 }], discountAmount: 0 },
    });
    rerender(<CartDrawer />);
    expect(screen.getByText('Subtotal').nextElementSibling).toHaveTextContent('$120.00');
    expect(screen.queryByText('Estimated subtotal')).not.toBeInTheDocument();
  });
});
