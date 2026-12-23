'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useCartStore } from '@/stores/cartStore';
import { useAuthStore } from '@/stores/authStore';
import { useAddresses } from '@/hooks/useAddresses';
import { useLastOrderStore } from '@/stores/lastOrderStore';
import { useVariantsByIds } from '@/hooks/useVariantsByIds';
import { useCartQuote } from '@/hooks/useCartQuote';
import { priceCart, cartSignature } from '@/lib/cartPricing';
import { useShippingOptions } from '@/hooks/useShippingOptions';
import { useCreateCheckoutSession, fetchCheckoutStatus } from '@/hooks/useCheckoutSession';
import { ShoppingBag } from 'lucide-react';
import { AddressForm } from './AddressForm';
import { PaymentSection } from './PaymentSection';
import { CheckoutStep } from './CheckoutStep';
import { CONTACT } from '@/components/info/QuoteView';

// What the API stores as the carrier of an order that ships free without a
// carrier quote - offered when no carrier answered for such an order.
const FREE_STANDARD_SHIPPING = {
  carrierName: 'Standard Shipping',
  priceTotal: 0,
  label: 'Standard shipping — Free',
};

// The quote's estimate until the checkout session exists, then exactly what
// the API will charge. The session's `subtotal` is after the discount; the
// discount row is what came off its `itemsSubtotal`, so the rows sum to its
// total. An older API without `itemsSubtotal`: add the discount back instead.
function summaryRows(pricing, shippingPrice, charged) {
  if (!charged) {
    return {
      subtotal: pricing.itemsSubtotal,
      discountAmount: pricing.discountAmount,
      shipping: pricing.freeShipping ? 0 : shippingPrice,
      total: pricing.subtotal,
    };
  }
  const cents = (value) => Math.round(Number(value) * 100);
  const itemsCents =
    charged.itemsSubtotal != null
      ? cents(charged.itemsSubtotal)
      : cents(charged.subtotal) + cents(charged.discountAmount);
  return {
    subtotal: itemsCents / 100,
    discountAmount: (itemsCents - cents(charged.subtotal)) / 100,
    shipping: Number(charged.shipping),
    total: Number(charged.total),
  };
}

// charged: the current checkout session (POST /checkout/sessions answer), or null.
function OrderSummary({ pricing, shippingPrice, charged, isLoading }) {
  const lines = pricing.lines;
  const rows = summaryRows(pricing, shippingPrice, charged);

  if (isLoading) {
    return <div className="h-48 animate-pulse rounded-lg bg-button-secondary-bg" />;
  }

  return (
    <div className="overflow-hidden rounded-lg border border-border">
      <div aria-hidden="true" className="h-1 bg-accent" />
      <div className="p-6">
      <h2 className="text-sm font-bold uppercase tracking-wide text-text-primary">
        Order Summary
      </h2>
      <ul className="mt-4 space-y-2">
        {lines.map((line) => (
          <li
            key={line.id}
            className="flex justify-between gap-4 text-sm"
          >
            <span className="text-text-muted">
              {line.title} × {line.quantity}
              {line.sku && (
                <span className="block text-xs text-text-muted/70">SKU: {line.sku}</span>
              )}
            </span>
            <span className="shrink-0 text-text-primary">
              {line.lineTotal != null ? `$${line.lineTotal.toFixed(2)}` : '—'}
            </span>
          </li>
        ))}
      </ul>
      <div aria-live="polite" className="mt-4 space-y-1 border-t border-border pt-4 text-sm">
        <div className="flex justify-between">
          <span className="text-text-muted">
            {pricing.isQuoted || charged != null ? 'Subtotal' : 'Estimated subtotal'}
          </span>
          <span className="text-text-primary">${rows.subtotal.toFixed(2)}</span>
        </div>
        {rows.discountAmount > 0 && (
          <div className="flex justify-between text-green-700">
            <span>Discount{pricing.discountCode ? ` (${pricing.discountCode})` : ''}</span>
            <span>-${rows.discountAmount.toFixed(2)}</span>
          </div>
        )}
        <div className="flex justify-between">
          <span className="text-text-muted">Shipping</span>
          <span className="text-text-primary">
            {rows.shipping === 0
              ? 'Free'
              : rows.shipping != null
                ? `$${rows.shipping.toFixed(2)}`
                : 'Select a rate'}
          </span>
        </div>
        <div className="flex justify-between pt-2 text-base font-bold">
          <span className="text-text-primary">
            {charged != null ? 'Total' : 'Estimated total (before shipping)'}
          </span>
          <span className="text-text-primary">${rows.total.toFixed(2)}</span>
        </div>
      </div>
      {charged != null && (
        <p className="mt-3 text-xs text-text-muted">
          The total shown is the amount charged at payment.
        </p>
      )}
      </div>
    </div>
  );
}

