// Server-side helpers for page metadata, robots.txt and the sitemap.
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.eskpackaging.com';

// Returns null on any failure: a page title or a sitemap entry is never
// worth failing a render or a build over. `missing` is what a 404 returns,
// for a caller that must tell "does not exist" from "API unreachable".
export async function fetchApi(path, missing = null) {
  try {
    const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}${path}`, {
      next: { revalidate: 3600 },
      // A page render waits on this: never longer than 10 s.
      signal: AbortSignal.timeout(10000),
    });
    if (response.status === 404) return missing;
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}
