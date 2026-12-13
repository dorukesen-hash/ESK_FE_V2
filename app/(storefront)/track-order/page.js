import { TrackOrderView } from '@/components/checkout/TrackOrderView';

export const metadata = { title: 'Track Your Order', description: 'Check the status of an order with your email and order number.' };

export default function TrackOrderPage() {
  return <TrackOrderView />;
}
