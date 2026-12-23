// The API is the source of truth for prices (quantity tiers, per-customer
// prices, discounts - see POST /orders/quote). These helpers merge its quote
// into the cart lines the UI renders, and fall back to the list price only
// while the quote is still loading or unavailable.

export const DEFAULT_FREE_SHIPPING_THRESHOLD = 1000;

// The API's quantity tiers (ESK_API utils/pricing.js resolveTierPrice),
// without account prices - only shown until the quote arrives.
function listUnitPrice(line, quantity) {
  if (line.palletPrice != null && line.palletQuantity != null && quantity >= line.palletQuantity) {
    return line.palletPrice;
  }
  if (quantity >= 10 && line.priceTenPlus != null) return line.priceTenPlus;
  if (quantity >= 5 && line.priceFiveNine != null) return line.priceFiveNine;
  return line.price;
}

// What a checkout's shipping rates and payment were priced for: they are
// stale as soon as this no longer matches the cart.
export function cartSignature(items, discountCode) {
  return JSON.stringify([
    items.map(({ variantId, quantity }) => [variantId, quantity]),
    discountCode?.code ?? null,
  ]);
}

// items: cart store entries, in cart order ({ variantId, quantity }).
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

    const unitPrice = matches ? Number(quoted.unitPrice) : listUnitPrice(line, item.quantity);
    const lineTotal = matches
      ? Number(quoted.lineTotal)
      : unitPrice != null
        ? unitPrice * item.quantity
        : null;

    lines.push({
      // Defaults for callers (and cached data) that predate these fields.
      minQuantity: 1,
      available: true,
      stock: null,
      ...line,
      quantity: item.quantity,
      unitPrice: unitPrice ?? null,
      lineTotal,
    });
  });

  const itemsSubtotal = lines.reduce((total, line) => total + (line.lineTotal ?? 0), 0);
  // A previous quote stays on screen while the next one loads: it only
  // covers the cart when every one of its lines still matches.
  const quoteCoversCart =
    Boolean(quote) &&
    quote.lines?.length === items.length &&
    items.every(
      (item, index) =>
        quote.lines[index].variantId === item.variantId &&
        quote.lines[index].quantity === item.quantity
    );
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
    // True when the API would refuse to start a payment for this cart.
    isBlocked: lines.some(
      (line) =>
        !line.available ||
        line.quantity < line.minQuantity ||
        (line.stock != null && line.quantity > line.stock)
    ),
  };
}
