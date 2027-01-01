import { useEffect, useRef, useState } from 'react';
import { Mic, Square, Volume2 } from 'lucide-react';
import { MicSession, classifyMicError, MIC_ISSUE_TEXT } from '../../utils/micCapture';
import { alignPinyinToChars, getPinyinTone } from '../../utils/pinyinSyllables';
import { analyzeConnectedTones } from '../../utils/toneSandhi';
import { tonePlaybackText } from '../../utils/tonePlayback';
import { contourFeedback, gradeContour, pitchTrace, toneShape, toneAdvice } from '../../utils/toneShape';
import { cancelChineseSpeech, getSlowSpeechRate, speakChinese } from '../../utils/speech';

function line(points: number[]) {
  return points.map((n, i) => (10 + i * 65) + ',' + (45 - Math.max(-8, Math.min(8, n)) * 4.5)).join(' ');
}

export default function ToneCoach({ hanzi, pinyin, start = 0 }: { hanzi: string; pinyin: string; start?: number }) {
  const chars = hanzi.match(/\p{Script=Han}/gu) || [];
  const aligned = alignPinyinToChars(pinyin, chars.length);
  const [index, setIndex] = useState(start >= 0 && start < chars.length ? start : 0);
  const [scores, setScores] = useState<Record<number, number>>({});
  const weakest = Object.keys(scores).map(Number).sort((a, b) => scores[a] - scores[b])[0];
  if (!aligned?.length) return <button type="button" className="study-btn" onClick={() => speakChinese(hanzi)}>Nghe và nhắc lại</button>;
  const { citation: readings, spoken, connected, sandhiRules } = analyzeConnectedTones(hanzi, aligned);
  const active = index < chars.length ? index : 0;
  const changed = readings[active] !== spoken[active];
  const rule = changed && sandhiRules.find(r => r.startHanziIndex <= active && active <= r.endHanziIndex);
  const halfThird = !changed && connected[active] && active + 1 < spoken.length && getPinyinTone(readings[active]) === 3 &&
    [1, 2, 4].includes(getPinyinTone(spoken[active + 1]));
  return <div className="tone-coach">
    {chars.length > 1 && <div className="tone-chips" aria-label="Chọn âm để luyện">
      {chars.map((c,i) => <button type="button" key={i} aria-pressed={active === i} onClick={() => { cancelChineseSpeech(); setIndex(i); }}>
        <span className="font-hanzi" lang="zh-Hans">{c}</span> {readings[i]}{scores[i] != null && <small> · {scores[i]}/100</small>}
      </button>)}
    </div>}
    {chars.length > 1 && weakest != null && scores[weakest] < 80 && index !== weakest &&
      <button type="button" className="guided-skip" onClick={() => { cancelChineseSpeech(); setIndex(weakest); }}>Luyện lại âm {chars[weakest]} · {readings[weakest]}</button>}
    {rule && <p className="tone-hint">
      <strong lang="zh-Hans">{rule.phrase}</strong> · <span lang="zh-Latn">{rule.originalPinyin} → <strong>{rule.spokenPinyin}</strong></span>
      <br/>{rule.explanationVi}
    </p>}
    {halfThird && <p className="tone-hint">Khi đọc liền, hạ giọng ở <strong>{readings[active]}</strong> rồi nối ngay sang <strong>{spoken[active + 1]}</strong>. Khi luyện riêng, nâng giọng trở lại ở cuối âm.</p>}
    <PitchSample key={hanzi + active + readings[active]} glyph={chars[active]} reading={readings[active]}
      phrase={hanzi} contrast={changed || halfThird}
      report={score => setScores(prev => ({ ...prev, [active]: score }))}/>
  </div>;
}

