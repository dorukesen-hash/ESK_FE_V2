import { describe, it, expect } from 'vitest';
import { priceCart, cartSignature } from './cartPricing';

const variants = [
  { id: 1, title: 'Strapping', price: 94, priceFiveNine: 91, priceTenPlus: 88, palletPrice: 70, palletQuantity: 48 },
  { id: 2, title: 'Buckle', price: 10, palletPrice: null },
];

describe('priceCart', () => {
  it('falls back to list prices while there is no quote', () => {
    const result = priceCart(
      [{ variantId: 1, quantity: 5 }, { variantId: 2, quantity: 1 }],
      variants,
      undefined
    );
    expect(result.lines.map((line) => line.lineTotal)).toEqual([455, 10]);
    expect(result.subtotal).toBe(465);
    expect(result.isQuoted).toBe(false);
  });

  it('uses the server quote for unit prices, discount and free shipping', () => {
    const items = [{ variantId: 1, quantity: 5 }, { variantId: 2, quantity: 1 }];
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
    const items = [{ variantId: 1, quantity: 6 }];
    const quote = { lines: [{ variantId: 1, quantity: 5, unitPrice: 91, lineTotal: 455 }], discountAmount: 0 };
    const result = priceCart(items, variants, quote);
    expect(result.lines[0].lineTotal).toBe(546);
  });

  it('is not quoted while the quote is for an older cart (its prices are list-price estimates)', () => {
    const items = [{ variantId: 1, quantity: 6 }];
    const quote = {
      lines: [{ variantId: 1, quantity: 5, unitPrice: 91, lineTotal: 455 }],
      discountAmount: 45.5,
      discountCode: 'SAVE10',
      freeShipping: true,
    };
    const result = priceCart(items, variants, quote);
    expect(result.isQuoted).toBe(false);
    expect(result.discountAmount).toBe(0);
    expect(result.freeShipping).toBe(false);
  });

  it('skips cart items whose variant data is missing without shifting quote lines', () => {
    const items = [{ variantId: 99, quantity: 1 }, { variantId: 2, quantity: 3 }];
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
  it('follows the quantity tiers without a quote, including the automatic pallet price', () => {
    const total = (quantity) => priceCart([{ variantId: 1, quantity }], variants).lines[0].lineTotal;
    expect(total(4)).toBe(4 * 94);
    expect(total(10)).toBe(10 * 88);
    expect(total(47)).toBe(47 * 88);
    expect(total(48)).toBe(48 * 70);
  });

  it('flags a cart that asks for more than is left in stock', () => {
    const stocked = [{ id: 1, title: 'Strapping', price: 94, stock: 3 }];
    expect(priceCart([{ variantId: 1, quantity: 4 }], stocked).isBlocked).toBe(true);
    expect(priceCart([{ variantId: 1, quantity: 3 }], stocked).isBlocked).toBe(false);
  });

  it('flags a cart the API would refuse: below a minimum, or an unavailable item', () => {
    const rules = [
      { id: 1, title: 'Strapping', price: 94, minQuantity: 2, available: true },
      { id: 2, title: 'Buckle', price: 10, minQuantity: 1, available: false },
    ];
    expect(priceCart([{ variantId: 1, quantity: 1 }], rules).isBlocked).toBe(true);
    expect(priceCart([{ variantId: 1, quantity: 2 }], rules).isBlocked).toBe(false);
    expect(priceCart([{ variantId: 2, quantity: 5 }], rules).isBlocked).toBe(true);
    // Lines without the two fields (older cached data) are never blocked.
    expect(priceCart([{ variantId: 1, quantity: 1 }], variants).isBlocked).toBe(false);
  });
});

describe('cartSignature', () => {
  const items = [{ variantId: 1, quantity: 2 }, { variantId: 2, quantity: 1 }];

  it('is the same for the same lines and code, whatever else the objects carry', () => {
    expect(cartSignature(items, { code: 'SAVE10', discountAmount: 5 })).toBe(
      cartSignature(items.map((item) => ({ ...item })), { code: 'SAVE10' })
    );
  });

  it('changes when a quantity, a line or the discount code changes', () => {
    const base = cartSignature(items, null);
    expect(cartSignature([{ variantId: 1, quantity: 3 }, items[1]], null)).not.toBe(base);
    expect(cartSignature([items[0]], null)).not.toBe(base);
    expect(cartSignature(items, { code: 'SAVE10' })).not.toBe(base);
  });
});
