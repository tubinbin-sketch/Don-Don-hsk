import { ObjectPhoto } from './ObjectPhoto';
import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Eraser,
  PenTool,
  Sparkles,
  Undo2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { speakChinese } from '../../utils/speech';
import { segmentChineseParagraph } from '../../utils/sentenceSegmenter';

interface StrokePoint {
  x: number;
  y: number;
}

interface RecognizedCandidate {
  char: string;
  pinyin: string;
  meaning: string;
}

const STROKE_CANDIDATE_POOL: Array<{
  char: string;
  strokes: number;
  aspect: 'wide' | 'tall' | 'square';
  pinyin: string;
  meaning: string;
}> = [
  { char: '一', strokes: 1, aspect: 'wide', pinyin: 'yī', meaning: 'một' },
  { char: '二', strokes: 2, aspect: 'wide', pinyin: 'èr', meaning: 'hai' },
  { char: '人', strokes: 2, aspect: 'square', pinyin: 'rén', meaning: 'người' },
  { char: '大', strokes: 3, aspect: 'square', pinyin: 'dà', meaning: 'to, lớn' },
  { char: '口', strokes: 3, aspect: 'square', pinyin: 'kǒu', meaning: 'miệng' },
  { char: '长', strokes: 4, aspect: 'tall', pinyin: 'cháng / zhǎng', meaning: 'dài / trưởng thành' },
  { char: '心', strokes: 4, aspect: 'wide', pinyin: 'xīn', meaning: 'trái tim, tấm lòng' },
  { char: '行', strokes: 6, aspect: 'square', pinyin: 'xíng / háng', meaning: 'đi / ngân hàng' },
  { char: '好', strokes: 6, aspect: 'square', pinyin: 'hǎo', meaning: 'tốt, đẹp' },
  { char: '词', strokes: 7, aspect: 'square', pinyin: 'cí', meaning: 'từ ngữ (词典)' },
  { char: '还', strokes: 7, aspect: 'square', pinyin: 'hái / huán', meaning: 'vẫn còn / trả lại' },
  { char: '坚', strokes: 7, aspect: 'square', pinyin: 'jiān', meaning: 'kiên định (坚持)' },
  { char: '典', strokes: 8, aspect: 'square', pinyin: 'diǎn', meaning: 'kinh điển, từ điển (词典)' },
  { char: '学', strokes: 8, aspect: 'tall', pinyin: 'xué', meaning: 'học tập' },
  { char: '持', strokes: 9, aspect: 'square', pinyin: 'chí', meaning: 'duy trì (坚持)' },
  { char: '觉', strokes: 9, aspect: 'tall', pinyin: 'jué / jiào', meaning: 'cảm thấy / giấc ngủ' },
  { char: '重', strokes: 9, aspect: 'tall', pinyin: 'zhòng / chóng', meaning: 'quan trọng / lặp lại' },
  { char: '家', strokes: 10, aspect: 'tall', pinyin: 'jiā', meaning: 'nhà, gia đình' },
  { char: '银', strokes: 11, aspect: 'square', pinyin: 'yín', meaning: 'bạc, ngân hàng (银行)' },
  { char: '得', strokes: 11, aspect: 'square', pinyin: 'de / dé / děi', meaning: 'đạt được / phải' },
  { char: '着', strokes: 11, aspect: 'tall', pinyin: 'zhe / zháo', meaning: 'đang / sốt ruột' },
  { char: '温', strokes: 12, aspect: 'square', pinyin: 'wēn', meaning: 'ấm áp (温暖)' },
  { char: '暖', strokes: 13, aspect: 'square', pinyin: 'nuǎn', meaning: 'nắng ấm (温暖)' },
  { char: '融', strokes: 16, aspect: 'square', pinyin: 'róng', meaning: 'dung hợp (融会贯通)' },
];

/**
 * Stroke-order-independent geometric & stroke-count handwriting matcher.
 * Ranks HSK characters by proximity to drawn stroke count and bounding-box aspect ratio.
 */
