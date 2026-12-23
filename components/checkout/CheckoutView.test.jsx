import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useCartStore } from '@/stores/cartStore';
import { useAuthStore } from '@/stores/authStore';
import { useAddresses } from '@/hooks/useAddresses';
import { useVariantsByIds } from '@/hooks/useVariantsByIds';
import { useCartQuote } from '@/hooks/useCartQuote';
import { useShippingOptions } from '@/hooks/useShippingOptions';
import { useLastOrderStore } from '@/stores/lastOrderStore';
import { useCreateCheckoutSession } from '@/hooks/useCheckoutSession';
import { CheckoutView } from './CheckoutView';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock('@/hooks/useAddresses', () => ({ useAddresses: vi.fn() }));
vi.mock('@/hooks/useVariantsByIds', () => ({ useVariantsByIds: vi.fn() }));
vi.mock('@/hooks/useCartQuote', () => ({ useCartQuote: vi.fn(() => ({ data: undefined })) }));
vi.mock('@/hooks/useShippingOptions', () => ({ useShippingOptions: vi.fn() }));
vi.mock('@/hooks/useCheckoutSession', () => ({
  useCreateCheckoutSession: vi.fn(),
  fetchCheckoutStatus: vi.fn(),
}));

async function fillAddressForm() {
  await userEvent.type(screen.getByLabelText('First name'), 'Jane');
  await userEvent.type(screen.getByLabelText('Last name'), 'Doe');
  await userEvent.type(screen.getByLabelText('Email'), 'jane@example.com');
  await userEvent.type(screen.getByLabelText('Phone'), '5551234567');
  await userEvent.type(screen.getByLabelText('Address'), '123 Main St');
  await userEvent.type(screen.getByLabelText('City'), 'Dallas');
  await userEvent.type(screen.getByLabelText('State'), 'TX');
  await userEvent.type(screen.getByLabelText('ZIP'), '75201');
}

async function submitAddress() {
  await fillAddressForm();
  await userEvent.click(screen.getByRole('button', { name: 'Get Shipping Rates' }));
}

const upsOption = { carrierName: 'UPS Ground', priceTotal: 12.5 };

function ratesReady(overrides = {}) {
  return { isPending: false, isSuccess: true, isError: false, data: [upsOption], ...overrides };
}

