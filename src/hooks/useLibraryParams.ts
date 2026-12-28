import { useEffect, useState } from 'react';
import { useLocation, useNavigationType, useSearchParams } from 'react-router-dom';

/** Filter the list on every keystroke without starting a router transition for every letter. */
export function useLibraryParams() {
  const [url, setUrl] = useSearchParams();
  const { key } = useLocation();
  const navigation = useNavigationType();
  const [pending, setPending] = useState<URLSearchParams | null>(null);
  const params = pending ?? url;

  // Router transitions may arrive out of order with new input. An older
  // replace must never write its value back into a just-cleared field.
  useEffect(() => {
    if (navigation !== 'REPLACE') setPending(null);
  }, [navigation, key]);

  useEffect(() => {
    if (!pending || pending.toString() === url.toString()) return;
    const timer = window.setTimeout(() => {
      setUrl(pending, { replace: true, preventScrollReset: true });
    }, 200);
    return () => window.clearTimeout(timer);
  }, [pending, url, setUrl]);

  function updateParams(changes: Record<string, string | null>, replace = true) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    if (replace && 'tim' in changes) {
      setPending(next);
      return;
    }
    // A result can be opened before the debounce expires. Keep the filtered
    // list in history so browser Back restores the same search.
    if (!replace && pending && pending.toString() !== url.toString()) {
      setUrl(pending, { replace: true, preventScrollReset: true });
    }
    setPending(null);
    setUrl(next, { replace, preventScrollReset: true });
  }

  return [params, updateParams] as const;
}
