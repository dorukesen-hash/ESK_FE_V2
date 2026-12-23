// Inside the storefront layout, so the header and footer stay while a page loads.
export default function Loading() {
  return (
    <main className="mx-auto max-w-6xl px-6 py-16">
      <div role="status" aria-label="Loading" className="space-y-4">
        <div className="h-8 w-1/3 animate-pulse rounded bg-button-secondary-bg" />
        <div className="h-48 animate-pulse rounded-lg bg-button-secondary-bg" />
      </div>
    </main>
  );
}