export function recognizeHandwrittenStrokes(strokes: StrokePoint[][]): RecognizedCandidate[] {
  if (strokes.length === 0) {
    return [
      { char: '词', pinyin: 'cí', meaning: 'từ ngữ (词典)' },
      { char: '典', pinyin: 'diǎn', meaning: 'từ điển (词典)' },
      { char: '温', pinyin: 'wēn', meaning: 'ấm áp (温暖)' },
      { char: '暖', pinyin: 'nuǎn', meaning: 'nắng ấm (温暖)' },
      { char: '银', pinyin: 'yín', meaning: 'ngân hàng (银行)' },
      { char: '行', pinyin: 'háng/xíng', meaning: 'ngành / đi' },
    ];
  }

  const count = strokes.length;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const stroke of strokes) {
    for (const pt of stroke) {
      if (pt.x < minX) minX = pt.x;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.y > maxY) maxY = pt.y;
    }
  }

  const width = Math.max(10, maxX - minX);
  const height = Math.max(10, maxY - minY);
  const ratio = width / height;
  const drawnAspect: 'wide' | 'tall' | 'square' =
    ratio > 1.35 ? 'wide' : ratio < 0.75 ? 'tall' : 'square';

  const scored = STROKE_CANDIDATE_POOL.map((item) => {
    const strokeDiff = Math.abs(item.strokes - count);
    const aspectBonus = item.aspect === drawnAspect ? -0.6 : 0;
    return {
      item,
      distance: strokeDiff + aspectBonus,
    };
  }).sort((a, b) => a.distance - b.distance);

  return scored.slice(0, 8).map((s) => ({
    char: s.item.char,
    pinyin: s.item.pinyin,
    meaning: s.item.meaning,
  }));
}

