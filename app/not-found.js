import Link from 'next/link';
import StorefrontLayout from './(storefront)/layout';

export const metadata = { title: 'Page Not Found' };

// Also shown for unmatched URLs, which render outside every route group's
// layout: bring the storefront header and footer along.
export default function NotFound() {
  return (
    <StorefrontLayout>
      <main className="mx-auto max-w-3xl px-6 py-24 text-center">
        <p className="text-xs font-bold uppercase tracking-[0.3em] text-accent">404</p>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-text-primary md:text-4xl">
          We couldn&apos;t find that page
        </h1>
        <p className="mt-2 text-text-muted">
          The page may have moved, or the link may be out of date.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-4 text-sm font-semibold">
          <Link href="/search" className="text-primary hover:text-primary-hover">
            Browse products
          </Link>
          <Link href="/" className="text-primary hover:text-primary-hover">
            Back to home
          </Link>
        </div>
      </main>
    </StorefrontLayout>
  );
}
