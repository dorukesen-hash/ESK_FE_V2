'use client';

import { useResendVerification } from '@/hooks/useEmailVerification';

// "Didn't get it?" control shared by the register and login screens.
export function ResendVerification({ email }) {
  const resend = useResendVerification();

  if (resend.isSuccess) {
    return (
      <p role="status" className="mt-4 text-sm text-text-muted">
        A new link is on its way to {email}.
      </p>
    );
  }

  return (
    <p className="mt-4 text-sm text-text-muted">
      Didn&apos;t get the email? Check your spam folder, or{' '}
      <button
        type="button"
        onClick={() => resend.mutate(email)}
        disabled={resend.isPending}
        className="font-semibold text-primary hover:text-primary-hover disabled:opacity-50"
      >
        {resend.isPending ? 'sending…' : 'send it again'}
      </button>
      .
      {resend.isError && (
        <span className="block text-red-600">We couldn&apos;t send it right now. Please try again.</span>
      )}
    </p>
  );
}
