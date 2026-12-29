// A document opened before installation may keep loading assets outside the new worker.
// Only forward successful same-origin public files to Workbox's existing cache rules.
const OPTIONAL_ASSET = /^\/(?:assets\/hanzi-lookup-[\w-]+\.woff2|illustrations\/(?:[\w-]+\/)*[\w-]+\.webp|hanzi-data\/(?:%[a-f\d]{2}){3,4}\.json)$/i;

export function firstVisitAssets(entries: readonly PerformanceEntry[], origin: string, seen: Set<string>) {
  const urls: string[] = [];
  for (const entry of entries) {
    const { name, workerStart, responseStatus } = entry as PerformanceResourceTiming;
    if (workerStart || responseStatus >= 400 || seen.has(name) || !name.startsWith(origin)) continue;
    if (!OPTIONAL_ASSET.test(name.slice(origin.length))) continue;
    urls.push(name);
    seen.add(name);
  }
  return urls;
}

export function cacheFirstVisitAssets() {
  if (!('serviceWorker' in navigator) || navigator.serviceWorker.controller ||
      typeof PerformanceObserver === 'undefined' || !PerformanceObserver.supportedEntryTypes?.includes('resource')) return;

  void navigator.serviceWorker.ready.then(registration => {
    const seen = new Set<string>();
    const observer = new PerformanceObserver(list => {
      if (!navigator.onLine) return;
      const urlsToCache = firstVisitAssets(list.getEntries(), location.origin, seen);
      if (urlsToCache.length) registration.active?.postMessage({ type: 'CACHE_URLS', payload: { urlsToCache } });
    });
    observer.observe({ type: 'resource', buffered: true });
  }).catch(() => { /* Browsing still works if service workers or resource timing are unavailable. */ });
}
