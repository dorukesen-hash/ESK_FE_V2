'use client';

import { useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import Image from 'next/image';
import Link from 'next/link';
import { X, Trash2, Truck, CheckCircle2, Tag } from 'lucide-react';
import { useCartStore } from '@/stores/cartStore';
import { useUIStore } from '@/stores/uiStore';
import { useVariantsByIds } from '@/hooks/useVariantsByIds';
import { useValidateDiscountCode } from '@/hooks/useValidateDiscountCode';
import { useCartQuote } from '@/hooks/useCartQuote';
import { priceCart } from '@/lib/cartPricing';
import { QuantityInput } from '@/components/catalog/QuantityInput';
import { CartLineNotice } from '@/components/catalog/CartLineNotice';

function FreeShippingBar({ subtotal, threshold }) {
  const remaining = Math.max(threshold - subtotal, 0);
  const progress = Math.min(subtotal / threshold, 1);
  const qualifies = remaining === 0;

  return (
    <div className="mt-4">
      <p className="flex items-center gap-1.5 text-xs font-medium text-text-primary">
        {qualifies ? (
          <>
            <CheckCircle2 aria-hidden="true" className="h-4 w-4 text-accent" />
            You&apos;ve unlocked free shipping
          </>
        ) : (
          <>
            <Truck aria-hidden="true" className="h-4 w-4 text-text-muted" />
            Add ${remaining.toFixed(2)} more for free shipping
          </>
        )}
      </p>
      <div
        role="progressbar"
        aria-valuenow={Math.round(progress * 100)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Progress toward free shipping"
        className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-button-secondary-bg"
      >
        <div
          className="h-full rounded-full bg-accent transition-[width] duration-500 ease-out"
          style={{ width: `${progress * 100}%` }}
        />
      </div>
    </div>
  );
}

function CouponForm({ items }) {
  const discountCode = useCartStore((state) => state.discountCode);
  const applyDiscountCode = useCartStore((state) => state.applyDiscountCode);
  const clearDiscountCode = useCartStore((state) => state.clearDiscountCode);
  const discountNotice = useCartStore((state) => state.discountNotice);
  const [code, setCode] = useState('');
  const [submitError, setError] = useState(null);
  const error = submitError ?? discountNotice;
  const validateDiscountCode = useValidateDiscountCode();

  async function handleSubmit(event) {
    event.preventDefault();
    const trimmed = code.trim();
    if (!trimmed) return;
    setError(null);
    try {
      const result = await validateDiscountCode.mutateAsync({
        items: items.map(({ variantId, quantity }) => ({ variantId, quantity })),
        discountCode: trimmed,
      });
      if (!result.applied) {
        setError(result.message ?? 'This code did not apply any discount.');
        return;
      }
      applyDiscountCode(result);
      setCode('');
    } catch (mutationError) {
      setError(mutationError?.response?.data?.message ?? 'Could not apply that code.');
    }
  }

  if (discountCode) {
    return (
      <div className="flex items-center justify-between rounded-md bg-accent-tint px-3 py-2 text-sm">
        <span className="flex items-center gap-1.5 font-medium text-text-primary">
          <Tag aria-hidden="true" className="h-4 w-4 text-accent" />
          {discountCode.code} applied
        </span>
        <button
          type="button"
          onClick={clearDiscountCode}
          className="text-xs font-semibold text-text-muted transition-colors hover:text-red-600"
        >
          Remove
        </button>
      </div>
    );
  }

  return (
    <div>
      <form onSubmit={handleSubmit} className="flex gap-2">
        <label htmlFor="cart-coupon" className="sr-only">
          Discount code
        </label>
        <input
          id="cart-coupon"
          type="text"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          placeholder="Discount code"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'cart-coupon-error' : undefined}
          className="h-10 min-w-0 flex-1 rounded-md border border-border px-3 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary"
        />
        <button
          type="submit"
          disabled={validateDiscountCode.isPending || !code.trim()}
          className="h-10 shrink-0 rounded-md border border-border px-4 text-sm font-semibold text-text-primary transition-colors hover:border-primary hover:text-primary disabled:cursor-not-allowed disabled:opacity-50"
        >
          {validateDiscountCode.isPending ? 'Checking…' : 'Apply'}
        </button>
      </form>
      {error && (
        <p id="cart-coupon-error" role="alert" className="mt-1.5 text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}

export function CartDrawer() {
  const isOpen = useUIStore((state) => state.isCartDrawerOpen);
  const closeCartDrawer = useUIStore((state) => state.closeCartDrawer);
  const items = useCartStore((state) => state.items);
  const removeItem = useCartStore((state) => state.removeItem);
  const updateQuantity = useCartStore((state) => state.updateQuantity);
  const discountCode = useCartStore((state) => state.discountCode);
  const rejectDiscountCode = useCartStore((state) => state.rejectDiscountCode);

  const { data: lines } = useVariantsByIds(items.map((item) => item.variantId));
  const linesByVariantId = new Map((lines ?? []).map((line) => [line.id, line]));

  // Prices come from the API quote (tiers, account prices, discount code) so
  // the drawer shows what will actually be charged.
  const { data: quote } = useCartQuote(items, discountCode?.code);
  const pricing = priceCart(items, lines, quote);
  const pricedByKey = new Map(pricing.lines.map((line) => [line.id, line]));
  const subtotal = pricing.itemsSubtotal;
  const discountAmount = pricing.discountAmount;

  // Here rather than in the coupon form: the drawer is on every page, open or
  // not, and checkout must not go on sending a code the API refuses.
  const rejected = quote?.rejectedDiscountCode;
  useEffect(() => {
    if (rejected && rejected.code === discountCode?.code) rejectDiscountCode(rejected.message);
  }, [rejected, discountCode?.code, rejectDiscountCode]);

  return (
    <Dialog.Root open={isOpen} onOpenChange={(open) => !open && closeCartDrawer()}>
      <Dialog.Portal>
        <Dialog.Overlay className="animate-drawer-overlay fixed inset-0 z-20 bg-black/40" />
        <Dialog.Content className="animate-drawer-panel fixed right-0 top-0 z-20 flex h-full w-full max-w-sm flex-col bg-surface p-6 shadow-lg focus:outline-none">
          <div className="flex items-center justify-between">
            <Dialog.Title className="text-lg font-semibold text-text-primary">
              Your Cart
            </Dialog.Title>
            <Dialog.Close
              aria-label="Close cart"
              className="flex h-11 w-11 items-center justify-center text-text-muted transition-colors hover:text-primary focus:outline-none focus:ring-2 focus:ring-primary"
            >
              <X aria-hidden="true" className="h-5 w-5" />
            </Dialog.Close>
          </div>
          <Dialog.Description className="sr-only">
            The items in your cart, with a discount code field and the subtotal.
          </Dialog.Description>

          {items.length > 0 && <FreeShippingBar subtotal={pricing.subtotal} threshold={pricing.freeShippingThreshold} />}

          <div className="mt-6 flex-1 overflow-y-auto">
            {items.length === 0 ? (
              <p className="text-sm text-text-muted">Your cart is empty.</p>
            ) : (
              <ul className="divide-y divide-border">
                {items.map((item) => {
                  const line = linesByVariantId.get(item.variantId);
                  return (
                    <li
                      key={item.variantId}
                      className="flex items-start gap-3 py-4 first:pt-0"
                    >
                      <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-button-secondary-bg">
                        {line?.image && (
                          <Image src={line.image} alt="" fill sizes="64px" className="object-cover" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-medium text-text-primary">
                            {line?.title ?? `Item ${item.variantId}`}
                          </p>
                          <button
                            type="button"
                            onClick={() => removeItem(item.variantId)}
                            aria-label={`Remove ${line?.title ?? 'item'} from cart`}
                            className="-mr-2.5 -mt-2.5 flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center text-text-muted transition-colors hover:text-red-600"
                          >
                            <Trash2 aria-hidden="true" className="h-4 w-4" />
                          </button>
                        </div>
                        {line?.sku && (
                          <p className="text-xs text-text-muted">SKU: {line.sku}</p>
                        )}
                        {line?.palletQuantity != null && item.quantity >= line.palletQuantity && (
                          <p className="text-xs text-text-muted">Full-pallet price</p>
                        )}
                        <label className="mt-2 flex items-center gap-2 text-xs text-text-muted">
                          Qty
                          <QuantityInput
                            value={item.quantity}
                            min={line?.minQuantity ?? 1}
                            onChange={(quantity) =>
                              updateQuantity(item.variantId, quantity)
                            }
                            className="h-8 w-14 rounded-md border border-border px-2 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary"
                          />
                        </label>
                        <CartLineNotice
                          line={pricedByKey.get(item.variantId)}
                          onSetQuantity={(quantity) =>
                            updateQuantity(item.variantId, quantity)
                          }
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {items.length > 0 && (
            <div className="border-t border-border pt-4">
              <CouponForm items={items} />

              <div aria-live="polite">
              <div className="mt-4 flex justify-between text-sm">
                <span className="text-text-muted">
                  {pricing.isQuoted ? 'Subtotal' : 'Estimated subtotal'}
                </span>
                <span className="font-semibold text-text-primary">${subtotal.toFixed(2)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="mt-1 flex justify-between text-sm text-green-700">
                  <span>Discount{pricing.discountCode ? ` (${pricing.discountCode})` : ''}</span>
                  <span>-${discountAmount.toFixed(2)}</span>
                </div>
              )}
              <p className="mt-1 text-xs text-text-muted">
                {pricing.freeShipping
                  ? 'This order ships free.'
                  : 'Shipping is calculated at checkout.'}
              </p>
              </div>
            </div>
          )}

          <Link
            href="/cart"
            onClick={closeCartDrawer}
            className="mt-4 flex h-12 items-center justify-center rounded-full bg-accent text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover"
          >
            Go to Cart
          </Link>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
