'use client';

import Link from 'next/link';
import { useVerifyEmail } from '@/hooks/useEmailVerification';
import { AuthShell } from './AuthShell';

export function VerifyEmailView({ token }) {
  const { isPending, isError } = useVerifyEmail(token);

  const heading = isPending
    ? 'Confirming your email…'
    : isError
      ? 'This link is invalid or has expired'
      : 'Email confirmed';

  return (
    <AuthShell
      image="/hero-strapping.jpg"
      alt="Composite and woven strapping rolls with strapping tensioner tools"
      kicker="Welcome"
      heading="Pick up right where you left off"
      subtitle="Track orders, reorder in a click, and manage your saved addresses."
    >
      <p className="text-xs font-bold uppercase tracking-[0.3em] text-accent">Account</p>
      <h1 role="status" className="mt-3 text-2xl font-extrabold tracking-tight text-text-primary">
        {heading}
      </h1>
      {!isPending && (
        <>
          <p className="mt-2 text-text-muted">
            {isError
              ? 'Log in to get a new confirmation link.'
              : 'Your account is ready. You can log in now.'}
          </p>
          <Link
            href="/login"
            className="mt-6 inline-flex h-12 items-center rounded-full bg-accent px-6 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover"
          >
            Go to log in
          </Link>
        </>
      )}
    </AuthShell>
  );
}
