import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AudioLines, ChevronDown, Mic, Square, Volume2 } from 'lucide-react';
import { classifyMicError, MIC_ISSUE_TEXT, MicSession } from '../utils/micCapture';
import { cancelChineseSpeech, getLessonVoice, lessonRecording, subscribeSlideSettings, subscribeSpeakingState } from '../utils/speech';
import { pitchHint, pitchProfile, pitchTrace, type PitchProfile } from '../utils/toneShape';

type Phase = 'loading' | 'idle' | 'opening' | 'recording' | 'measuring';

// A word and its example may both have a practice panel open.
const practiceListeners = new Set<() => void>();
export function interruptPractice() {
  practiceListeners.forEach(stop => stop());
}
export function onPracticeInterrupt(stop: () => void) {
  practiceListeners.add(stop);
  return () => { practiceListeners.delete(stop); };
}

async function measure(blob: Blob, count: number) {
  const decoder = new OfflineAudioContext(1, 1, 16000);
  const audio = await decoder.decodeAudioData(await blob.arrayBuffer());
  if (audio.duration > 4) return null;
  return pitchProfile(pitchTrace(audio.getChannelData(0), audio.sampleRate), count);
}

function Contour({ model, attempt }: { model: PitchProfile; attempt: PitchProfile | null }) {
  const range = Math.max(5, ...model.points.map(Math.abs), ...(attempt?.points.map(Math.abs) ?? []));
  const line = (p: PitchProfile) => p.points.map((v, i) =>
    [8 + i * 22, 44 - v * 36 / range].join(',')
  ).join(' ');
  return <figure className="mx-auto w-full max-w-sm">
    <svg className="w-full" viewBox="0 0 280 88" role="img"
      aria-label={attempt ? 'Đường cao độ tương đối của mẫu và bản thu từ đầu đến cuối' : 'Đường cao độ tương đối của mẫu từ đầu đến cuối'}
      fill="none" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round">
      <path d="M8 44H272M96 6V82M184 6V82" stroke="var(--token-border)" strokeWidth="1"/>
      {attempt && <polyline className="text-primary-text" stroke="currentColor" points={line(attempt)} />}
      <polyline className="text-ink" stroke="currentColor" strokeDasharray="5 5" points={line(model)}/>
    </svg>
    <figcaption className="flex flex-wrap justify-center gap-x-4">
      <span className="text-ink"><span aria-hidden>┄ </span>Mẫu trong bài</span>
      {attempt && <span className="text-primary-text"><span aria-hidden>━ </span>Bạn</span>}
    </figcaption>
  </figure>;
}

