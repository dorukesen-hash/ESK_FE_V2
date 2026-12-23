import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { useLastOrderStore } from '@/stores/lastOrderStore';
import { useCartStore } from '@/stores/cartStore';
import { useCheckoutStatus } from '@/hooks/useCheckoutSession';
import { OrderConfirmationView } from './OrderConfirmationView';

const replace = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));
vi.mock('@/hooks/useCheckoutSession', () => ({ useCheckoutStatus: vi.fn() }));

const session = { paymentIntentId: 'pi_1', clientSecret: 'pi_1_secret' };
const paidOrder = {
  status: 'paid',
  orderNumber: '100001',
  lines: [
    { title: 'Composite Strapping', sku: 'CC40/2', quantity: 2, lineTotal: 136 },
    { title: 'Wire Buckle', sku: 'WB-100', quantity: 1, lineTotal: 5 },
  ],
  subtotal: 131,
  discountAmount: 10,
  shipping: 12.5,
  total: 143.5,
};

describe('OrderConfirmationView', () => {
  beforeEach(() => {
    useLastOrderStore.getState().clear();
    useCartStore.getState().clear();
    replace.mockClear();
    useCheckoutStatus.mockReturnValue({ data: undefined, isError: false });
  });

  it('shows a not-found message with a link to order lookup when there is no checkout session', () => {
    render(<OrderConfirmationView />);
    expect(screen.getByText("We couldn't find that order")).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Look up your order' })).toHaveAttribute('href', '/track-order');
  });

  it('shows the not-found message when the API does not know the session', () => {
    useLastOrderStore.getState().setSession(session);
    useCheckoutStatus.mockReturnValue({ data: undefined, isError: true });
    render(<OrderConfirmationView />);
    expect(screen.getByText("We couldn't find that order")).toBeInTheDocument();
  });

  it('waits, telling the shopper not to pay again, until the payment is received', () => {
    useLastOrderStore.getState().setSession(session);
    useCheckoutStatus.mockReturnValue({ data: { status: 'pending' }, isError: false });
    render(<OrderConfirmationView />);
    expect(useCheckoutStatus).toHaveBeenCalledWith(session);
    expect(screen.getByRole('status')).toHaveTextContent('Confirming your payment');
    expect(screen.getByRole('status')).toHaveTextContent("Please don't pay again");
  });

  it('renders the order the API reports: items, discount, shipping and the charged total', () => {
    useLastOrderStore.getState().setSession(session);
    useCheckoutStatus.mockReturnValue({ data: paidOrder, isError: false });
    render(<OrderConfirmationView />);

    expect(screen.getByText('Order #100001 — a confirmation has been sent to your email.')).toBeInTheDocument();
    expect(screen.getByText('Composite Strapping × 2')).toBeInTheDocument();
    expect(screen.getByText('SKU: WB-100')).toBeInTheDocument();
    expect(screen.getByText('$136.00')).toBeInTheDocument();
    expect(screen.getByText('$141.00')).toBeInTheDocument();
    expect(screen.getByText('-$10.00')).toBeInTheDocument();
    expect(screen.getByText('$12.50')).toBeInTheDocument();
    expect(screen.getByText('$143.50')).toBeInTheDocument();
  });

  it('after an off-site payment step: uses the returned session, empties the cart and cleans the address bar', () => {
    useCartStore.getState().addItem(327, 2);
    useCheckoutStatus.mockReturnValue({ data: paidOrder, isError: false });
    render(<OrderConfirmationView returned={session} />);

    expect(useCheckoutStatus).toHaveBeenCalledWith(session);
    expect(useCartStore.getState().items).toEqual([]);
    expect(useLastOrderStore.getState().session).toEqual(session);
    expect(replace).toHaveBeenCalledWith('/order-confirmation/100001');
  });

  it('moves the address to the real order number once the status request answers', () => {
    useLastOrderStore.getState().setSession(session);
    useCheckoutStatus.mockReturnValue({ data: undefined, isError: false });
    const { rerender } = render(<OrderConfirmationView orderNumber="processing" />);
    expect(replace).not.toHaveBeenCalled();

    useCheckoutStatus.mockReturnValue({ data: paidOrder, isError: false });
    rerender(<OrderConfirmationView orderNumber="processing" />);
    expect(replace).toHaveBeenCalledWith('/order-confirmation/100001');
  });

  it('leaves the address alone when it already shows the order number', () => {
    useLastOrderStore.getState().setSession(session);
    useCheckoutStatus.mockReturnValue({ data: paidOrder, isError: false });
    render(<OrderConfirmationView orderNumber="100001" />);
    expect(replace).not.toHaveBeenCalled();
  });

  describe('a payment that did not go through', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it('says so, with a way back to checkout, when the provider reports the off-site step failed', () => {
      useCartStore.getState().addItem(327, 2);
      useCheckoutStatus.mockReturnValue({ data: undefined, isError: false });
      render(<OrderConfirmationView returned={session} redirectStatus="failed" />);

      expect(screen.getByRole('alert')).toHaveTextContent(
        "Your payment didn't go through. Your cart is still saved."
      );
      expect(screen.getByRole('link', { name: 'Back to checkout' })).toHaveAttribute('href', '/checkout');
      // No session handed to the status hook: it stops asking.
      expect(useCheckoutStatus).toHaveBeenLastCalledWith(null);
      expect(useCartStore.getState().items).toEqual([{ variantId: 327, quantity: 2 }]);
    });

    it('stops waiting after a minute of a still-unpaid order', () => {
      vi.useFakeTimers();
      useLastOrderStore.getState().setSession(session);
      useCheckoutStatus.mockReturnValue({ data: { status: 'pending' }, isError: false });
      render(<OrderConfirmationView />);

      act(() => vi.advanceTimersByTime(59 * 1000));
      expect(screen.getByRole('status')).toHaveTextContent('Confirming your payment');

      act(() => vi.advanceTimersByTime(2 * 1000));
      expect(screen.getByRole('alert')).toHaveTextContent("Your payment didn't go through.");
      expect(useCheckoutStatus).toHaveBeenLastCalledWith(null);
    });

    it('keeps waiting for a payment the bank is still processing', () => {
      vi.useFakeTimers();
      useLastOrderStore.getState().setSession(session);
      useCheckoutStatus.mockReturnValue({ data: { status: 'processing' }, isError: false });
      render(<OrderConfirmationView />);

      act(() => vi.advanceTimersByTime(5 * 60 * 1000));
      expect(screen.getByRole('status')).toHaveTextContent('Confirming your payment');
    });
  });
});