describe('CheckoutView', () => {
  const mutate = vi.fn();
  const mutateAsync = vi.fn();

  beforeEach(() => {
    useCartStore.getState().clear();
    useLastOrderStore.getState().clear();
    mutate.mockClear();
    mutateAsync.mockReset();
    useCartQuote.mockReturnValue({ data: undefined });
    useAuthStore.setState({ user: null, isLoading: false });
    useAddresses.mockReturnValue({ data: undefined });
    useVariantsByIds.mockReturnValue({ data: [] });
    useShippingOptions.mockReturnValue({
      mutate,
      isPending: false,
      isSuccess: false,
      isError: false,
      data: [],
    });
    useCreateCheckoutSession.mockReturnValue({ mutateAsync, isPending: false });
  });

  it('shows an empty-cart message when there is nothing to check out', () => {
    render(<CheckoutView />);
    expect(screen.getByRole('heading', { name: 'Your cart is empty' })).toBeInTheDocument();
  });

  it('renders order summary lines from the cart and variant data', () => {
    useCartStore.getState().addItem(327, 2);
    useCartStore.getState().addItem(405, 1);
    useVariantsByIds.mockReturnValue({
      data: [
        { id: 327, title: 'Composite Strapping', sku: 'CC40/2', price: 68, palletPrice: null, unit: 'Coils' },
        { id: 405, title: 'Wire Buckle', sku: 'WB-100', price: 5, palletPrice: null, unit: 'Each' },
      ],
    });
    render(<CheckoutView />);
    expect(screen.getByText('Composite Strapping × 2')).toBeInTheDocument();
    expect(screen.getByText('Wire Buckle × 1')).toBeInTheDocument();
    expect(screen.getByText('SKU: CC40/2')).toBeInTheDocument();
    expect(screen.getByText('SKU: WB-100')).toBeInTheDocument();
    expect(screen.getByText('$136.00')).toBeInTheDocument();
    expect(screen.getByText('$5.00')).toBeInTheDocument();
    // Subtotal and Total both show $141.00 here (no shipping selected yet,
    // so total === subtotal) - assert via their row labels instead of the
    // shared value text, which would otherwise match both rows.
    expect(
      screen.getByText('Estimated subtotal').nextElementSibling
    ).toHaveTextContent('$141.00');
    // Nothing is charged yet: the figure is an estimate and says so.
    expect(
      screen.getByText('Estimated total (before shipping)').nextElementSibling
    ).toHaveTextContent('$141.00');
    expect(screen.queryByText(/amount charged at payment/)).not.toBeInTheDocument();
  });

  it('requests shipping options with the entered address on submit', async () => {
    useCartStore.getState().addItem(327, 1);
    render(<CheckoutView />);

    await fillAddressForm();
    await userEvent.click(screen.getByRole('button', { name: 'Get Shipping Rates' }));

    expect(mutate).toHaveBeenCalledWith({
      recipient: {
        AddressLine: ['123 Main St'],
        City: 'Dallas',
        StateProvinceCode: 'TX',
        PostalCode: '75201',
      },
      items: [{ variantId: 327, quantity: 1 }],
    });
  });

  it('shows a message with a way forward when no shipping options come back for the address', async () => {
    useCartStore.getState().addItem(327, 1);
    useShippingOptions.mockReturnValue({
      mutate,
      isPending: false,
      isSuccess: true,
      isError: false,
      data: [],
    });
    render(<CheckoutView />);
    await submitAddress();
    expect(
      screen.getByText(/We couldn't get a shipping rate for this address\./)
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '469-992-2447' })).toHaveAttribute('href', 'tel:+14699922447');
    expect(screen.getByRole('link', { name: 'sales@eskpackaging.com' })).toHaveAttribute('href', 'mailto:sales@eskpackaging.com');
    expect(screen.getByRole('link', { name: 'Request a quote' })).toHaveAttribute('href', '/quote');
  });

  it('starts a checkout session with the address and chosen rate, then reveals payment and shows the charged total', async () => {
    useCartStore.getState().addItem(327, 1);
    useVariantsByIds.mockReturnValue({ data: [{ id: 327, title: 'Composite Strapping', price: 68 }] });
    useShippingOptions.mockReturnValue({
      mutate,
      isPending: false,
      isSuccess: true,
      isError: false,
      data: [{ carrierName: 'UPS Ground', priceTotal: 12.5 }],
    });
    mutateAsync.mockResolvedValue({ paymentIntentId: 'pi_123', clientSecret: 'pi_123_secret', subtotal: 68, discountAmount: 0, shipping: 12.5, total: 80.5 });
    render(<CheckoutView />);

    await fillAddressForm();
    await userEvent.click(screen.getByRole('button', { name: 'Get Shipping Rates' }));
    await userEvent.click(screen.getByRole('radio'));

    expect(mutateAsync).toHaveBeenCalledWith({
      items: [{ variantId: 327, quantity: 1 }],
      shipping: { price: 12.5, carrier: 'UPS Ground' },
      discountCode: undefined,
      billing: {
        firstname: 'Jane', lastname: 'Doe', email: 'jane@example.com', phone: '5551234567',
        firstline: '123 Main St', city: 'Dallas', state: 'TX', zip: '75201',
      },
      recipient: {
        name: 'Jane Doe', address: '123 Main St', firstline: '123 Main St', email: 'jane@example.com',
        phone: '5551234567', city: 'Dallas', state: 'TX', zip: '75201',
      },
      session: undefined,
    });
    expect(await screen.findByText(/Payment is not configured yet/)).toBeInTheDocument();
    expect(screen.getByText('Total').nextElementSibling).toHaveTextContent('$80.50');
    expect(screen.getByText(/amount charged at payment/)).toBeInTheDocument();
    expect(useLastOrderStore.getState().session).toEqual({ paymentIntentId: 'pi_123', clientSecret: 'pi_123_secret' });

    // Picking again replaces the session instead of opening a second one.
    await userEvent.click(screen.getByRole('radio'));
  });

  it("shows the session's own breakdown once it exists, rows adding up to its total", async () => {
    useCartStore.getState().addItem(327, 1);
    useCartStore.getState().applyDiscountCode({ code: 'SAVE10', type: 'percent', value: 10 });
    useVariantsByIds.mockReturnValue({ data: [{ id: 327, title: 'Composite Strapping', price: 1100 }] });
    // The quote on screen differs from what the session ends up charging.
    useCartQuote.mockReturnValue({
      data: {
        lines: [{ variantId: 327, quantity: 1, unitPrice: 1100, lineTotal: 1100 }],
        discountCode: 'SAVE10',
        discountAmount: 100,
        freeShipping: false,
      },
    });
    useShippingOptions.mockReturnValue({ mutate, ...ratesReady() });
    mutateAsync.mockResolvedValue({
      paymentIntentId: 'pi_1', clientSecret: 's',
      subtotal: 989.99, discountAmount: 110.01, shipping: 12.5, total: 1002.49,
    });
    render(<CheckoutView />);

    await submitAddress();
    await userEvent.click(screen.getByRole('radio'));

    expect(await screen.findByText('Total')).toBeInTheDocument();
    const amount = (label) => screen.getByText(label).nextElementSibling.textContent;
    expect(amount('Subtotal')).toBe('$1100.00');
    expect(amount('Discount (SAVE10)')).toBe('-$110.01');
    expect(amount('Shipping')).toBe('$12.50');
    expect(amount('Total')).toBe('$1002.49');
  });

  it('keeps the chosen rate selected when the slower carrier group answers later', async () => {
    useCartStore.getState().addItem(327, 1);
    useShippingOptions.mockReturnValue({ mutate, ...ratesReady({ stillChecking: 'freight carriers' }) });
    mutateAsync.mockResolvedValue({ paymentIntentId: 'pi_1', clientSecret: 's', subtotal: 68, discountAmount: 0, shipping: 12.5, total: 80.5 });
    const { rerender } = render(<CheckoutView />);

    await submitAddress();
    expect(screen.getByText(/Still checking freight carriers/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio'));

    const freightOption = { carrierName: 'Estes', priceTotal: 9 };
    useShippingOptions.mockReturnValue({ mutate, ...ratesReady({ data: [freightOption, upsOption], stillChecking: null }) });
    rerender(<CheckoutView />);

    expect(screen.getByRole('radio', { name: /UPS Ground/ })).toBeChecked();
    expect(screen.getByRole('radio', { name: /Estes/ })).not.toBeChecked();
    expect(screen.queryByText(/Still checking/)).not.toBeInTheDocument();
    expect(mutateAsync).toHaveBeenCalledTimes(1);
  });

  it("shows the session's itemsSubtotal and the discount actually taken from it, rows adding up to its total", async () => {
    // Account price 20% off a $100 list, a 30%-off code on list price wins:
    // the session's discountAmount (30) is not what came off the $80 subtotal.
    useCartStore.getState().addItem(327, 1);
    useCartStore.getState().applyDiscountCode({ code: 'SAVE30', type: 'percent', value: 30 });
    useVariantsByIds.mockReturnValue({ data: [{ id: 327, title: 'Composite Strapping', price: 100 }] });
    useShippingOptions.mockReturnValue({ mutate, ...ratesReady({ data: [{ carrierName: 'UPS Ground', priceTotal: 10 }] }) });
    mutateAsync.mockResolvedValue({
      paymentIntentId: 'pi_1', clientSecret: 's',
      itemsSubtotal: 80, subtotal: 70, discountAmount: 30, shipping: 10, total: 80,
    });
    render(<CheckoutView />);

    await submitAddress();
    await userEvent.click(screen.getByRole('radio'));

    expect(await screen.findByText('Total')).toBeInTheDocument();
    const amount = (label) => screen.getByText(label).nextElementSibling.textContent;
    expect(amount('Subtotal')).toBe('$80.00');
    expect(amount(/^Discount/)).toBe('-$10.00');
    expect(amount('Shipping')).toBe('$10.00');
    expect(amount('Total')).toBe('$80.00');
  });

  it('hides the discount row when the session took nothing off its itemsSubtotal', async () => {
    useCartStore.getState().addItem(327, 1);
    useShippingOptions.mockReturnValue({ mutate, ...ratesReady() });
    mutateAsync.mockResolvedValue({
      paymentIntentId: 'pi_1', clientSecret: 's',
      itemsSubtotal: 68, subtotal: 68, discountAmount: 0, shipping: 12.5, total: 80.5,
    });
    render(<CheckoutView />);

    await submitAddress();
    await userEvent.click(screen.getByRole('radio'));

    expect(await screen.findByText('Total')).toBeInTheDocument();
    expect(screen.getByText('Subtotal').nextElementSibling).toHaveTextContent('$68.00');
    expect(screen.queryByText(/^Discount/)).not.toBeInTheDocument();
  });

  it('shows the reason when the API refuses to start the payment', async () => {
    useCartStore.getState().addItem(327, 1);
    useShippingOptions.mockReturnValue({
      mutate, isPending: false, isSuccess: true, isError: false,
      data: [{ carrierName: 'UPS Ground', priceTotal: 12.5 }],
    });
    mutateAsync.mockRejectedValue({ response: { data: { message: 'Only 0 of CC40 left in stock.' } } });
    render(<CheckoutView />);

    await fillAddressForm();
    await userEvent.click(screen.getByRole('button', { name: 'Get Shipping Rates' }));
    await userEvent.click(screen.getByRole('radio'));

    expect(await screen.findByText('Only 0 of CC40 left in stock.')).toBeInTheDocument();
  });

  it('sends the shopper back to the cart instead of the form when an item cannot be bought', () => {
    useCartStore.getState().addItem(327, 1);
    useVariantsByIds.mockReturnValue({
      data: [{ id: 327, title: 'Composite Strapping', price: 68, minQuantity: 5, available: true }],
    });
    render(<CheckoutView />);

    expect(screen.getByRole('heading', { name: 'Some items in your cart need attention' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Review your cart' })).toHaveAttribute('href', '/cart');
    expect(screen.queryByLabelText('First name')).not.toBeInTheDocument();
  });

  it('leaves the form blank for a guest (not logged in)', () => {
    useCartStore.getState().addItem(327, 1);
    render(<CheckoutView />);
    expect(screen.getByLabelText('First name')).toHaveValue('');
    expect(useAddresses).toHaveBeenCalledWith({ enabled: false });
  });

  it("prefills name/email from the logged-in user and the most recently saved address", () => {
    useCartStore.getState().addItem(327, 1);
    useAuthStore.setState({
      user: { id: 1, name: 'Jane', surname: 'Doe', email: 'jane@example.com' },
      isLoading: false,
    });
    useAddresses.mockReturnValue({
      data: [
        { id: 2, title: 'Office', firstline: '2 Office Pkwy', city: 'Garland', state: 'TX', zip: '75042', phone: '5559876543' },
        { id: 1, title: 'Warehouse', firstline: '1 Dock Rd', city: 'Dallas', state: 'TX', zip: '75201', phone: '5551234567' },
      ],
    });
    render(<CheckoutView />);

    expect(screen.getByLabelText('First name')).toHaveValue('Jane');
    expect(screen.getByLabelText('Email')).toHaveValue('jane@example.com');
    // addresses[0] is the most recently added (useAddresses/getShippingprofiles
    // now returns newest-first - Task 9) - its fields prefill, not any other entry's.
    expect(screen.getByLabelText('Address')).toHaveValue('2 Office Pkwy');
    expect(useAddresses).toHaveBeenCalledWith({ enabled: true });
  });

  it('does not crash prefilling for a logged-in user with zero saved addresses', () => {
    useCartStore.getState().addItem(327, 1);
    useAuthStore.setState({ user: { id: 1, name: 'Jane', surname: 'Doe', email: 'jane@example.com' }, isLoading: false });
    useAddresses.mockReturnValue({ data: [] });
    render(<CheckoutView />);
    expect(screen.getByLabelText('First name')).toHaveValue('Jane');
    expect(screen.getByLabelText('Address')).toHaveValue('');
  });

  it('switching the saved-address selector updates the prefilled fields to match the newly selected address', async () => {
    useCartStore.getState().addItem(327, 1);
    useAuthStore.setState({ user: { id: 1, name: 'Jane', surname: 'Doe', email: 'jane@example.com' }, isLoading: false });
    useAddresses.mockReturnValue({
      data: [
        { id: 2, title: 'Office', firstline: '2 Office Pkwy', city: 'Garland', state: 'TX', zip: '75042', phone: '5559876543' },
        { id: 1, title: 'Warehouse', firstline: '1 Dock Rd', city: 'Dallas', state: 'TX', zip: '75201', phone: '5551234567' },
      ],
    });
    render(<CheckoutView />);

    expect(screen.getByLabelText('Address')).toHaveValue('2 Office Pkwy');

    await userEvent.selectOptions(screen.getByLabelText('Saved address'), '1');

    expect(screen.getByLabelText('Address')).toHaveValue('1 Dock Rd');
    expect(screen.getByLabelText('City')).toHaveValue('Dallas');
  });

  it("keeps the shopper's selected address after an unrelated re-render (e.g. a background addresses refetch), instead of silently reverting to the newest address", async () => {
    useCartStore.getState().addItem(327, 1);
    useAuthStore.setState({ user: { id: 1, name: 'Jane', surname: 'Doe', email: 'jane@example.com' }, isLoading: false });
    const addressesV1 = [
      { id: 2, title: 'Office', firstline: '2 Office Pkwy', city: 'Garland', state: 'TX', zip: '75042', phone: '5559876543' },
      { id: 1, title: 'Warehouse', firstline: '1 Dock Rd', city: 'Dallas', state: 'TX', zip: '75201', phone: '5551234567' },
    ];
    useAddresses.mockReturnValue({ data: addressesV1 });
    const { rerender } = render(<CheckoutView />);

    await userEvent.selectOptions(screen.getByLabelText('Saved address'), '1');
    expect(screen.getByLabelText('Address')).toHaveValue('1 Dock Rd');

    // Simulate a background refetch: same rows, but a NEW array reference -
    // exactly what React Query produces on a refetch even when the server
    // returns identical data (refetchOnReconnect defaults to true, and
    // app/providers.js only disables refetchOnWindowFocus, not this one).
    useAddresses.mockReturnValue({ data: addressesV1.map((a) => ({ ...a })) });
    rerender(<CheckoutView />);

    expect(screen.getByLabelText('Address')).toHaveValue('1 Dock Rd');
  });

  it('shows a skeleton instead of a $0.00 summary while the cart lines load', () => {
    useCartStore.getState().addItem(327, 1);
    useVariantsByIds.mockReturnValue({ data: undefined, isLoading: true });
    render(<CheckoutView />);
    expect(screen.queryByText('$0.00')).not.toBeInTheDocument();
    expect(screen.queryByText('Order Summary')).not.toBeInTheDocument();
  });

  it('sends the apartment/suite line with the rates request and the checkout session', async () => {
    useCartStore.getState().addItem(327, 1);
    useShippingOptions.mockReturnValue({ mutate, ...ratesReady() });
    mutateAsync.mockResolvedValue({ paymentIntentId: 'pi_1', clientSecret: 's', subtotal: 68, discountAmount: 0, shipping: 12.5, total: 80.5 });
    render(<CheckoutView />);

    await userEvent.type(screen.getByLabelText('Apt, suite, unit, company (optional)'), 'Suite 4');
    await submitAddress();
    await userEvent.click(screen.getByRole('radio'));

    expect(mutate.mock.calls[0][0].recipient.AddressLine).toEqual(['123 Main St', 'Suite 4']);
    const sent = mutateAsync.mock.calls[0][0];
    expect(sent.billing.secondline).toBe('Suite 4');
    expect(sent.recipient.secondline).toBe('Suite 4');
  });

  it('hands the session of a previous visit to the API so its reserved stock is replaced', async () => {
    useCartStore.getState().addItem(327, 1);
    useLastOrderStore.getState().setSession({ paymentIntentId: 'pi_old', clientSecret: 'old_secret' });
    useShippingOptions.mockReturnValue({ mutate, ...ratesReady() });
    mutateAsync.mockResolvedValue({ paymentIntentId: 'pi_new', clientSecret: 'new_secret', subtotal: 68, discountAmount: 0, shipping: 12.5, total: 80.5 });
    render(<CheckoutView />);

    await submitAddress();
    await userEvent.click(screen.getByRole('radio'));

    expect(mutateAsync).toHaveBeenCalledTimes(1);
    expect(mutateAsync.mock.calls[0][0].session).toEqual({ paymentIntentId: 'pi_old', clientSecret: 'old_secret' });
    expect(useLastOrderStore.getState().session).toEqual({ paymentIntentId: 'pi_new', clientSecret: 'new_secret' });
  });

  it('starts a fresh session when the stored one turns out to be a paid order (409)', async () => {
    useCartStore.getState().addItem(327, 1);
    useLastOrderStore.getState().setSession({ paymentIntentId: 'pi_paid', clientSecret: 'paid_secret' });
    useShippingOptions.mockReturnValue({ mutate, ...ratesReady() });
    mutateAsync
      .mockRejectedValueOnce({ response: { status: 409, data: { message: 'This order has already been paid.' } } })
      .mockResolvedValueOnce({ paymentIntentId: 'pi_new', clientSecret: 'new_secret', subtotal: 68, discountAmount: 0, shipping: 12.5, total: 80.5 });
    render(<CheckoutView />);

    await submitAddress();
    await userEvent.click(screen.getByRole('radio'));

    expect(mutateAsync).toHaveBeenCalledTimes(2);
    expect(mutateAsync.mock.calls[1][0].session).toBeUndefined();
    expect(screen.queryByText('This order has already been paid.')).not.toBeInTheDocument();
    expect(await screen.findByText('Total')).toBeInTheDocument();
    expect(useLastOrderStore.getState().session).toEqual({ paymentIntentId: 'pi_new', clientSecret: 'new_secret' });
  });

  it('drops the rates and the payment step when the cart changes after rates were fetched', async () => {
    useCartStore.getState().addItem(327, 1);
    useShippingOptions.mockReturnValue({ mutate, ...ratesReady() });
    mutateAsync.mockResolvedValue({ paymentIntentId: 'pi_1', clientSecret: 's', subtotal: 68, discountAmount: 0, shipping: 12.5, total: 80.5 });
    render(<CheckoutView />);

    await submitAddress();
    await userEvent.click(screen.getByRole('radio'));
    expect(await screen.findByText(/Payment is not configured yet/)).toBeInTheDocument();

    // What the header cart drawer does.
    act(() => useCartStore.getState().updateQuantity(327, 3));

    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(screen.queryByText(/Payment is not configured yet/)).not.toBeInTheDocument();
    expect(screen.queryByText('Total')).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Your cart changed. Please get shipping rates again.');
  });

  it('drops the rates when the discount code changes after rates were fetched', async () => {
    useCartStore.getState().addItem(327, 1);
    useShippingOptions.mockReturnValue({ mutate, ...ratesReady() });
    render(<CheckoutView />);

    await submitAddress();
    expect(screen.getByRole('radio')).toBeInTheDocument();

    act(() => useCartStore.getState().applyDiscountCode({ code: 'SAVE10' }));

    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
  });

  it('drops the rates and the payment step when the address is edited after rates were fetched', async () => {
    useCartStore.getState().addItem(327, 1);
    useShippingOptions.mockReturnValue({ mutate, ...ratesReady() });
    mutateAsync.mockResolvedValue({ paymentIntentId: 'pi_1', clientSecret: 's', subtotal: 68, discountAmount: 0, shipping: 12.5, total: 80.5 });
    render(<CheckoutView />);

    await submitAddress();
    await userEvent.click(screen.getByRole('radio'));
    expect(await screen.findByText(/Payment is not configured yet/)).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText('ZIP'), '9');

    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(screen.queryByText(/Payment is not configured yet/)).not.toBeInTheDocument();
  });

  it('locks the shipping choice while a checkout session is being created', async () => {
    useCartStore.getState().addItem(327, 1);
    useShippingOptions.mockReturnValue({
      mutate,
      ...ratesReady({ data: [upsOption, { carrierName: 'Estes', priceTotal: 30 }] }),
    });
    useCreateCheckoutSession.mockReturnValue({ mutateAsync, isPending: true });
    render(<CheckoutView />);

    await submitAddress();

    screen.getAllByRole('radio').forEach((radio) => expect(radio).toBeDisabled());
  });

  it('offers free standard shipping when the order ships free and no carrier answered', async () => {
    useCartStore.getState().addItem(327, 1);
    useCartQuote.mockReturnValue({
      data: {
        lines: [{ variantId: 327, quantity: 1, unitPrice: 1200, lineTotal: 1200 }],
        discountAmount: 0,
        freeShipping: true,
      },
    });
    useVariantsByIds.mockReturnValue({ data: [{ id: 327, title: 'Composite Strapping', price: 1200 }] });
    useShippingOptions.mockReturnValue({
      mutate, isPending: false, isSuccess: false, isError: true, data: [], error: new Error('timeout'),
    });
    mutateAsync.mockResolvedValue({ paymentIntentId: 'pi_1', clientSecret: 's', subtotal: 1200, discountAmount: 0, shipping: 0, total: 1200 });
    render(<CheckoutView />);

    await submitAddress();
    expect(screen.queryByText(/couldn't get shipping rates/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: 'Standard shipping — Free' }));

    expect(mutateAsync.mock.calls[0][0].shipping).toEqual({ price: 0, carrier: 'Standard Shipping' });
  });

  it('points to the quote page when the carriers fail for an order that pays shipping', async () => {
    useCartStore.getState().addItem(327, 1);
    useShippingOptions.mockReturnValue({
      mutate, isPending: false, isSuccess: false, isError: true, data: [], error: new Error('timeout'),
    });
    render(<CheckoutView />);

    await submitAddress();

    expect(screen.getByRole('alert')).toHaveTextContent("We couldn't get shipping rates for that address.");
    expect(screen.getByRole('link', { name: 'Request a quote' })).toHaveAttribute('href', '/quote');
    expect(screen.getByRole('link', { name: '469-992-2447' })).toHaveAttribute('href', 'tel:+14699922447');
    expect(screen.getByRole('link', { name: 'sales@eskpackaging.com' })).toHaveAttribute('href', 'mailto:sales@eskpackaging.com');
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
  });

  it('fetches the rates again by itself when the API says the shipping quote expired', async () => {
    useCartStore.getState().addItem(327, 1);
    useShippingOptions.mockReturnValue({ mutate, ...ratesReady() });
    mutateAsync.mockRejectedValue({
      response: { status: 400, data: { message: 'Shipping quote expired or invalid. Please select a shipping option again.' } },
    });
    render(<CheckoutView />);

    await submitAddress();
    await userEvent.click(screen.getByRole('radio'));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Your rates expired — we refreshed them. Please choose a shipping option again.'
    );
    expect(mutate).toHaveBeenCalledTimes(2);
    expect(mutate.mock.calls[1][0]).toEqual(mutate.mock.calls[0][0]);
    expect(screen.getByRole('radio')).not.toBeChecked();
  });
});
