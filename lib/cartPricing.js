// The API is the source of truth for prices (quantity tiers, per-customer
// prices, discounts - see POST /orders/quote). These helpers merge its quote
// into the cart lines the UI renders, and fall back to the list price only
// while the quote is still loading or unavailable.

export const DEFAULT_FREE_SHIPPING_THRESHOLD = 1000;

function listUnitPrice(line, isPallet) {
  return isPallet && line.palletPrice != null ? line.palletPrice : line.price;
}

// items: cart store entries, in cart order ({ variantId, quantity, isPallet }).
// variantLines: catalog data per variant (from useVariantsByIds).
// quote: POST /orders/quote response for the same items, or undefined.
export function priceCart(items, variantLines, quote) {
  const byId = new Map((variantLines ?? []).map((line) => [line.id, line]));

  const lines = [];
  items.forEach((item, index) => {
    const line = byId.get(item.variantId);
    if (!line) return;

    // Quote lines come back in the order the items were sent; only trust
    // one that still describes this exact line (the cart may have changed
    // since the quote was fetched).
    const quoted = quote?.lines?.[index];
    const matches =
      quoted && quoted.variantId === item.variantId && quoted.quantity === item.quantity;

    const unitPrice = matches ? Number(quoted.unitPrice) : listUnitPrice(line, item.isPallet);
    const lineTotal = matches
      ? Number(quoted.lineTotal)
      : unitPrice != null
        ? unitPrice * item.quantity
        : null;

    lines.push({
      ...line,
      quantity: item.quantity,
      isPallet: item.isPallet ?? false,
      unitPrice: unitPrice ?? null,
      lineTotal,
    });
  });

  const itemsSubtotal = lines.reduce((total, line) => total + (line.lineTotal ?? 0), 0);
  const quoteCoversCart = Boolean(quote) && quote.lines?.length === items.length;
  const discountAmount = quoteCoversCart ? Number(quote.discountAmount) || 0 : 0;

  return {
    lines,
    itemsSubtotal,
    discountAmount,
    discountCode: quoteCoversCart ? (quote.discountCode ?? null) : null,
    subtotal: itemsSubtotal - discountAmount,
    freeShipping: quoteCoversCart ? Boolean(quote.freeShipping) : false,
    freeShippingThreshold: quote?.freeShippingThreshold ?? DEFAULT_FREE_SHIPPING_THRESHOLD,
    isQuoted: quoteCoversCart,
  };
}