/** A separate, explicit attempt: no speech recognizer and no upload of learner audio. */
function LocalPractice({ url, count }: { url: string; count: number }) {
  const [phase, setPhase] = useState<Phase>('loading');
  const [message, setMessage] = useState('');
  const [model, setModel] = useState<PitchProfile | null>(null);
  const [attempt, setAttempt] = useState<PitchProfile | null>(null);
  const [recording, setRecording] = useState('');
  const [playing, setPlaying] = useState('');
  const player = useRef<HTMLAudioElement | null>(null);
  const mic = useRef<MicSession | null>(null);
  const timer = useRef(0);
  const generation = useRef(0);

  function pause() {
    player.current?.pause();
    player.current = null;
    setPlaying('');
  }

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function prepare() {
      try {
        const response = await fetch(url, { signal });
        if (!response.ok) throw new Error();
        const reference = await measure(await response.blob(), count);
        if (signal.aborted) return;
        setModel(reference);
        if (!reference) setMessage('Chưa đo được cao độ bản mẫu. Bạn có thể nghe và nhắc lại.');
      } catch {
        if (!signal.aborted) setMessage('Chưa mở được mẫu để so cao độ. Kiểm tra gói ngoại tuyến hoặc thử trình duyệt khác.');
      } finally {
        if (!signal.aborted) setPhase('idle');
      }
    }
    void prepare();
    return () => controller.abort();
  }, [url, count]);

  useEffect(() => {
    const stop = () => {
      generation.current++;
      window.clearTimeout(timer.current);
      mic.current?.release();
      mic.current = null;
      player.current?.pause();
      player.current = null;
    };
    const interrupt = () => {
      stop();
      setPlaying('');
      setPhase(p => p === 'loading' ? p : 'idle');
    };
    const hide = () => { if (document.hidden) interrupt(); };
    const unsubscribe = subscribeSpeakingState(speaking => { if (speaking) interrupt(); });
    const unregister = onPracticeInterrupt(interrupt);
    document.addEventListener('visibilitychange', hide);
    return () => {
      unsubscribe();
      unregister();
      document.removeEventListener('visibilitychange', hide);
      stop();
    };
  }, []);
  useEffect(() => () => { if (recording) URL.revokeObjectURL(recording); }, [recording]);

  function play(src: string) {
    interruptPractice();
    if (playing === src) return;
    cancelChineseSpeech();
    const audio = new Audio(src);
    player.current = audio;
    setPlaying(src);
    audio.onended = () => { if (player.current === audio) pause(); };
    void audio.play().catch(() => {
      if (player.current !== audio) return;
      pause();
      setMessage('Chưa phát được âm thanh. Thử lại sau khi kiểm tra trình duyệt.');
    });
  }

  async function finish() {
    const active = mic.current;
    if (!active || !model) return;
    const run = generation.current;
    window.clearTimeout(timer.current);
    mic.current = null;
    setPhase('measuring');
    try {
      const clip = await active.stop();
      if (run !== generation.current) return;
      if (!clip?.size) { setMessage('Chưa có âm thanh. Kiểm tra micro rồi thử lại.'); return; }
      setRecording(URL.createObjectURL(clip));
      const profile = await measure(clip, count);
      if (run !== generation.current) return;
      if (!profile) { setMessage('Chưa nghe rõ cao độ. Hãy đọc trọn một lần, gần micro hơn.'); return; }
      const hint = pitchHint(model, profile);
      if (hint) setAttempt(profile);
      setMessage(hint ?? 'Độ dài hai lượt quá khác nhau. Nghe mẫu rồi đọc một lần với tốc độ tương tự.');
    } catch {
      if (run === generation.current) setMessage('Trình duyệt chưa đo được cao độ bản thu này.');
    } finally {
      if (run === generation.current) setPhase('idle');
    }
  }

  async function start() {
    cancelChineseSpeech();
    interruptPractice();
    setAttempt(null);
    setMessage('');
    setRecording('');
    if (typeof MediaRecorder === 'undefined') { setMessage(MIC_ISSUE_TEXT.unsupported); return; }
    const run = ++generation.current;
    setPhase('opening');
    try {
      const input = await MicSession.open(() => {}, () => { if (run === generation.current) void finish(); });
      if (run !== generation.current || document.hidden) { input.release(); return; }
      mic.current = input;
      setPhase('recording');
      timer.current = window.setTimeout(finish, 3500);
    } catch (error) {
      if (run !== generation.current) return;
      setPhase('idle');
      setMessage(MIC_ISSUE_TEXT[classifyMicError(error)]);
    }
  }

  const action = 'inline-flex items-center justify-center gap-1.5 rounded-xl bg-surface border border-border min-h-10 px-2 font-semibold text-ink disabled:opacity-50';
  const playback = (src: string, name: string) =>
    <button type="button" disabled={phase !== 'idle'} className={action} onClick={() => play(src)}>
      {playing === src ? <><Square size={15}/>Dừng nghe</> : <><Volume2 size={15}/>{name}</>}
    </button>;
  return <div className="rounded-2xl bg-surface-2 p-3 text-left text-xs leading-relaxed text-ink-muted space-y-2">
    {model && <Contour model={model} attempt={attempt}/>}
    <p role="status" className="text-sm text-ink">{phase === 'loading' ? 'Đang đo bản mẫu…'
      : phase === 'opening' ? 'Đang mở micro…' : phase === 'recording' ? 'Đang thu, hãy đọc một lần.'
      : phase === 'measuring' ? 'Đang so cao độ…' : message || 'Nghe mẫu, sau đó thu giọng của bạn trong tối đa 3,5 giây.'}</p>
    <div className="flex flex-wrap items-center gap-2">
      {playback(url, 'Nghe mẫu')}
      {model && <button type="button" data-testid="pitch-record" disabled={phase !== 'idle' && phase !== 'recording'}
        onClick={phase === 'recording' ? finish : start}
        className="inline-flex items-center gap-1.5 min-h-10 px-3 rounded-xl font-semibold bg-primary text-on-primary disabled:opacity-50">
        {phase === 'recording' ? <><Square size={15}/>Dừng thu</> : <><Mic size={15}/>{recording ? 'Thu lại' : 'Thu để so'}</>}
      </button>}
      {recording && playback(recording, 'Nghe mình')}
    </div>
    {model && <p>Chỉ so độ lên xuống tương đối, không chấm từng âm. Bản thu này được xử lý trên máy và xóa khi đóng.</p>}
  </div>;
}

export default function PitchComparison({ text, reading }: { text: string; reading?: string }) {
  const [open, setOpen] = useState(false);
  const pack = useSyncExternalStore(subscribeSlideSettings, getLessonVoice, getLessonVoice);
  const url = lessonRecording(text, pack, reading);
  const count = text.match(/\p{Script=Han}/gu)?.length ?? 0;
  if (!url || !count || count > 8 || text.trim() === '吗') return null;
  return <div className="min-w-0 text-center">
    <button type="button" data-testid="pitch-toggle" aria-expanded={open} onClick={() => setOpen(!open)}
      className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-primary-text">
      <AudioLines size={16}/>{reading ? "So cao độ âm " + reading : "So cao độ với mẫu"}<ChevronDown size={15} className={open ? 'rotate-180' : ''}/>
    </button>
    {open && <LocalPractice key={url} url={url} count={count}/>}
  </div>;
}
