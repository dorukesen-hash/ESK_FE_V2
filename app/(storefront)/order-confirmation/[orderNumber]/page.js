import { OrderConfirmationView } from '@/components/checkout/OrderConfirmationView';

export const metadata = { title: 'Order Confirmation', robots: { index: false } };

export default async function OrderConfirmationPage({ params, searchParams }) {
  const { orderNumber } = await params;
  // Present only when the payment provider redirected the shopper back here.
  const {
    payment_intent: paymentIntentId,
    payment_intent_client_secret: clientSecret,
    redirect_status: redirectStatus,
  } = await searchParams;
  const returned =
    typeof paymentIntentId === 'string' && typeof clientSecret === 'string'
      ? { paymentIntentId, clientSecret }
      : null;
  return (
    <OrderConfirmationView
      orderNumber={orderNumber}
      returned={returned}
      redirectStatus={redirectStatus ?? null}
    />
  );
}
