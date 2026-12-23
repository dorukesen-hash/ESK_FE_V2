'use client';

import Image from 'next/image';
import Link from 'next/link';
import { ShoppingBag, Trash2 } from 'lucide-react';
import { useCartStore } from '@/stores/cartStore';
import { useVariantsByIds } from '@/hooks/useVariantsByIds';
import { useCartQuote } from '@/hooks/useCartQuote';
import { priceCart } from '@/lib/cartPricing';
import { QuantityInput } from './QuantityInput';
import { CartLineNotice } from './CartLineNotice';

export function CartView() {
  const items = useCartStore((state) => state.items);
  const updateQuantity = useCartStore((state) => state.updateQuantity);
  const removeItem = useCartStore((state) => state.removeItem);

  const variantIds = items.map((item) => item.variantId);
  const { data: lines, isLoading, isError } = useVariantsByIds(variantIds);
  const discountCode = useCartStore((state) => state.discountCode);
  // Prices shown here are the API's: quantity tiers, account prices and the
  // discount code are applied exactly as they will be at payment.
  const { data: quote } = useCartQuote(items, discountCode?.code);

  if (items.length === 0) {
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

  if (isLoading) {
    return (
      <main className="mx-auto max-w-5xl px-6 py-16">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
          <div className="space-y-4">
            {items.map((item) => (
              <div
                key={item.variantId}
                className="h-24 animate-pulse rounded-lg bg-button-secondary-bg"
              />
            ))}
          </div>
          <div className="h-48 animate-pulse rounded-lg bg-button-secondary-bg" />
        </div>
      </main>
    );
  }

  if (isError || !lines) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-16">
        <p className="text-text-muted">We couldn&apos;t load your cart right now.</p>
      </main>
    );
  }

  const pricing = priceCart(items, lines, quote);
  const cartLines = pricing.lines;

  return (
    <main className="mx-auto max-w-5xl px-6 py-16">
      <p className="text-xs font-bold uppercase tracking-[0.3em] text-accent">Cart</p>
      <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-text-primary md:text-4xl">
        Your Cart
      </h1>

      <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
        <ul className="divide-y divide-border">
          {cartLines.map((line) => {
            const amount = line.lineTotal;
            return (
              <li key={line.id} className="flex gap-4 py-6 first:pt-0">
                <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-lg bg-button-secondary-bg">
                  {line.image && (
                    <Image src={line.image} alt="" fill sizes="96px" className="object-cover" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <Link
                      href={line.href}
                      className="text-sm font-semibold text-text-primary transition-colors hover:text-primary"
                    >
                      {line.title}
                    </Link>
                    <button
                      type="button"
                      onClick={() => removeItem(line.id)}
                      aria-label={`Remove ${line.title} from cart`}
                      className="-mr-2.5 -mt-2.5 flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center text-text-muted transition-colors hover:text-red-600"
                    >
                      <Trash2 aria-hidden="true" className="h-4 w-4" />
                    </button>
                  </div>
                  {line.sku && (
                    <p className="mt-0.5 text-xs text-text-muted">SKU: {line.sku}</p>
                  )}
                  {line.palletQuantity != null && line.quantity >= line.palletQuantity && (
                    <p className="mt-0.5 text-xs text-text-muted">Full-pallet price</p>
                  )}
                  <div className="mt-3 flex items-end justify-between gap-3">
                    <label className="flex items-center gap-2 text-xs text-text-muted">
                      Qty
                      <QuantityInput
                        value={line.quantity}
                        min={line.minQuantity}
                        onChange={(quantity) => updateQuantity(line.id, quantity)}
                        className="h-9 w-16 rounded-md border border-border px-2 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary"
                      />
                    </label>
                    {amount != null && (
                      <p className="text-right text-sm font-semibold text-text-primary">
                        ${amount.toFixed(2)}
                        {line.quantity > 1 && line.unitPrice != null && (
                          <span className="block text-xs font-normal text-text-muted">
                            ${line.unitPrice.toFixed(2)} each
                          </span>
                        )}
                      </p>
                    )}
                  </div>
                  <CartLineNotice
                    line={line}
                    onSetQuantity={(quantity) => updateQuantity(line.id, quantity)}
                  />
                </div>
              </li>
            );
          })}
        </ul>

        <div className="helper-sticky lg:self-start">
          <div className="overflow-hidden rounded-lg border border-border">
            <div aria-hidden="true" className="h-1 bg-accent" />
            <div className="p-6">
              <h2 className="text-sm font-bold uppercase tracking-wide text-text-primary">
                Order Summary
              </h2>
              <div aria-live="polite">
              <div className="mt-4 flex justify-between text-sm">
                <span className="text-text-muted">
                  {pricing.isQuoted ? 'Subtotal' : 'Estimated subtotal'}
                </span>
                <span className="font-semibold text-text-primary">${pricing.itemsSubtotal.toFixed(2)}</span>
              </div>
              {pricing.discountAmount > 0 && (
                <div className="mt-1 flex justify-between text-sm text-green-700">
                  <span>Discount{pricing.discountCode ? ` (${pricing.discountCode})` : ''}</span>
                  <span>-${pricing.discountAmount.toFixed(2)}</span>
                </div>
              )}
              {pricing.freeShipping && (
                <div className="mt-1 flex justify-between text-sm text-green-700">
                  <span>Shipping</span>
                  <span>Free</span>
                </div>
              )}
              <p className="mt-2 text-xs text-text-muted">
                {pricing.freeShipping
                  ? 'This order ships free.'
                  : 'Shipping is calculated at checkout.'}
              </p>
              </div>
              {pricing.isBlocked ? (
                <>
                  <button
                    type="button"
                    disabled
                    className="mt-6 flex h-12 w-full cursor-not-allowed items-center justify-center rounded-full bg-accent text-sm font-semibold text-accent-foreground opacity-50"
                  >
                    Proceed to Checkout
                  </button>
                  <p className="mt-2 text-xs text-red-600">
                    Fix the highlighted items above to continue.
                  </p>
                </>
              ) : (
                <Link
                  href="/checkout"
                  className="mt-6 flex h-12 items-center justify-center rounded-full bg-accent text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover"
                >
                  Proceed to Checkout
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
