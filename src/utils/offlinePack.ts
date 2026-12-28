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
