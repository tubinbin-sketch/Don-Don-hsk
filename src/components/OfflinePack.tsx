import lessonTracks from '../data/lessonAudio.json';
import sceneTracks from '../data/sceneAudio.json';
import { useEffect, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { PICTURE_WORDS } from '../data/pictureWords';

const images = [...new Set(PICTURE_WORDS.map(p => p.image))];
const voices = [...new Set([
  ...Object.values(sceneTracks).map(name => '/voices/scenes/' + name + '.mp3'),
  ...Object.values(lessonTracks).flatMap(name => ['xiaoxiao', 'yunxi'].map(voice => '/voices/' + voice + '/' + name + '.mp3')),
])];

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
  useEffect(() => {
    const controller = new AbortController();
    session.current = controller;
    if ('caches' in window) {
      void caches.open(pack).then(cache => cache.keys()).then(keys => {
        const paths = new Set(keys.map(req => new URL(req.url).pathname));
        if (!controller.signal.aborted) saved(files.filter(url => paths.has(url)).length);
      }).catch(() => { /* report storage restrictions when requested */ });
    }
    return () => session.current?.abort();
  }, [files, pack]);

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
      const pending = files.slice();
      async function worker() {
        while (!signal.aborted && pending.length) {
          const url = pending.shift()!;
          try {
            if (!await cache.match(url)) {
              const res = await fetch(url, { signal });
              if (res.status !== 200 || !res.headers.get('content-type')?.startsWith(audio ? 'audio/' : 'image/')) continue;
              await cache.put(url, res);
            }
            if (!signal.aborted) saved(++count);
          } catch { /* A retry skips images already saved. */ }
        }
      }
      await Promise.all(Array.from({ length: 3 }, worker));
      if (!signal.aborted && count < files.length) info('Một số tệp chưa lưu được. Kiểm tra mạng và dung lượng rồi thử lại.');
    } catch {
      if (!signal.aborted) info(`Trình duyệt chưa cho phép lưu ${label} trên thiết bị này.`);
    } finally {
      if (!signal.aborted) loading(false);
    }
  }

  return <section className="rounded-2xl border border-border bg-surface p-5" aria-label={audio ? 'Phát âm ngoại tuyến' : 'Tranh ngoại tuyến'}>
    <h2 className="font-bold text-ink">{audio ? 'Nghe tiếng Trung khi mất mạng' : 'Học bằng tranh khi mất mạng'}</h2>
    <p className="my-2 text-sm text-ink-muted">{audio ? 'Lưu các bản đọc của bộ từ khởi đầu, cảnh 3D, trái cây và 30 hội thoại HSK 1–6 trên máy này, khoảng 6 MB.' : `Lưu ${files.length} tranh từ vựng trên máy này, khoảng 6 MB. Video và hội thoại AI vẫn cần mạng.`}</p>
    {busy && <progress className="study-progress" max={files.length} value={count} aria-label={'Đang lưu ' + label}/>}
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" className="study-btn" disabled={busy} onClick={download}>
        <Download size={17}/>{busy ? 'Đang tải…' : count === files.length ? 'Kiểm tra lại' : count ? 'Tải ' + label + ' còn thiếu' : audio ? 'Tải phát âm ngoại tuyến' : 'Tải tranh ngoại tuyến'}
      </button>
      <span className="text-sm">Đã lưu {count}/{files.length} {label}</span>
    </div>
    <p className="text-sm text-ink-muted" role="status">{message || (!busy && count === files.length ? 'Đã lưu đủ ' + label + ' để học ngoại tuyến.' : '')}</p>
  </section>;
}
