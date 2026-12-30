import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, RefreshCw, Square } from 'lucide-react';
import { PICTURE_WORDS } from '../data/pictureWords';
import { missingPackFiles, waitForOfflineController } from '../utils/offlinePack';
import { offlineRecordings as voices } from '../utils/recordingCatalog';

const images = [...new Set(PICTURE_WORDS.map(p => p.image))];
export function OfflinePack() {
  return <>
    <DownloadPack audio={false}/>
    <DownloadPack audio/>
  </>;
}

function DownloadPack({ audio }: { audio: boolean }) {
  const files = audio ? voices : images;
  const pack = audio ? 'dondon-voices-v1' : 'vocab-illustrations-cache';
  const label = audio ? 'bản đọc' : 'tranh';
  const [count, saved] = useState(0);
  const [busy, loading] = useState(false);
  const [message, info] = useState('');
  const session = useRef<AbortController | undefined>(undefined);
  const queue = useRef<string[] | null>(null);

  const recount = useCallback((signal: AbortSignal) => {
    if ('caches' in window) {
      void caches.open(pack).then(cache => missingPackFiles(cache, files, window.location.origin)).then(missing => {
        if (!signal.aborted) saved(files.length - missing.length);
      }).catch(() => { /* Report storage restrictions when the learner requests a download. */ });
    }
  }, [files, pack]);

  useEffect(() => {
    session.current = new AbortController();
    recount(session.current.signal);
    return () => session.current?.abort();
  }, [recount]);

  async function toggleDownload() {
    if (busy && queue.current) {
      // Stop scheduling files and finish the at most three writes already in flight.
      // A second press can abort those requests too on a stalled connection.
      queue.current.length = 0;
      queue.current = null;
      info('Đang lưu các tệp cuối. Nhấn lần nữa để dừng ngay.');
      return;
    }
    session.current?.abort();
    session.current = new AbortController();
    const { signal } = session.current;
    if (busy) {
      loading(false);
      info('Đã dừng. Bạn có thể tiếp tục tải các tệp còn thiếu.');
      // In-flight writes may have completed while the learner pressed Stop.
      recount(signal);
      return;
    }
    loading(true);
    info('Đang chuẩn bị bộ nhớ ngoại tuyến…');
    try {
      if (!('caches' in window) || !await waitForOfflineController(navigator.serviceWorker, signal)) {
        if (!signal.aborted) info('Bộ nhớ ngoại tuyến chưa sẵn sàng. Kiểm tra mạng và quyền lưu dữ liệu rồi thử lại.');
        return;
      }
      const cache = await caches.open(pack);
      const pending = await missingPackFiles(cache, files, window.location.origin);
      if (signal.aborted) return;
      queue.current = pending;
      let completed = files.length - pending.length;
      saved(completed);
      info(pending.length ? 'Đang tải ' + label + ' còn thiếu…' : '');

      async function worker() {
        while (!signal.aborted && pending.length) {
          const url = pending.shift()!;
          try {
            const res = await fetch(url, { signal });
            if (signal.aborted || res.status !== 200 || !res.headers.get('content-type')?.startsWith(audio ? 'audio/' : 'image/')) continue;
            await cache.put(url, res);
            if (!signal.aborted) saved(++completed);
          } catch { /* A retry only fetches files that did not reach the cache. */ }
        }
      }
      await Promise.all(Array.from({ length: Math.min(3, pending.length) }, worker));
      if (!signal.aborted) {
        if (completed === files.length) info('');
        else if (!queue.current) info('Đã dừng. Bạn có thể tiếp tục tải các tệp còn thiếu.');
        else info('Một số tệp chưa lưu được. Kiểm tra mạng và dung lượng rồi thử lại.');
      }
    } catch {
      if (!signal.aborted) info(`Trình duyệt chưa cho phép lưu ${label} trên thiết bị này.`);
    } finally {
      if (!signal.aborted) {
        queue.current = null;
        loading(false);
      }
    }
  }

  const complete = count === files.length;
  const action = busy ? 'Dừng tải' : complete ? 'Kiểm tra lại' : count ? 'Tải ' + label + ' còn thiếu'
    : audio ? 'Tải phát âm ngoại tuyến' : 'Tải tranh ngoại tuyến';
  const Icon = busy ? Square : complete ? RefreshCw : Download;

  return <section className="rounded-2xl border border-border bg-surface p-4 sm:p-5" aria-label={audio ? 'Phát âm ngoại tuyến' : 'Tranh ngoại tuyến'}>
    <h2 className="font-bold text-ink">{audio ? 'Nghe tiếng Trung khi mất mạng' : 'Học bằng tranh khi mất mạng'}</h2>
    <p className="my-2 text-sm text-ink-muted">{audio
      ? <>Khoảng 9,5 MB cho từ và câu ví dụ của <Link className="font-semibold text-primary-text underline underline-offset-2" to="/?tranh=thu-vien">110 thẻ tranh</Link>, từ vựng, hội thoại <span className="whitespace-nowrap">HSK 1–6</span>, cảnh 3D, <Link className="font-semibold text-primary-text underline underline-offset-2" to="/?tranh#meo-hoc">thành ngữ và mẹo học</Link>.</>
      : 'Lưu tranh từ vựng trên máy này, khoảng 6,6 MB. Video và hội thoại AI vẫn cần mạng.'}</p>
    <progress className="study-progress" max={files.length} value={count} aria-label={'Đã lưu ' + label}/>
    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
      <span className="text-sm tabular-nums">Đã lưu {count}/{files.length} {label}</span>
      <button type="button" className="study-btn w-full sm:w-auto" onClick={toggleDownload}>
        <Icon size={17} aria-hidden="true"/>{action}
      </button>
    </div>
    <p className="mt-2 text-sm text-ink-muted empty:hidden" role="status">{message || (!busy && complete ? 'Đã lưu đủ ' + label + ' để học ngoại tuyến.' : '')}</p>
  </section>;
}