function PitchSample({ glyph, reading, phrase, contrast, report }: {
  glyph: string; reading: string; phrase: string; contrast: boolean; report: (n: number) => void;
}) {
  const tone = getPinyinTone(reading);
  const sample = tone === 5 ? phrase : tonePlaybackText(phrase, glyph, reading);
  const [state, setState] = useState<'idle'|'opening'|'recording'|'decoding'>('idle');
  const [message, setMessage] = useState('');
  const [clip, setClip] = useState('');
  const [result, setResult] = useState<ReturnType<typeof gradeContour>>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const mic = useRef<MicSession | null>(null);
  const timer = useRef(0);
  const generation = useRef(0);
  useEffect(() => () => {
    generation.current++;
    cancelChineseSpeech();
    window.clearTimeout(timer.current);
    mic.current?.release();
  }, []);
  useEffect(() => () => { if (clip) URL.revokeObjectURL(clip); }, [clip]);

  async function finish() {
    const active = mic.current;
    if (!active) return;
    const run = generation.current;
    mic.current = null;
    window.clearTimeout(timer.current);
    setState('decoding');
    let context: AudioContext | undefined;
    try {
      const blob = await active.stop();
      if (run !== generation.current) return;
      if (!blob?.size) { setMessage('Chưa thu được âm thanh. Bạn có thể nghe và tự nhắc lại.'); return; }
      setClip(URL.createObjectURL(blob));
      if (tone === 5) return;
      context = new AudioContext();
      const buffer = await context.decodeAudioData(await blob.arrayBuffer());
      if (run !== generation.current) return;
      const score = gradeContour(pitchTrace(buffer.getChannelData(0), buffer.sampleRate), tone);
      setResult(score);
      if (score) report(score.score);
      if (!score) setMessage('Chưa nghe rõ cao độ. Đọc chậm một âm, gần mic hơn nhé.');
    } catch {
      if (run === generation.current) setMessage('Trình duyệt chưa phân tích được bản thu này.');
    } finally {
      void context?.close().catch(() => {});
      if (run === generation.current) setState('idle');
    }
  }

  async function start() {
    cancelChineseSpeech();
    audio.current?.pause();
    setClip(''); setResult(null); setMessage(''); setState('opening');
    const run = ++generation.current;
    try {
      const input = await MicSession.open(() => {}, () => { void finish(); });
      if (run !== generation.current) { input.release(); return; }
      mic.current = input;
      setState('recording');
      timer.current = window.setTimeout(finish, 3000);
    } catch (err) {
      if (run !== generation.current) return;
      setState('idle'); setMessage(MIC_ISSUE_TEXT[classifyMicError(err)]);
    }
  }

  return <>
    <p><strong>{contrast && 'Luyện riêng '}{reading} · {tone === 5 ? 'Thanh nhẹ' : 'Thanh ' + tone}</strong> · {toneAdvice[tone]}</p>
    {tone !== 5 && <svg viewBox="0 0 280 90" role="img" aria-label="Cao độ tương đối từ đầu đến cuối âm">
      <path d="M10 20H270M10 45H270M10 70H270" stroke="var(--token-border)" />
      <polyline points={line(toneShape[tone])} stroke="var(--token-primary-text)" strokeDasharray="6 6" />
      {result && <polyline points={line(result.points)} stroke="currentColor" />}
    </svg>}
    <p aria-live="polite">{message || (result ? 'Độ khớp đường giọng ' + result.score + '/100 · Nét liền là giọng bạn.' :
      tone === 5 ? 'Thanh nhẹ tùy ngữ cảnh, chỉ nghe đối chiếu.' : 'Nét đứt là mẫu. Điểm ước tính theo độ lên xuống khi đọc riêng một âm.')}</p>
    {result && <p className="tone-hint">{result.score >= 85 ? 'Đường giọng khá sát mẫu. Thử đọc lại trong cả câu.' : contourFeedback(tone, result.points)}</p>}
    <div className="guided-sound">
      <button type="button" disabled={state !== 'idle'} className="study-btn" onClick={() => { audio.current?.pause(); speakChinese(sample); }}>
        <Volume2 size={17}/>{sample === glyph ? 'Nghe ' + glyph : 'Nghe trong ngữ cảnh'}
      </button>
      {(contrast || tone === 5) && phrase !== glyph && <button type="button" disabled={state !== 'idle'} className="study-btn"
        onClick={() => { audio.current?.pause(); speakChinese(phrase, sample === glyph ? undefined : getSlowSpeechRate()); }}>
        <Volume2 size={17}/>{sample === glyph ? 'Nghe khi đọc liền' : 'Nghe chậm'}
      </button>}
      <button type="button" className="study-btn primary" disabled={state === 'opening' || state === 'decoding'}
        onClick={state === 'recording' ? finish : start}>
        {state === 'recording' ? <><Square size={16}/>Dừng thu</> : <><Mic size={16}/>{state === 'opening' ? 'Đang mở mic' : state === 'decoding' ? 'Đang đo' : 'Thu một âm'}</>}
      </button>
    </div>
    {clip && <audio aria-label="Bản thu một âm" ref={audio} controls src={clip} onPlay={cancelChineseSpeech}/>}
  </>;
}
