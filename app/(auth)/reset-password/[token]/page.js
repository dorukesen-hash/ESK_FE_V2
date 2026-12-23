import { ResetPasswordView } from '@/components/auth/ResetPasswordView';

export const metadata = { title: 'Reset Password' };

export default async function ResetPasswordPage({ params }) {
  const { token } = await params;
  return <ResetPasswordView token={token} />;
}
