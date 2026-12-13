'use client';

// Shown under a cart line that the API would refuse at payment (see
// ESK_API utils/pricing.js assertPurchasable): below the item's minimum
// order quantity, more than is left in stock, or no longer available. `line` is a priceCart() line.
export function CartLineNotice({ line, onSetQuantity }) {
  if (!line) return null;

  if (!line.available) {
    return (
      <p role="alert" className="mt-2 text-xs font-medium text-red-600">
        No longer available — please remove it to check out.
      </p>
    );
  }

  if (line.stock != null && line.quantity > line.stock) {
    return (
      <p role="alert" className="mt-2 text-xs font-medium text-red-600">
        Only {line.stock} left in stock.{' '}
        <button
          type="button"
          onClick={() => onSetQuantity(line.stock)}
          className="font-semibold underline hover:text-red-700"
        >
          Set to {line.stock}
        </button>
      </p>
    );
  }

  if (line.quantity < line.minQuantity) {
    return (
      <p role="alert" className="mt-2 text-xs font-medium text-red-600">
        Minimum order is {line.minQuantity}.{' '}
        <button
          type="button"
          onClick={() => onSetQuantity(line.minQuantity)}
          className="font-semibold underline hover:text-red-700"
        >
          Set to {line.minQuantity}
        </button>
      </p>
    );
  }

  if (line.minQuantity > 1) {
    return <p className="mt-2 text-xs text-text-muted">Minimum order: {line.minQuantity}</p>;
  }

  return null;
}
