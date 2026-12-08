import { describe, it, expect } from 'vitest';
import { priceCart } from './cartPricing';

const variants = [
  { id: 1, title: 'Strapping', price: 94, palletPrice: 70 },
  { id: 2, title: 'Buckle', price: 10, palletPrice: null },
];

describe('priceCart', () => {
  it('falls back to list prices while there is no quote', () => {
    const result = priceCart(
      [{ variantId: 1, quantity: 5, isPallet: false }, { variantId: 2, quantity: 1, isPallet: false }],
      variants,
      undefined
    );
    expect(result.lines.map((line) => line.lineTotal)).toEqual([470, 10]);
    expect(result.subtotal).toBe(480);
    expect(result.isQuoted).toBe(false);
  });

  it('uses the server quote for unit prices, discount and free shipping', () => {
    const items = [{ variantId: 1, quantity: 5, isPallet: false }, { variantId: 2, quantity: 1, isPallet: false }];
    const quote = {
      lines: [
        { variantId: 1, quantity: 5, unitPrice: 91, lineTotal: 455 },
        { variantId: 2, quantity: 1, unitPrice: 10, lineTotal: 10 },
      ],
      itemsSubtotal: 465,
      discountCode: 'SAVE10',
      discountAmount: 46.5,
      subtotal: 418.5,
      freeShipping: false,
      freeShippingThreshold: 1000,
    };
    const result = priceCart(items, variants, quote);
    expect(result.lines[0].unitPrice).toBe(91);
    expect(result.lines[0].lineTotal).toBe(455);
    expect(result.itemsSubtotal).toBe(465);
    expect(result.discountAmount).toBe(46.5);
    expect(result.discountCode).toBe('SAVE10');
    expect(result.subtotal).toBe(418.5);
    expect(result.isQuoted).toBe(true);
  });

  it('ignores a stale quote line whose quantity no longer matches the cart', () => {
    const items = [{ variantId: 1, quantity: 6, isPallet: false }];
    const quote = { lines: [{ variantId: 1, quantity: 5, unitPrice: 91, lineTotal: 455 }], discountAmount: 0 };
    const result = priceCart(items, variants, quote);
    expect(result.lines[0].lineTotal).toBe(564);
  });

  it('skips cart items whose variant data is missing without shifting quote lines', () => {
    const items = [{ variantId: 99, quantity: 1, isPallet: false }, { variantId: 2, quantity: 3, isPallet: false }];
    const quote = {
      lines: [
        { variantId: 99, quantity: 1, unitPrice: 5, lineTotal: 5 },
        { variantId: 2, quantity: 3, unitPrice: 9, lineTotal: 27 },
      ],
      discountAmount: 0,
    };
    const result = priceCart(items, variants, quote);
    expect(result.lines).toHaveLength(1);
    expect(result.lines[0].lineTotal).toBe(27);
  });
});
