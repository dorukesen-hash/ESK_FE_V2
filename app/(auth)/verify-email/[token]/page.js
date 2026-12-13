import { VerifyEmailView } from '@/components/auth/VerifyEmailView';

export const metadata = { title: 'Confirm Email' };

export default async function VerifyEmailPage({ params }) {
  const { token } = await params;
  return <VerifyEmailView token={token} />;
}
