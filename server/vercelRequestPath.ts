/**
 * Vercel serverless entry helper.
 *
 * On Cloud Run the Express app sees the real request path. On Vercel a request
 * reaches the function either by filesystem routing (api/[...path].js, which
 * keeps the original path and adds the segments as a `path` query parameter) or
 * by a rewrite, which may hand the function its own route instead
 * (e.g. `/api/index`). This helper rebuilds the path the app should route on,
 * so the same Express routes work in both cases.
 */

/** A path that is the function's own file route rather than a real API route. */
function isFunctionOwnPath(pathname: string): boolean {
  return (
    pathname.includes('[') ||
    pathname === '/api' ||
    pathname === '/api/' ||
    pathname === '/api/index'
  );
}

export function resolveVercelRequestPath(rawUrl: string | undefined): string {
  const url = new URL(rawUrl || '/', 'http://localhost');
  const segments = url.searchParams.getAll('path').filter(Boolean);

  // `path` carries the catch-all segments, so it is routing data, not a query
  // parameter the API routes should see.
  const query = new URLSearchParams(url.search);
  query.delete('path');
  const rest = query.toString();
  const withQuery = (pathname: string) => (rest ? `${pathname}?${rest}` : pathname);

  // A real path, or nothing to rebuild from (then the app answers its own 404).
  if (!isFunctionOwnPath(url.pathname) || segments.length === 0) {
    return withQuery(url.pathname);
  }

  return withQuery(`/api/${segments.map((s) => s.replace(/^\/+|\/+$/g, '')).join('/')}`);
}
