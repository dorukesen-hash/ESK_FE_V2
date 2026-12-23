'use client'; // Error boundaries must be Client Components

import { useEffect } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import StorefrontLayout from './(storefront)/layout';

// Replaces the failed route group's layout too: bring the storefront header
// and footer along.
export default function Error({ error, retry }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <StorefrontLayout>
      <main className="mx-auto max-w-3xl px-6 py-24 text-center">
        <h1 className="text-3xl font-extrabold tracking-tight text-text-primary md:text-4xl">
          Something went wrong
        </h1>
        <p className="mt-2 text-text-muted">
          This page didn&apos;t load. Please try again in a moment.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-4">
          <Button type="button" onClick={() => retry()}>
            Try again
          </Button>
          <Link href="/" className="text-sm font-semibold text-primary hover:text-primary-hover">
            Back to home
          </Link>
        </div>
      </main>
    </StorefrontLayout>
  );
}