export function CheckoutView() {
  const router = useRouter();
  const cartItems = useCartStore((state) => state.items);
  const clearCart = useCartStore((state) => state.clear);
  const setLastSession = useLastOrderStore((state) => state.setSession);
  const clearLastSession = useLastOrderStore((state) => state.clear);
  const user = useAuthStore((state) => state.user);
  const discountCode = useCartStore((state) => state.discountCode);

  const { data: lines, isLoading: isLoadingLines } = useVariantsByIds(
    cartItems.map((item) => item.variantId)
  );
  // Server-computed prices (quantity tiers, account prices, discount code,
  // free-shipping threshold) - the same math the payment is created with.
  const { data: quote } = useCartQuote(cartItems, discountCode?.code);
  const { data: addresses } = useAddresses({ enabled: Boolean(user) });
  const shippingMutation = useShippingOptions();
  const sessionMutation = useCreateCheckoutSession();

  // The address the rates on screen were fetched for; null as soon as the
  // form, the cart or the discount code no longer match them.
  const [address, setAddress] = useState(null);
  const [ratesSignature, setRatesSignature] = useState(null);
  const [selectedOption, setSelectedOption] = useState(null);
  // The API's answer to POST /checkout/sessions for the current choices:
  // { paymentIntentId, clientSecret, ...totals }. Kept after it goes stale
  // (address or rate changed) so the next request can replace it.
  // `option` and `address` are what it was created for: it is only current
  // (payable) while both are still the ones on screen.
  const [session, setSession] = useState(null);
  const [isFinishing, setIsFinishing] = useState(false);
  const [orderError, setOrderError] = useState(null);
  // null until the shopper explicitly picks one - selectedAddress below
  // falls back to the newest saved address in that case, same default as
  // before. Kept here, not inside AddressForm, so a re-render that changes
  // `addresses`' own reference (a background refetch returning the same
  // rows, say - React Query does this on reconnect) re-derives from
  // whichever address the shopper actually selected, instead of losing
  // that selection and silently reverting to the newest one.
  const [selectedAddressId, setSelectedAddressId] = useState(null);

  const selectedAddress = useMemo(() => {
    if (!addresses || addresses.length === 0) return null;
    if (selectedAddressId != null) {
      return addresses.find((candidate) => candidate.id === selectedAddressId) ?? addresses[0];
    }
    return addresses[0];
  }, [addresses, selectedAddressId]);

  // Stable by reference unless user/selectedAddress actually change -
  // AddressForm re-seeds the form whenever this object's reference
  // changes, so an unmemoized object literal here would wipe the
  // shopper's in-progress edits on every unrelated CheckoutView
  // re-render (selecting a shipping option, say).
  const defaultValues = useMemo(() => {
    if (!user) return undefined;
    return {
      firstName: user.name ?? '',
      lastName: user.surname ?? '',
      email: user.email ?? '',
      phone: selectedAddress?.phone ?? '',
      addressLine: selectedAddress?.firstline ?? '',
      addressLine2: selectedAddress?.secondline ?? '',
      city: selectedAddress?.city ?? '',
      state: selectedAddress?.state ?? '',
      postalCode: selectedAddress?.zip ?? '',
    };
  }, [user, selectedAddress]);

  if (cartItems.length === 0) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-24 text-center">
        <ShoppingBag aria-hidden="true" className="mx-auto h-10 w-10 text-accent" />
        <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-text-primary">
          Your cart is empty
        </h1>
        <Link
          href="/search"
          className="mt-4 inline-block text-sm font-semibold text-primary hover:text-primary-hover"
        >
          Browse products
        </Link>
      </main>
    );
  }

  const pricing = priceCart(cartItems, lines, quote);

  // The API refuses to start a payment for such a cart; send the shopper
  // back to fix it rather than let them fill in the whole form first.
  if (pricing.isBlocked) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-24 text-center">
        <h1 className="text-2xl font-extrabold tracking-tight text-text-primary">
          Some items in your cart need attention
        </h1>
        <p className="mt-2 text-text-muted">
          An item is unavailable, below its minimum order quantity, or over what is left in stock.
        </p>
        <Link
          href="/cart"
          className="mt-4 inline-block text-sm font-semibold text-primary hover:text-primary-hover"
        >
          Review your cart
        </Link>
      </main>
    );
  }

  // The header cart drawer works on this page too: once the cart or the
  // discount code differs from what the rates were fetched for, they (and
  // any payment started with them) belong to another order.
  const signature = cartSignature(cartItems, discountCode);
  if (address && ratesSignature !== signature) {
    resetRates();
    setOrderError('Your cart changed. Please get shipping rates again.');
  }

  // Carriers failing or quoting nothing must not block an order that ships free anyway.
  const ratesSettled =
    shippingMutation.isError || (shippingMutation.isSuccess && !shippingMutation.stillChecking);
  const options =
    pricing.freeShipping && ratesSettled && shippingMutation.data.length === 0
      ? [FREE_STANDARD_SHIPPING]
      : shippingMutation.data;

  const isSessionCurrent =
    selectedOption != null && session?.option === selectedOption && session.address === address;
  // Carriers disagree on types (UPS sends prices as strings) - always a number here.
  const selectedShippingPrice =
    selectedOption?.priceTotal != null ? Number(selectedOption.priceTotal) : null;

  function billingPayload() {
    return {
      firstname: address.firstName,
      lastname: address.lastName,
      email: address.email,
      phone: address.phone,
      firstline: address.addressLine,
      secondline: address.addressLine2 || undefined,
      city: address.city,
      state: address.state.toUpperCase(),
      zip: address.postalCode,
    };
  }

  function recipientPayload() {
    return {
      name: `${address.firstName} ${address.lastName}`,
      address: address.addressLine,
      firstline: address.addressLine,
      secondline: address.addressLine2 || undefined,
      email: address.email,
      phone: address.phone,
      city: address.city,
      state: address.state.toUpperCase(),
      zip: address.postalCode,
    };
  }

  // The rates on screen (and anything chosen from them) are no longer for
  // what the shopper has entered: they must be fetched again.
  function resetRates() {
    setAddress(null);
    setSelectedOption(null);
  }

  function fetchRates(values) {
    shippingMutation.mutate({
      recipient: {
        AddressLine: [values.addressLine, values.addressLine2].filter(Boolean),
        City: values.city,
        StateProvinceCode: values.state.toUpperCase(),
        PostalCode: values.postalCode,
      },
      items: cartItems,
    });
  }

  async function handleAddressSubmit(values) {
    setAddress(values);
    setRatesSignature(signature);
    setSelectedOption(null);
    setOrderError(null);
    fetchRates(values);
  }

  // The payment, or the carrier quote behind it, expired before it was paid
  // (the API drops both after a while): start again from fresh rates.
  function refreshExpiredRates() {
    setSelectedOption(null);
    setSession(null);
    fetchRates(address);
    setOrderError(
      'Your rates expired — we refreshed them. Please choose a shipping option again.'
    );
  }

  async function handleSelectShipping(option) {
    setSelectedOption(option);
    setOrderError(null);
    // After a refresh or a return visit the previous visit's order may still
    // hold its stock: hand it to the API so it is replaced, not added to.
    const stored = session ? null : useLastOrderStore.getState().session;
    const start = (previous) =>
      sessionMutation.mutateAsync({
        items: cartItems,
        shipping: { price: option.priceTotal, carrier: option.carrierName },
        discountCode: discountCode?.code,
        billing: billingPayload(),
        recipient: recipientPayload(),
        session: previous
          ? { paymentIntentId: previous.paymentIntentId, clientSecret: previous.clientSecret }
          : undefined,
      });
    try {
      let result;
      try {
        result = await start(session ?? stored);
      } catch (error) {
        // 409: the stored session is an order already paid for, not a reservation.
        if (!stored || error?.response?.status !== 409) throw error;
        clearLastSession();
        result = await start(null);
      }
      setSession({ ...result, option, address });
      // Saved before paying: the confirmation page needs it even if the
      // payment sends the shopper off-site and back.
      setLastSession({ paymentIntentId: result.paymentIntentId, clientSecret: result.clientSecret });
    } catch (error) {
      const message = error?.response?.data?.message;
      if (error?.response?.status === 400 && message?.startsWith('Shipping quote expired')) {
        refreshExpiredRates();
        return;
      }
      // e.g. an item sold out meanwhile.
      setSelectedOption((current) => (current === option ? null : current));
      setOrderError(message ?? "We couldn't start the payment. Please try again.");
    }
  }

  // The card is charged and the API finishes the order by itself (Stripe
  // tells it directly), so nothing here can lose the order. Asking for the
  // status just gets the order number for the address bar.
  async function handlePaymentConfirmed() {
    setIsFinishing(true);
    let orderNumber = 'processing';
    try {
      const status = await fetchCheckoutStatus(session);
      if (status.orderNumber) orderNumber = status.orderNumber;
    } catch {
      // The confirmation page keeps asking.
    }
    clearCart();
    router.push(`/order-confirmation/${orderNumber}`);
  }

  const quoteLink = (
    <Link href="/quote" className="font-semibold underline">
      Request a quote
    </Link>
  );

  const contactUs = (
    <>
      call{' '}
      <a href={CONTACT.phone.href} className="font-semibold underline">
        {CONTACT.phone.label}
      </a>{' '}
      or email{' '}
      <a href={CONTACT.email.href} className="font-semibold underline">
        {CONTACT.email.label}
      </a>
    </>
  );

  return (
    <main className="mx-auto max-w-5xl px-6 py-16">
      <p className="text-xs font-bold uppercase tracking-[0.3em] text-accent">
        Almost There
      </p>
      <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-text-primary md:text-4xl">
        Checkout
      </h1>

      <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
        <div className="space-y-8">
          <CheckoutStep number="1" title="Shipping Address">
            <AddressForm
              onSubmit={handleAddressSubmit}
              onChange={resetRates}
              isSubmitting={shippingMutation.isPending}
              defaultValues={defaultValues}
              addresses={addresses ?? []}
              selectedAddressId={selectedAddress?.id ?? null}
              onSelectAddress={setSelectedAddressId}
            />
          </CheckoutStep>

          {address && shippingMutation.isPending && (
            <div
              role="status"
              className="flex items-start gap-3 rounded-md border border-border bg-accent-tint p-4"
            >
              <span
                aria-hidden="true"
                className="mt-0.5 h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-accent border-t-transparent"
              />
              <div className="text-sm">
                <p className="font-semibold text-text-primary">
                  Finding the best shipping rates for your order…
                </p>
                <p className="mt-1 text-text-muted">
                  We&apos;re checking live prices from UPS and our freight carriers. Each rate
                  appears as soon as it arrives; the full list can take up to 30 seconds.
                </p>
              </div>
            </div>
          )}

          {address && (shippingMutation.isSuccess || options.length > 0) && (
            <CheckoutStep number="2" title="Shipping Options">
              <div className="space-y-2">
                {options.length === 0 && !shippingMutation.stillChecking ? (
                  <p className="text-sm text-text-muted">
                    We couldn&apos;t get a shipping rate for this address. {quoteLink}, or{' '}
                    {contactUs}, and we&apos;ll arrange shipping for you.
                  </p>
                ) : (
                  options.map((option, index) => (
                    <label
                      key={`${option.carrierName}-${index}`}
                      className="flex items-center justify-between rounded-md border border-border p-3 text-sm transition-colors has-[:checked]:border-primary"
                    >
                      <span className="flex items-center gap-3">
                        <input
                          type="radio"
                          name="shipping-option"
                          checked={selectedOption === option}
                          onChange={() => handleSelectShipping(option)}
                          // One payment at a time: a second click would start a second order.
                          disabled={sessionMutation.isPending}
                          className="h-4 w-4 accent-accent"
                        />
                        {option.label ?? option.carrierName}
                      </span>
                      {!option.label && (
                        <span className="font-semibold text-text-primary">
                          {pricing.freeShipping
                            ? 'Free'
                            : option.priceTotal != null
                              ? `$${Number(option.priceTotal).toFixed(2)}`
                              : '—'}
                        </span>
                      )}
                    </label>
                  ))
                )}
                {shippingMutation.stillChecking && (
                  <p role="status" className="flex items-center gap-2 pt-1 text-sm text-text-muted">
                    <span
                      aria-hidden="true"
                      className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-accent border-t-transparent"
                    />
                    Still checking {shippingMutation.stillChecking} — more options may appear.
                  </p>
                )}
              </div>
            </CheckoutStep>
          )}

          {address && shippingMutation.isError && options.length === 0 && (
            <p role="alert" className="text-sm text-red-600">
              {shippingMutation.error?.response?.status === 400 &&
              typeof shippingMutation.error.response.data?.error === 'string'
                ? shippingMutation.error.response.data.error
                : "We couldn't get shipping rates for that address. Please check it and try again."}{' '}
              Still stuck? {quoteLink}, or {contactUs}, and we&apos;ll arrange shipping for you.
            </p>
          )}

          {selectedOption && (
            <CheckoutStep number="3" title="Payment">
              <PaymentSection
                clientSecret={isSessionCurrent ? session.clientSecret : null}
                onConfirmed={handlePaymentConfirmed}
                onExpired={refreshExpiredRates}
                isPlacingOrder={isFinishing}
              />
            </CheckoutStep>
          )}

          {/* Outside the payment step: a refused payment start hides that step. */}
          {orderError && (
            <p role="alert" className="text-sm text-red-600">{orderError}</p>
          )}
        </div>

        <div>
          <OrderSummary
            pricing={pricing}
            shippingPrice={selectedShippingPrice}
            charged={isSessionCurrent ? session : null}
            isLoading={isLoadingLines}
          />
        </div>
      </div>
    </main>
  );
}
