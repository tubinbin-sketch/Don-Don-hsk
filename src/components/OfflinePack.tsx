import { useEffect, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { PICTURE_WORDS } from '../data/pictureWords';

const images = [...new Set(PICTURE_WORDS.map(p => p.image))];
const pack = 'vocab-illustrations-cache';

export function OfflinePack() {
  const [count, saved] = useState(0);
  const [busy, loading] = useState(false);
  const [message, info] = useState('');
  const session = useRef<AbortController | undefined>(undefined);
  useEffect(() => {
    const controller = new AbortController();
    session.current = controller;
    if ('caches' in window) {
      void caches.open(pack).then(cache => cache.keys()).then(keys => {
        const paths = new Set(keys.map(req => new URL(req.url).pathname));
        if (!controller.signal.aborted) saved(images.filter(url => paths.has(url)).length);
      }).catch(() => { /* report storage restrictions when requested */ });
    }
    return () => controller.abort();
  }, []);

  async function download() {
    if (busy || !session.current) return;
    session.current.abort();
    const controller = new AbortController();
    session.current = controller;
    const { signal } = controller;
    loading(true);
    saved(0);
    let count = 0;
    info('');
    try {
      if (!('caches' in window) || !navigator.serviceWorker?.controller) {
        info('Chưa có bộ nhớ ngoại tuyến. Thử tải lại trang khi đang có mạng hoặc kiểm tra quyền lưu dữ liệu.');
        return;
      }
      const cache = await caches.open(pack);
      const pending = images.slice();
      async function worker() {
        while (!signal.aborted && pending.length) {
          const url = pending.shift()!;
          try {
            if (!await cache.match(url)) {
              const res = await fetch(url, { signal });
              if (!res.ok || !res.headers.get('content-type')?.startsWith('image/')) continue;
              await cache.put(url, res);
            }
            if (!signal.aborted) saved(++count);
          } catch { /* A retry skips images already saved. */ }
        }
      }
      await Promise.all(Array.from({ length: 3 }, worker));
      if (!signal.aborted && count < images.length) info('Một số tranh chưa lưu được. Kiểm tra mạng và dung lượng rồi thử lại.');
    } catch {
      if (!signal.aborted) info('Trình duyệt chưa cho phép lưu tranh trên thiết bị này.');
    } finally {
      if (!signal.aborted) loading(false);
    }
  }

  return <section className="rounded-2xl border border-border bg-surface p-5" aria-label="Tranh ngoại tuyến">
    <h2 className="font-bold text-ink">Học bằng tranh khi mất mạng</h2>
    <p className="my-2 text-sm text-ink-muted">Lưu {images.length} tranh từ vựng trên máy này, khoảng 6 MB. Video và hội thoại AI vẫn cần mạng.</p>
    {busy && <progress className="study-progress" max={images.length} value={count} aria-label="Đang lưu tranh"/>}
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" className="study-btn" disabled={busy} onClick={download}>
        <Download size={17}/>{busy ? 'Đang tải…' : count === images.length ? 'Kiểm tra lại' : count ? 'Tải tranh còn thiếu' : 'Tải tranh ngoại tuyến'}
      </button>
      <span className="text-sm">Đã lưu {count}/{images.length} tranh</span>
    </div>
    <p className="text-sm text-ink-muted" role="status">{message || (!busy && count === images.length ? 'Đã sẵn sàng học bằng tranh ngoại tuyến.' : '')}</p>
  </section>;
}
