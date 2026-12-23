'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CheckCircle2 } from 'lucide-react';
import { useLastOrderStore } from '@/stores/lastOrderStore';
import { useCartStore } from '@/stores/cartStore';
import { useCheckoutStatus } from '@/hooks/useCheckoutSession';

// `returned` is set when the payment provider sent the shopper back here
// after an off-site step (bank approval page): { paymentIntentId, clientSecret }.
// `redirectStatus` is the provider's own verdict on that step ("failed" when
// the shopper's bank refused or they backed out).
// `orderNumber` is the one in the address bar ("processing" when unknown).
export function OrderConfirmationView({ orderNumber = null, returned = null, redirectStatus = null }) {
  const router = useRouter();
  const stored = useLastOrderStore((state) => state.session);
  const setSession = useLastOrderStore((state) => state.setSession);
  const clearCart = useCartStore((state) => state.clear);
  const session = returned ?? stored;
  const [hasTimedOut, setHasTimedOut] = useState(false);
  const hasFailed = redirectStatus === 'failed' || hasTimedOut;
  // No session once it failed: that is what stops the status polling.
  const { data: order, isError } = useCheckoutStatus(hasFailed ? null : session);
  const isPaid = order?.status === 'paid';
  // Still "pending" after a minute means nothing was paid (the API settles a
  // received payment on every status request). "processing" payments, such
  // as bank debits, legitimately take longer and are left waiting.
  const isWaiting = Boolean(session) && !isError && (order?.status ?? 'pending') === 'pending';

  useEffect(() => {
    if (!isWaiting) return undefined;
    const timer = setTimeout(() => setHasTimedOut(true), 60 * 1000);
    return () => clearTimeout(timer);
  }, [isWaiting]);

  // Coming back from an off-site payment step skipped the checkout page's
  // own clean-up: do it here once, then drop the secrets from the address bar.
  useEffect(() => {
    if (!returned || !isPaid) return;
    setSession(returned);
    clearCart();
    router.replace(`/order-confirmation/${order.orderNumber}`);
  }, [returned, isPaid, order?.orderNumber, setSession, clearCart, router]);

  // Checkout lands on /order-confirmation/processing when it could not get
  // the order number in time: put the real one in the address bar once known.
  useEffect(() => {
    if (returned || !order?.orderNumber || String(order.orderNumber) === orderNumber) return;
    router.replace(`/order-confirmation/${order.orderNumber}`);
  }, [returned, order?.orderNumber, orderNumber, router]);

  if (!session || isError) {
    return (
      <main className="mx-auto max-w-2xl px-6 py-16 text-center">
        <h1 className="text-2xl font-extrabold tracking-tight text-text-primary">
          We couldn&apos;t find that order
        </h1>
        <p className="mt-2 text-text-muted">
          This page only shows the order right after you place it.
        </p>
        <Link href="/track-order" className="mt-4 inline-block text-primary hover:text-primary-hover">
          Look up your order
        </Link>
      </main>
    );
  }

  if (hasFailed) {
    return (
      <main className="mx-auto max-w-2xl px-6 py-16 text-center">
        <h1 role="alert" className="text-2xl font-extrabold tracking-tight text-text-primary">
          Your payment didn&apos;t go through. Your cart is still saved.
        </h1>
        <Link href="/checkout" className="mt-4 inline-block text-primary hover:text-primary-hover">
          Back to checkout
        </Link>
      </main>
    );
  }

  if (!isPaid) {
    return (
      <main className="mx-auto max-w-2xl px-6 py-16 text-center">
        <div role="status">
          <span
            aria-hidden="true"
            className="mx-auto block h-8 w-8 animate-spin rounded-full border-2 border-accent border-t-transparent"
          />
          <h1 className="mt-6 text-2xl font-extrabold tracking-tight text-text-primary">
            Confirming your payment…
          </h1>
          <p className="mt-2 text-text-muted">
            This takes a few seconds. Please don&apos;t pay again — we&apos;ll email your
            confirmation as soon as the payment is received.
          </p>
        </div>
      </main>
    );
  }

  const itemsSubtotal = order.subtotal + order.discountAmount;

  return (
    <main className="mx-auto max-w-2xl px-6 py-16">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-accent-tint">
        <CheckCircle2 aria-hidden="true" className="h-6 w-6 text-accent" />
      </div>
      <p className="mt-6 text-xs font-bold uppercase tracking-[0.3em] text-accent">
        Order Confirmed
      </p>
      <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-text-primary md:text-4xl">
        Thank you for your order
      </h1>
      <p className="mt-2 text-text-muted">
        Order #{order.orderNumber} — a confirmation has been sent to your email.
      </p>

      <div className="mt-8 rounded-lg border border-border p-6">
        <h2 className="text-sm font-bold uppercase tracking-wide text-text-primary">
          Items
        </h2>
        <ul className="mt-4 space-y-2">
          {order.lines.map((line, index) => (
            <li key={`${line.sku}-${index}`} className="flex justify-between gap-4 text-sm">
              <span className="text-text-muted">
                {line.title} × {line.quantity}
                {line.sku && (
                  <span className="block text-xs text-text-muted/70">SKU: {line.sku}</span>
                )}
              </span>
              <span className="shrink-0 text-text-primary">${line.lineTotal.toFixed(2)}</span>
            </li>
          ))}
        </ul>
        <div className="mt-4 space-y-1 border-t border-border pt-4 text-sm">
          <div className="flex justify-between">
            <span className="text-text-muted">Subtotal</span>
            <span className="text-text-primary">${itemsSubtotal.toFixed(2)}</span>
          </div>
          {order.discountAmount > 0 && (
            <div className="flex justify-between text-green-700">
              <span>Discount</span>
              <span>-${order.discountAmount.toFixed(2)}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-text-muted">Shipping</span>
            <span className="text-text-primary">
              {order.shipping > 0 ? `$${order.shipping.toFixed(2)}` : 'Free'}
            </span>
          </div>
          <div className="flex justify-between pt-2 text-base font-bold">
            <span className="text-text-primary">Total</span>
            <span className="text-text-primary">${order.total.toFixed(2)}</span>
          </div>
        </div>
      </div>

      <Link
        href="/search"
        className="mt-8 inline-block text-sm font-semibold text-primary hover:text-primary-hover"
      >
        Continue shopping
      </Link>
    </main>
  );
}