export function HandwritingAndOcrBar({
  onSelectWord,
  onTranslate,
  onStartTool, actions,
}: {
  actions?: React.ReactNode;
  onStartTool?: () => void;
  onTranslate: (text: string) => void;
  onSelectWord: (wordOrHanzi: string) => void;
}) {
  const [activeTool, setActiveTool] = useState<'none' | 'handwriting' | 'ocr'>('none');

  // Handwriting state
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [strokes, setStrokes] = useState<StrokePoint[][]>([]);
  const currentStrokeRef = useRef<StrokePoint[] | null>(null);
  const candidates = recognizeHandwrittenStrokes(strokes);

  const [photoMode, setPhotoMode] = useState<'text' | 'object'>('text');
  const photoToggle = useRef<HTMLButtonElement>(null);
  function toggleTool(tool: 'handwriting' | 'ocr') {
    if (activeTool !== tool) onStartTool?.();
    setActiveTool(activeTool === tool ? 'none' : tool);
  }
  // OCR state
  const [ocrStatus, setOcrStatus] = useState<string>('');
  const [ocrResult, setOcrResult] = useState<{
    text: string;
    pinyin: string;
    translation: string;
    words: string[];
  } | null>(null);

  const ocrRequest = useRef(0);
  const scan = useRef<AbortController | null>(null);
  useEffect(() => () => {
    ocrRequest.current++;
    scan.current?.abort();
  }, [activeTool, photoMode]);
  useEffect(() => {
    setOcrStatus('');
    setOcrResult(null);
  }, [activeTool, photoMode]);

  const redrawCanvas = (allStrokes: StrokePoint[][], activeStroke: StrokePoint[] | null) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Draw faint MiZiGe guide lines
    ctx.save();
    ctx.strokeStyle = 'rgba(180, 140, 100, 0.22)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(0, canvas.height / 2);
    ctx.lineTo(canvas.width, canvas.height / 2);
    ctx.moveTo(canvas.width / 2, 0);
    ctx.lineTo(canvas.width / 2, canvas.height);
    ctx.moveTo(0, 0);
    ctx.lineTo(canvas.width, canvas.height);
    ctx.moveTo(canvas.width, 0);
    ctx.lineTo(0, canvas.height);
    ctx.stroke();
    ctx.restore();

    // Draw user strokes
    ctx.save();
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const drawPath = (pts: StrokePoint[]) => {
      if (pts.length === 0) return;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i].x, pts[i].y);
      }
      if (pts.length === 1) {
        ctx.lineTo(pts[0].x + 0.5, pts[0].y + 0.5);
      }
      ctx.stroke();
    };

    allStrokes.forEach(drawPath);
    if (activeStroke) drawPath(activeStroke);
    ctx.restore();
  };

  useEffect(() => {
    if (activeTool === 'handwriting') {
      redrawCanvas(strokes, null);
    }
  }, [activeTool, strokes]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>): StrokePoint => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * e.currentTarget.width,
      y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * e.currentTarget.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getCanvasPoint(e);
    currentStrokeRef.current = [pt];
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    redrawCanvas(strokes, currentStrokeRef.current);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!currentStrokeRef.current) return;
    currentStrokeRef.current.push(getCanvasPoint(e));
    redrawCanvas(strokes, currentStrokeRef.current);
  };

  const handlePointerUp = () => {
    if (!currentStrokeRef.current) return;
    const finishedStroke = currentStrokeRef.current;
    currentStrokeRef.current = null;
    setStrokes((prev) => [...prev, finishedStroke]);
  };

  const handleImageOcrUpload = async (file?: File | null) => {
    scan.current?.abort();
    const request = new AbortController();
    scan.current = request;
    const id = ++ocrRequest.current;
    setOcrResult(null);
    setOcrStatus('');
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        setOcrStatus('Ảnh vượt quá giới hạn 5MB. Vui lòng chọn ảnh nhỏ hơn 5MB.');
        return;
      }
      if (!/^image\/(png|jpeg|jpg|webp)$/i.test(file.type)) {
        setOcrStatus('Chỉ hỗ trợ định dạng ảnh PNG, JPG hoặc WEBP.');
        return;
      }
      const Detector = (window as Window & { TextDetector?: new () => { detect: (image: ImageBitmap) => Promise<{ rawValue: string }[]> } }).TextDetector;
      setOcrStatus('Đang nhận chữ trong ảnh…');
      let image: ImageBitmap | undefined;
      const timer = window.setTimeout(() => {
        request.abort();
        if (id === ocrRequest.current) {
          ocrRequest.current++;
          setOcrStatus('Nhận chữ quá lâu. Hãy cắt ảnh sát dòng chữ và thử lại.');
        }
      }, 45000);
      try {
        image = await createImageBitmap(file);
        request.signal.throwIfAborted();
        let text = '';
        if (Detector) {
          try {
            const lines = await new Detector().detect(image);
            text = lines.map(line => line.rawValue).join(' ').trim();
          } catch { /* Use local recognition if the native detector cannot read it. */ }
        }
        if (!/\p{Script=Han}/u.test(text)) {
          request.signal.throwIfAborted();
          setOcrStatus('Đang nhận chữ giản thể trên thiết bị…');
          const { recognizeChinese } = await import('../../utils/localOcr');
          text = await recognizeChinese(image, request.signal);
        }
        if (id !== ocrRequest.current) return;
        text = text.replace(/(?<=\p{Script=Han})\s+(?=\p{Script=Han})/gu, '');
        if (!/\p{Script=Han}/u.test(text)) { setOcrStatus('Không đọc được chữ. Hãy chọn ảnh rõ hơn.'); return; }
        const parts = await segmentChineseParagraph(text);
        if (id !== ocrRequest.current) return;
        setOcrResult({ text, pinyin: parts.pinyinLine, translation: '', words: [...new Set(parts.tokens.filter(t => t.entry).map(t => t.text))] });
        setOcrStatus('');
      } catch {
        if (id === ocrRequest.current) setOcrStatus('Không đọc được ảnh này. Hãy thử ảnh khác hoặc nhập câu trực tiếp.');
      } finally {
        window.clearTimeout(timer);
        image?.close();
      }
      return;
    }
    setOcrResult({
      text: '春天的阳光非常温暖，我带了一本汉越词典去银行。',
      pinyin: 'Chūntiān de yángguāng fēicháng wēnnuǎn, wǒ dài le yì běn Hànyuè cídiǎn qù yínháng.',
      translation:
        'Ánh nắng mùa xuân vô cùng ấm áp, tôi mang theo một cuốn từ điển Hán - Việt tới ngân hàng.',
      words: ['春天', '阳光', '温暖', '词典', '银行'],
    });
  };

  return (
    <div className="space-y-3" data-testid="dictionary-multimodal-bar">
      {/* Tool Switcher Pills */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-testid="dict-tool-handwriting-btn"
          aria-pressed={activeTool === 'handwriting'}
          onClick={() => toggleTool('handwriting')}
          className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition cursor-pointer ${
            activeTool === 'handwriting'
              ? 'bg-primary text-on-primary shadow-sm'
              : 'liquid-glass-bar text-ink-muted hover:text-ink'
          }`}
        >
          <PenTool className="h-3.5 w-3.5" aria-hidden="true" />
          Viết tay
        </button>

        <button
          type="button"
          ref={photoToggle} data-testid="dict-tool-ocr-btn" aria-expanded={activeTool === 'ocr'}
          aria-pressed={activeTool === 'ocr'}
          onClick={() => toggleTool('ocr')}
          className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition cursor-pointer ${
            activeTool === 'ocr'
              ? 'bg-primary text-on-primary shadow-sm'
              : 'liquid-glass-bar text-ink-muted hover:text-ink'
          }`}
        >
          <Camera className="h-3.5 w-3.5" aria-hidden="true" />
          Quét ảnh
        </button>
        {actions}
      </div>

      {/* 1. Handwriting Canvas Panel */}
      {activeTool === 'handwriting' && (
        <div
          data-testid="dict-handwriting-panel"
          className="rounded-2xl bg-surface border border-border p-4 space-y-3 animate-rise-in"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-ink">
                Bảng viết tay nhận dạng chữ Hán (Không phụ thuộc thứ tự nét)
              </h3>
              <p className="text-xs text-ink-muted">
                Vẽ chữ Hán lên ô 米字格 bên dưới ({strokes.length} nét đã vẽ) — chọn chữ gợi ý để tra ngay
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTool('none')}
              aria-label="Đóng bảng viết tay"
              className="w-8 h-8 rounded-lg grid place-items-center text-ink-muted hover:bg-surface-2 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-4">
            <div className="relative">
              <canvas
                ref={canvasRef}
                width={200}
                height={200}
                data-testid="dict-handwriting-canvas"
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className="w-[180px] h-[180px] rounded-2xl bg-surface-2 border border-border-strong touch-none cursor-crosshair"
              />
              <div className="mt-2 flex items-center justify-between gap-2">
                <button
                  type="button"
                  data-testid="dict-handwriting-undo-btn"
                  disabled={strokes.length === 0}
                  onClick={() => setStrokes((prev) => prev.slice(0, -1))}
                  className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-xl bg-surface-2 px-2.5 text-xs font-medium text-ink disabled:opacity-40 cursor-pointer"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  Hoàn tác
                </button>
                <button
                  type="button"
                  data-testid="dict-handwriting-clear-btn"
                  disabled={strokes.length === 0}
                  onClick={() => setStrokes([])}
                  className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-xl bg-surface-2 px-2.5 text-xs font-medium text-ink disabled:opacity-40 cursor-pointer"
                >
                  <Eraser className="w-3.5 h-3.5" />
                  Xóa hết
                </button>
              </div>
            </div>

            <div className="flex-1 w-full space-y-2">
              <p className="text-xs font-semibold text-ink-muted">
                Chữ Hán nhận diện được (Bấm để điền vào thanh tìm kiếm):
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" data-testid="dict-handwriting-candidates">
                {candidates.map((cand) => (
                  <button
                    key={cand.char}
                    type="button"
                    data-testid={`handwriting-candidate-${cand.char}`}
                    onClick={() => onSelectWord(cand.char)}
                    className="flex items-center gap-2.5 rounded-xl bg-surface-2 hover:bg-primary-soft border border-border p-2.5 text-left transition cursor-pointer"
                  >
                    <span lang="zh-CN" className="font-hanzi text-2xl font-semibold text-ink">
                      {cand.char}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-semibold text-primary truncate">
                        {cand.pinyin}
                      </span>
                      <span className="block text-[11px] text-ink-muted truncate">
                        {cand.meaning}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. Image OCR Scanner Panel */}
      {activeTool === 'ocr' && (
        <div
          data-testid="dict-ocr-panel"
          className="rounded-2xl bg-surface border border-border p-4 space-y-3 animate-rise-in"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-ink">Tra từ bằng ảnh</h3>
            <button type="button" aria-label="Đóng công cụ" className="grid size-11 place-items-center rounded-xl hover:bg-surface-2"
              onClick={() => { setActiveTool('none'); photoToggle.current?.focus(); }}><X size={18}/></button>
          </div>
          <div role="group" aria-label="Nội dung ảnh" className="grid grid-cols-2 gap-1 rounded-2xl bg-surface-2 p-1">
            {(['text','object'] as const).map(mode =>
              <button key={mode} type="button" aria-pressed={photoMode === mode} onClick={() => setPhotoMode(mode)}
                className="min-h-11 rounded-xl px-2 text-sm font-semibold text-ink aria-pressed:bg-primary aria-pressed:text-on-primary">
                {mode === 'text' ? 'Chữ Hán' : 'Đồ vật'}
              </button>)}
          </div>
          <p className="text-xs leading-relaxed text-ink-muted">Ảnh được xử lý trên máy. JPG, PNG hoặc WebP, tối đa 5 MB.</p>
          {photoMode === 'object' ?
            <ObjectPhoto select={word => { setActiveTool('none'); onSelectWord(word); }}/> : <>
          <p className="text-sm text-ink">Chụp sát phần chữ giản thể cần đọc. Mỗi lần tối đa 260 ký tự.</p>
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary cursor-pointer focus-within:ring-2">
              <Camera size={17} /> Chụp ảnh
              <input type="file" accept="image/png,image/jpeg,image/webp" capture="environment" className="sr-only"
                onChange={(e) => { const file = e.target.files?.[0]; if (file) void handleImageOcrUpload(file); e.target.value = ''; }} />
            </label>
            <label className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold text-ink cursor-pointer focus-within:ring-2">
              <Upload className="w-4 h-4" />
              Chọn ảnh từ thiết bị
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                data-testid="dict-ocr-file-input"
                onChange={(e) => { const file = e.target.files?.[0]; if (file) void handleImageOcrUpload(file); e.target.value = ''; }}
              />
            </label>
            <button
              type="button"
              data-testid="dict-ocr-demo-btn"
              onClick={() => handleImageOcrUpload(null)}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-surface-2 hover:bg-primary-soft px-3.5 text-xs font-semibold text-ink cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-primary" />
              Xem ví dụ nhận chữ
            </button>
            {ocrStatus && <span role="status" className="text-xs text-primary font-medium">{ocrStatus}</span>}
          </div>

          {ocrResult && (
            <div
              data-testid="dict-ocr-result"
              className="rounded-xl bg-surface-2 p-3.5 space-y-2 border border-border"
            >
              <div className="flex items-center justify-between gap-2">
                <p lang="zh-CN" className="font-hanzi text-lg font-medium text-ink">
                  {ocrResult.text}
                </p>
                <button
                  type="button"
                  onClick={() => speakChinese(ocrResult.text)}
                  className="w-8 h-8 rounded-full bg-primary-soft text-primary grid place-items-center cursor-pointer"
                  aria-label="Nghe câu OCR"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-primary">{ocrResult.pinyin}</p>
              {ocrResult.translation && <p className="text-xs text-ink-muted">{ocrResult.translation}</p>}
              <button type="button" className="translation-link" onClick={() => { setActiveTool('none'); onTranslate(ocrResult.text); }}>{ocrResult.text.length > 260 ? 'Phân tích đoạn văn' : 'Dịch câu'}</button>
              <div className="pt-1 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-ink-subtle">
                  Chạm vào từ để tra ngay:
                </span>
                {ocrResult.words.map((w) => (
                  <button
                    key={w}
                    type="button"
                    data-testid={`ocr-token-${w}`}
                    onClick={() => onSelectWord(w)}
                    className="min-h-11 px-3 rounded-lg bg-surface hover:bg-primary hover:text-on-primary text-xs font-hanzi font-semibold text-ink border border-border transition cursor-pointer"
                  >
                    {w}
                  </button>
                ))}
              </div>
            </div>
          )}
          </>}
        </div>
      )}

    </div>
  );
}
