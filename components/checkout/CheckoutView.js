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
import { priceCart } from '@/lib/cartPricing';
import { useShippingOptions } from '@/hooks/useShippingOptions';
import { useCreatePaymentIntent } from '@/hooks/useCreatePaymentIntent';
import { useCreateOrder } from '@/hooks/useCreateOrder';
import { ShoppingBag } from 'lucide-react';
import { AddressForm } from './AddressForm';
import { PaymentSection } from './PaymentSection';
import { CheckoutStep } from './CheckoutStep';

function OrderSummary({ pricing, shippingPrice }) {
  const lines = pricing.lines;
  const shipping = pricing.freeShipping ? 0 : (shippingPrice ?? 0);
  const total = pricing.subtotal + shipping;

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
            key={`${line.id}-${line.isPallet}`}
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
      <div className="mt-4 space-y-1 border-t border-border pt-4 text-sm">
        <div className="flex justify-between">
          <span className="text-text-muted">Subtotal</span>
          <span className="text-text-primary">${pricing.itemsSubtotal.toFixed(2)}</span>
        </div>
        {pricing.discountAmount > 0 && (
          <div className="flex justify-between text-green-700">
            <span>Discount{pricing.discountCode ? ` (${pricing.discountCode})` : ''}</span>
            <span>-${pricing.discountAmount.toFixed(2)}</span>
          </div>
        )}
        <div className="flex justify-between">
          <span className="text-text-muted">Shipping</span>
          <span className="text-text-primary">
            {pricing.freeShipping
              ? 'Free'
              : shippingPrice != null
                ? `$${shippingPrice.toFixed(2)}`
                : 'Select a rate'}
          </span>
        </div>
        <div className="flex justify-between pt-2 text-base font-bold">
          <span className="text-text-primary">Total</span>
          <span className="text-text-primary">${total.toFixed(2)}</span>
        </div>
      </div>
      <p className="mt-3 text-xs text-text-muted">
        The total shown is the amount charged at payment.
      </p>
      </div>
    </div>
  );
}

