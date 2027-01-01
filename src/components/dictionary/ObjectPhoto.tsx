import { useEffect, useRef, useState } from 'react';
import { speakChinese } from '../../utils/speech';

export function ObjectPhoto({ select }: { select: (word: string) => void }) {
  const [message, setMessage] = useState('');
  const [words, setWords] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const request = useRef(0);
  useEffect(() => () => { request.current++; }, []);
  async function scan(file: File) {
    const id = ++request.current;
    setWords([]);
    if (file.size > 5 * 1024 * 1024 || !['image/jpeg','image/png','image/webp'].includes(file.type)) {
      setBusy(false);
      setMessage('Chọn ảnh JPG, PNG hoặc WebP tối đa 5 MB.');
      return;
    }
    setBusy(true);
    setMessage('Đang nhận diện trên thiết bị…');
    try {
      const image = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 224;
      try {
        if (id !== request.current) return;
        const side = Math.min(image.width, image.height);
        canvas.getContext('2d')!.drawImage(image, (image.width-side)/2, (image.height-side)/2, side, side, 0, 0, 224, 224);
      } finally { image.close(); }
      const { identify } = await import('./vision');
      if (id !== request.current) return;
      const matches = await identify(canvas);
      if (id !== request.current) return;
      setWords(matches);
      setMessage(matches.length ? 'Có thể là… Chọn từ để tra nghĩa và Pinyin.' : 'Chưa nhận ra. Thử ảnh sáng hơn, đặt vật ở giữa khung.');
    } catch {
      if (id === request.current) setMessage('Không đọc được ảnh hoặc chưa tải được mô hình. Kiểm tra mạng rồi thử lại.');
    } finally {
      if (id === request.current) setBusy(false);
    }
  }
  return <details className="rounded-xl bg-surface-2 px-3 text-sm text-ink">
    <summary className="cursor-pointer py-3 font-semibold">Nhận diện đồ vật qua ảnh</summary>
    <div className="grid gap-2 pb-3">
      <p>Chọn ảnh một vật ở giữa khung. Ảnh ở lại trên máy. Lần đầu cần mạng để tải mô hình và bộ xử lý.</p>
      <label aria-busy={busy} className={`cursor-pointer rounded-xl bg-primary/10 p-3 text-center font-semibold focus-within:ring-2 ${busy ? 'opacity-70' : ''}`}>
        {busy ? 'Đang nhận diện…' : 'Chọn ảnh đồ vật'}
        <input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp"
          onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void scan(file); }}/>
      </label>
      <p role="status" aria-busy={busy}>{message}</p>
      {words.map(word => <div key={word} className="flex items-center gap-3">
        <button type="button" className="rounded-xl bg-primary/10 px-4 py-2 text-xl" lang="zh-Hans" onClick={() => select(word)}>{word}</button>
        <button type="button" className="p-3" onClick={() => speakChinese(word)}>Nghe <span lang="zh-Hans">{word}</span></button>
      </div>)}
    </div>
  </details>;
}
