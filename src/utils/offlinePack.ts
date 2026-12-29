/** A fresh visit can show Settings before the app's first service worker takes control. */
export function waitForOfflineController(
  worker: (EventTarget & { readonly controller: ServiceWorker | null }) | undefined,
  signal: AbortSignal,
  timeoutMs = 30_000,
): Promise<boolean> {
  if (!worker || signal.aborted) return Promise.resolve(false);
  if (worker.controller) return Promise.resolve(true);

  return new Promise(resolve => {
    const timer = setTimeout(() => finish(), timeoutMs);
    const finish = () => {
      clearTimeout(timer);
      worker.removeEventListener('controllerchange', check);
      signal.removeEventListener('abort', finish);
      resolve(!signal.aborted && !!worker.controller);
    };
    const check = () => { if (worker.controller) finish(); };
    worker.addEventListener('controllerchange', check);
    signal.addEventListener('abort', finish, { once: true });
  });
}

/** Compare complete URLs to retain corrected recording versions across upgrades. */
export async function missingPackFiles(cache: Pick<Cache, 'keys'>, files: string[], origin: string) {
  const stored = new Set((await cache.keys()).map(request => request.url));
  return files.filter(file => !stored.has(new URL(file, origin).href));
}

/**
 * Workbox serializes this callback into the worker, so it must be self-contained.
 * A player may ask for bytes=0- and receive the complete MP3 as a 206. Only
 * normalize the worker's copy. A true fragment cannot be replayed on its own.
 */
export async function cacheCompleteVoice({ response }: { response: Response }): Promise<Response | null> {
  const headers = response.headers;
  if (response.redirected || !/^audio\/(?:mpeg|mp3)(?:;|$)/i.test(headers.get('Content-Type') || '') ||
      /\b(?:private|no-store)\b/i.test(headers.get('Cache-Control') || '')) return null;
  if (response.status === 200) return headers.has('Content-Range') ? null : response;
  if (response.status !== 206 || (headers.get('Content-Encoding') || 'identity') !== 'identity') return null;

  const match = /^bytes 0-(\d+)\/(\d+)$/i.exec(headers.get('Content-Range') || '');
  if (!match) return null;
  const total = Number(match[2]);
  // The longest bundled phrase is under 50 KiB. Bound buffering even if a server misbehaves.
  if (total > 512 * 1024 || total !== Number(match[1]) + 1 ||
      (headers.has('Content-Length') && Number(headers.get('Content-Length')) !== total)) return null;
  try {
    const body = await response.arrayBuffer();
    if (body.byteLength !== total) return null;
    const whole = new Headers(headers);
    whole.delete('Content-Range');
    whole.set('Content-Length', String(total));
    return new Response(body, { status: 200, headers: whole });
  } catch {
    return null;
  }
}