export function CheckoutView() {
  const router = useRouter();
  const cartItems = useCartStore((state) => state.items);
  const clearCart = useCartStore((state) => state.clear);
  const setLastOrder = useLastOrderStore((state) => state.setLastOrder);
  const user = useAuthStore((state) => state.user);
  const discountCode = useCartStore((state) => state.discountCode);

  const { data: lines } = useVariantsByIds(cartItems.map((item) => item.variantId));
  // Server-computed prices (quantity tiers, account prices, discount code,
  // free-shipping threshold) - the same math the payment is created with.
  const { data: quote } = useCartQuote(cartItems, discountCode?.code);
  const { data: addresses } = useAddresses({ enabled: Boolean(user) });
  const shippingMutation = useShippingOptions();
  const paymentIntentMutation = useCreatePaymentIntent();
  const orderMutation = useCreateOrder();

  const [address, setAddress] = useState(null);
  const [selectedOption, setSelectedOption] = useState(null);
  const [clientSecret, setClientSecret] = useState(null);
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
  const cartLines = pricing.lines;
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
      email: address.email,
      phone: address.phone,
      city: address.city,
      state: address.state.toUpperCase(),
      zip: address.postalCode,
    };
  }

  async function handleAddressSubmit(values) {
    setAddress(values);
    setSelectedOption(null);
    setClientSecret(null);
    shippingMutation.mutate({
      recipient: {
        AddressLine: [values.addressLine],
        City: values.city,
        StateProvinceCode: values.state.toUpperCase(),
        PostalCode: values.postalCode,
      },
      items: cartItems,
    });
  }

  async function handleSelectShipping(option) {
    setSelectedOption(option);
    setClientSecret(null);
    setOrderError(null);
    try {
      const result = await paymentIntentMutation.mutateAsync({
        items: cartItems,
        shipping: { price: option.priceTotal, carrier: option.carrierName },
        discountCode: discountCode?.code,
        // Sent so the API can still create the order if this tab closes
        // between the card being charged and the order request below.
        ...(address ? { billing: billingPayload(), recipient: recipientPayload() } : {}),
      });
      setClientSecret(result.clientSecret);
    } catch (error) {
      // e.g. the shipping quote expired while the page sat open.
      setSelectedOption(null);
      setOrderError(
        error?.response?.data?.message ?? "We couldn't start the payment. Please try again."
      );
    }
  }

  async function handlePaymentConfirmed(paymentIntent) {
    setOrderError(null);
    // POST /orders expects a shape distinct from the shipping-options call
    // above: items key off `id` (not `variantId`) and carry a
    // server-comparable line-total `price`; recipient/billing use
    // firstline/city/state/zip, not the UPS-style AddressLine/City/
    // StateProvinceCode/PostalCode the rate-quote endpoint needs. Verified
    // against ESK_API's controller/orderController.js directly - the two
    // endpoints are genuinely inconsistent, not a guess.
    const body = {
      billing: billingPayload(),
      items: cartLines.map((line) => ({
        id: line.id,
        quantity: line.quantity,
        price: line.lineTotal,
      })),
      recipient: recipientPayload(),
      shipping: {
        carrier: selectedOption.carrierName,
        price: selectedOption.priceTotal,
      },
      discountCode: discountCode?.code,
      paymentIntent: { id: paymentIntent.id, amount: paymentIntent.amount },
    };

    let order;
    try {
      order = await orderMutation.mutateAsync(body);
    } catch {
      // The card has already been charged at this point. The request is safe
      // to repeat (the API returns the same order for the same payment), so
      // try once more before telling the shopper anything.
      try {
        await new Promise((resolve) => setTimeout(resolve, 2000));
        order = await orderMutation.mutateAsync(body);
      } catch (error) {
        setOrderError(
          error?.response?.status === 400
            ? (error.response.data?.message ?? "We couldn't finalize your order.")
            : "Your payment went through and we're finalizing your order - you'll receive a confirmation email shortly. Please don't pay again."
        );
        return;
      }
    }

    // The API returns only { id, orderNumber }; attach the client's own
    // snapshot of what was purchased for the confirmation page.
    setLastOrder({
      ...order,
      lines: cartLines,
      discountAmount: pricing.discountAmount,
      discountCode: pricing.discountCode,
      shippingOption: {
        ...selectedOption,
        priceTotal: pricing.freeShipping ? 0 : (selectedShippingPrice ?? 0),
      },
    });
    clearCart();
    router.push(`/order-confirmation/${order.orderNumber}`);
  }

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
              isSubmitting={shippingMutation.isPending}
              defaultValues={defaultValues}
              addresses={addresses ?? []}
              selectedAddressId={selectedAddress?.id ?? null}
              onSelectAddress={setSelectedAddressId}
            />
          </CheckoutStep>

          {shippingMutation.isSuccess && (
            <CheckoutStep number="2" title="Shipping Options">
              <div className="space-y-2">
                {shippingMutation.data.length === 0 ? (
                  <p className="text-sm text-text-muted">
                    No shipping options are available for this address right now.
                  </p>
                ) : (
                  shippingMutation.data.map((option, index) => (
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
                          className="h-4 w-4 accent-accent"
                        />
                        {option.carrierName}
                      </span>
                      <span className="font-semibold text-text-primary">
                        {pricing.freeShipping
                          ? 'Free'
                          : option.priceTotal != null
                            ? `$${Number(option.priceTotal).toFixed(2)}`
                            : '—'}
                      </span>
                    </label>
                  ))
                )}
              </div>
            </CheckoutStep>
          )}

          {shippingMutation.isError && (
            <p className="text-sm text-red-600">
              We couldn&apos;t get shipping rates for that address. Please check it and try again.
            </p>
          )}

          {selectedOption && (
            <CheckoutStep number="3" title="Payment">
              <PaymentSection
                clientSecret={clientSecret}
                onConfirmed={handlePaymentConfirmed}
                isPlacingOrder={orderMutation.isPending}
              />
              {orderError && (
                <p className="mt-3 text-sm text-red-600">{orderError}</p>
              )}
            </CheckoutStep>
          )}
        </div>

        <div>
          <OrderSummary pricing={pricing} shippingPrice={selectedShippingPrice} />
        </div>
      </div>
    </main>
  );
}
