import { test, expect } from '@playwright/test';

// Full guest checkout against a real local API and Stripe TEST mode.
//
// Needs, besides this storefront: the API running at NEXT_PUBLIC_API_URL
// (default http://localhost:8000/api) with a Stripe test secret key from the
// same Stripe account as NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY, and with outgoing
// email disabled (start it with SMPT_HOST=127.0.0.1 SMPT_PORT=9).
//
// Carrier rates are stubbed here (UPS/freight answers are slow and need live
// credentials), so the cart is sized to ship free: the API then needs no
// carrier quote on record. Everything else - prices, checkout session,
// payment, order creation, confirmation page - is the real thing.
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api';

async function freeShippingCart(page, request) {
  await page.goto('/search');
  const href = await page.locator('a[href^="/product/"]').first().getAttribute('href');
  const variantId = Number(href.split('/').pop());

  // Grow the quantity until the API itself says the cart ships free.
  let quantity = 1;
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const response = await request.post(`${API_URL}/orders/quote`, {
      data: { items: [{ variantId, quantity }] },
    });
    expect(response.ok()).toBeTruthy();
    const quote = await response.json();
    if (quote.freeShipping) return { variantId, quantity, quote };
    quantity = Math.max(quantity * 2, Math.ceil(1100 / Number(quote.lines[0].unitPrice)));
  }
  throw new Error(`variant ${variantId} never reached the free-shipping threshold`);
}

test('guest checkout: rates appear as each carrier answers, card payment creates the order', async ({
  page,
  request,
}) => {
  test.setTimeout(120_000);
  const { variantId, quantity, quote } = await freeShippingCart(page, request);

  await page.evaluate(
    (items) =>
      localStorage.setItem(
        'esk-guest-cart',
        JSON.stringify({ state: { items, discountCode: null }, version: 1 })
      ),
    [{ variantId, quantity }]
  );

  // UPS answers at once, freight two seconds later.
  await page.route('**/services/combined-shipping-options', async (route) => {
    const { source } = route.request().postDataJSON();
    if (source === 'freight') await new Promise((resolve) => setTimeout(resolve, 2000));
    await route.fulfill({
      json: {
        options:
          source === 'ups'
            ? [{ shippingOption: 'UPS', carrierName: 'E2E UPS Ground', priceTotal: '45.00' }]
            : [{ shippingOption: 'Taibeta', carrierName: 'E2E Freight Line', priceTotal: 30 }],
      },
    });
  });

  await page.goto('/checkout');
  const email = `e2e-${Date.now()}@example.com`;
  await page.getByLabel('First name').fill('Playwright');
  await page.getByLabel('Last name').fill('Shopper');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Phone').fill('5550100200');
  await page.getByLabel('Address', { exact: true }).fill('1 Test St');
  await page.getByLabel('City').fill('Dallas');
  await page.getByLabel('State').fill('TX');
  await page.getByLabel('ZIP').fill('75243');
  await page.getByRole('button', { name: 'Get Shipping Rates' }).click();

  // The fast carrier is selectable while the slow one is still being asked.
  await expect(page.getByText('E2E UPS Ground')).toBeVisible();
  await expect(page.getByText('Still checking freight carriers')).toBeVisible();
  await expect(page.getByText('E2E Freight Line')).toHaveCount(0);
  await expect(page.getByText('E2E Freight Line')).toBeVisible();
  await expect(page.getByText('Still checking')).toHaveCount(0);

  const sessionResponse = page.waitForResponse('**/checkout/sessions');
  await page.getByRole('radio').first().check();
  const session = await (await sessionResponse).json();
  expect(session.shipping).toBe(0);
  expect(session.total).toBeCloseTo(Number(quote.subtotal), 2);

  const card = page.frameLocator('iframe[title="Secure payment input frame"]').first();
  // With several payment methods enabled, the card form sits behind a "Card" choice.
  const cardNumber = card.locator('[name="number"]');
  const cardChoice = card.getByRole('button', { name: 'Card' });
  await expect(cardNumber.or(cardChoice).first()).toBeVisible({ timeout: 30_000 });
  if (!(await cardNumber.isVisible())) await cardChoice.click();
  // Typed key by key: Stripe's inputs format as you type and ignore a pasted value.
  await cardNumber.pressSequentially('4242424242424242');
  await card.locator('[name="expiry"]').pressSequentially('1234');
  await card.locator('[name="cvc"]').pressSequentially('123');
  // The billing country is guessed from the browser; a test browser gives none.
  await card.locator('[name="country"]').selectOption('US');
  await card.locator('[name="postalCode"]').pressSequentially('75243');

  // Focus + Enter rather than a mouse click: Stripe's frame is still settling
  // its height after the ZIP field appears, and a click aimed at the button
  // while it moves lands inside the frame instead.
  await page.getByRole('button', { name: 'Place Order' }).focus();
  await page.keyboard.press('Enter');

  await page.waitForURL(/\/order-confirmation\/\d+$/, { timeout: 60_000 });
  await expect(page.getByRole('heading', { name: 'Thank you for your order' })).toBeVisible();
  const orderNumber = page.url().split('/').pop();
  await expect(page.getByText(`Order #${orderNumber}`)).toBeVisible();
  await expect(page.getByText(`$${session.total.toFixed(2)}`).last()).toBeVisible();

  // The cart is emptied, and the order survives a reload (read from the API).
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem('esk-guest-cart')).state.items)
  ).toEqual([]);
  await page.reload();
  await expect(page.getByText(`Order #${orderNumber}`)).toBeVisible();

  // The guest can find it in order tracking with email + order number.
  const lookup = await request.get(
    `${API_URL}/orders/lookup?email=${encodeURIComponent(email)}&orderNumber=${orderNumber}`
  );
  expect(lookup.ok()).toBeTruthy();
});

test('the confirmation page shows nothing without a checkout session', async ({ page }) => {
  await page.goto('/order-confirmation/100001');
  await expect(page.getByText("We couldn't find that order")).toBeVisible();
});
