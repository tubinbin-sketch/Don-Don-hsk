import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { ArrowLeft, BookmarkPlus, Check, Search, Volume2, X } from 'lucide-react';
import type { VocabSlide } from '../../data/chineseData';
import type { ReadingPassage } from '../../data/readingLibrary';
import { lookupEntry } from '../../utils/dictionaryClient';
import { levelLabel, type DictEntry } from '../../utils/dictionarySearch';
import { loadStoredSrsRecords } from '../../utils/hskStudyHelpers';
import { saveLearningReturnContext } from '../../utils/learningReturnContext';
import { readingMeaning, readingSpan } from '../../utils/readingWord';
import { cancelChineseSpeech, speakChinese } from '../../utils/speech';
import { alignPinyinToChars } from '../../utils/pinyinSyllables';
import { analyzeConnectedTones } from '../../utils/toneSandhi';
import { contextualPlaybackText } from '../../utils/polyphonicTts';
import { flashcardPath } from '../../utils/flashcardLink';
import { findSrsRecordForHanzi, quickAddWordToPersonalFlashcards } from '../../utils/unifiedVocab';
import { ReadingQuestion } from './ReadingQuestion';

export interface ReadingDeckProps {
  slides: VocabSlide[];
  onAddSlides: (slides: VocabSlide[]) => void;
}

// Use the occurrence tapped by the learner. 行 can have two readings even
// within the same line, and its standalone reading may be the wrong one.
function readingAt(line: ReadingPassage['lines'][number], from: number, word: string) {
  const chars = Array.from(line.hanzi);
  const isHan = (ch: string) => /[\u3400-\u9fff]/.test(ch);
  const pinyin = alignPinyinToChars(line.pinyin, chars.filter(isHan).length);
  const start = chars.slice(0, from).filter(isHan).length;
  const end = start + Array.from(word).length;
  const spoken = pinyin && analyzeConnectedTones(line.hanzi, pinyin).spoken;
  return {
    lexical: pinyin?.slice(start, end).join(' '),
    sample: contextualPlaybackText(word, line.hanzi, spoken?.slice(start, end).join(' ')),
  };
}

interface Selection {
  line: number;
  index: number;
  word: string;
  start: number;
  single: boolean;
}

export function ReadingPassageView({ passage, next, onOpen, slides, onAddSlides }: ReadingDeckProps & {
  passage: ReadingPassage;
  next?: ReadingPassage;
  onOpen: (passage?: ReadingPassage) => void;
}) {
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  // The reader is keyed by passage. A lookup and a hint toggle can happen
  // before React Router commits either change, so merge into the latest edit.
  const latest = useRef(params);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [entry, setEntry] = useState<DictEntry | null | undefined>();
  const [records, setRecords] = useState(() => loadStoredSrsRecords(slides));
  const saved = entry && findSrsRecordForHanzi(entry.hanzi, slides, records, entry.wordId, entry.pinyin);
  const [resumeLine] = useState(() => Number(params.get('cau')) - 1);
  const start = useRef<HTMLDivElement>(null);
  const showPinyin = params.get('pinyin') !== '0';
  const showMeaning = params.get('dich') !== '0';

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const line = start.current?.querySelector<HTMLElement>(`[data-line="${resumeLine}"]`);
      (line ?? start.current)?.scrollIntoView({ behavior: 'instant', block: line ? 'center' : 'start' });
    });
    return () => cancelAnimationFrame(frame);
  }, [resumeLine]);

  // A slow dictionary response must never overwrite a later tap or reopen a dismissed panel.
  useEffect(() => {
    if (!selection) return;
    let active = true;
    const singleChar = Array.from(passage.lines[selection.line].hanzi)[selection.index];
    const word = selection.single ? singleChar : selection.word;
    const { lexical } = readingAt(passage.lines[selection.line], selection.single ? selection.index : selection.start, word);
    async function fetchEntry() {
      const result = await lookupEntry(word, undefined, lexical);
      if (!active) return;
      if (!result && word !== singleChar) {
        setSelection(prev => prev && { ...prev, single: true });
      } else {
        setEntry(result);
      }
    }
    void fetchEntry().catch(() => { if (active) setEntry(null); });
    return () => { active = false; };
  }, [selection, passage]);

  const update = (key: 'pinyin' | 'dich' | 'cau', value: string) => {
    const revised = new URLSearchParams(latest.current);
    revised.set(key, value);
    latest.current = revised;
    setParams(revised, { replace: true, preventScrollReset: true });
  };
  const toggleHint = (key: 'pinyin' | 'dich') => update(key, latest.current.get(key) === '0' ? '1' : '0');

  function saveWord() {
    if (!selection || !entry || saved) return;
    const line = passage.lines[selection.line];
    const result = quickAddWordToPersonalFlashcards({
      hanzi: entry.hanzi, pinyin: entry.pinyin, hanViet: entry.hanViet,
      meaning: readingMeaning(entry), hskLevel: levelLabel(entry.level),
      wordId: entry.wordId, numericPinyin: entry.numericPinyin, sourceLabel: passage.titleVi,
      exampleHanzi: line.hanzi, examplePinyin: line.pinyin, exampleMeaning: line.meaning,
    }, slides, onAddSlides);
    if (result.slide) setRecords(loadStoredSrsRecords(slides));
  }

  const remember = () => saveLearningReturnContext({
    path: location.pathname + '?' + latest.current.toString(), label: passage.titleVi,
    subtitle: selection ? `Câu ${selection.line + 1}` : undefined,
  });
  return (
    <div className="reader-page mx-auto max-w-3xl scroll-mt-20" data-testid="reading-passage-view" ref={start}
      onKeyDown={event => { if (event.key === 'Escape') setSelection(null); }}>
      <div className="reader-tools">
        <button type="button" onClick={() => onOpen()}><ArrowLeft size={17}/> Danh sách bài</button>
        <div role="group" aria-label="Gợi ý khi đọc">
          <button type="button" aria-pressed={showPinyin} onClick={() => toggleHint('pinyin')}>
            {showPinyin && <Check size={15}/>} Pinyin
          </button>
          <button type="button" aria-pressed={showMeaning} onClick={() => toggleHint('dich')}>
            {showMeaning && <Check size={15}/>} Bản dịch
          </button>
        </div>
      </div>
      <header className="reader-title">
        <p className="text-sm text-primary-text font-medium">HSK {passage.levels.join('–')} · {passage.lines.length} câu</p>
        <h2 lang="zh-Hans" className="font-hanzi text-3xl font-semibold my-2">{passage.title}</h2>
        <p>{passage.titleVi}{passage.author ? ' · ' + passage.author : ''}</p>
        <p className="mt-3 text-sm text-ink-muted">Chạm vào chữ để tra từ. Cuối bài có một câu hỏi đọc hiểu.</p>
      </header>
      <ol className="reader-lines">
        {passage.lines.map((line, li) => {
          const active = selection?.line === li ? selection : null;
          const chars = Array.from(line.hanzi);
          const word = active && (active.single ? chars[active.index] : active.word);
          const from = active ? active.single ? active.index : active.start : -1;
          const sample = word && readingAt(line, from, word).sample;
          return (
            <li key={li} data-line={li}>
              <div className="reader-line">
                <div className="min-w-0">
                  <p lang="zh-Hans" className="reader-zh font-hanzi">
                    {chars.map((ch, ci) => /\p{Script=Han}/u.test(ch) ? (
                      <button type="button" key={ci} aria-pressed={!!word && ci >= from && ci < from + Array.from(word).length}
                        onClick={() => {
                          if (active?.index === ci) { setSelection(null); return; }
                          setEntry(undefined);
                          setSelection({ ...readingSpan(line.hanzi, ci), index: ci, line: li, single: false });
                          update('cau', String(li + 1));
                        }}>{ch}</button>
                    ) : ch)}
                  </p>
                  {showPinyin && <p className="text-primary-text text-sm leading-relaxed" lang="zh-Latn-pinyin">{line.pinyin}</p>}
                  {showMeaning && <p className="mt-1 leading-relaxed text-ink-muted">{line.meaning}</p>}
                </div>
                <button type="button" className="reader-listen" onClick={() => speakChinese(line.hanzi)} aria-label={`Nghe câu ${li + 1}`}>
                  <Volume2 size={18}/>
                </button>
              </div>
              {active && word && (
                <section className="reader-lookup" aria-label="Tra nhanh" data-testid="reading-lookup">
                  <div className="flex items-center gap-2">
                    <strong lang="zh-Hans" className="text-xl font-hanzi">{word}</strong>
                    <button type="button" className="reader-listen" aria-label={sample === word ? `Nghe ${word}` : `Nghe ${word} trong câu`} onClick={() => speakChinese(sample || word, undefined, sample === word ? entry?.pinyin : undefined)}><Volume2 size={17}/></button>
                    <button type="button" className="reader-listen ml-auto" aria-label="Đóng tra nhanh" onClick={() => { cancelChineseSpeech(); setSelection(null); }}><X size={17}/></button>
                  </div>
                  <div role="status">
                    {entry ? <>
                      <p className="text-sm text-primary-text">{entry.pinyin}{entry.hanViet && ' · ' + entry.hanViet}</p>
                      <p className="mt-1 leading-relaxed">{readingMeaning(entry)}</p>
                    </> : entry === undefined ? 'Đang tra…' : 'Chưa tìm thấy từ này.'}
                  </div>
                  {Array.from(active.word).length > 1 && <button type="button" className="reader-alternate"
                    onClick={() => { setEntry(undefined); setSelection({ ...active, single: !active.single }); }}>
                    {active.single ? 'Tra cả từ ' + active.word : 'Tra riêng chữ ' + chars[active.index]}
                  </button>}
                  <div className="reader-actions">
                    {entry && (saved
                      ? <Link className="reader-action" onClick={remember} to={flashcardPath(entry.hanzi, entry.pinyin)}><Check size={16}/> Đã lưu · Ôn ngay</Link>
                      : <button className="reader-action" type="button" onClick={saveWord}><BookmarkPlus size={16}/> Lưu Flashcard</button>)}
                    <Link className="inline-flex gap-1.5 items-center" onClick={remember} to={`/tu-dien?q=${encodeURIComponent(word)}`}><Search size={16}/> Tra chi tiết</Link>
                  </div>
                </section>
              )}
            </li>
          );
        })}
      </ol>
      <ReadingQuestion passage={passage} next={next} onNext={() => onOpen(next)} />
      {passage.note && <details className="mt-6 text-sm leading-relaxed">
        <summary className="font-semibold cursor-pointer">Ghi chú về bài đọc</summary>
        <p className="mt-2 text-ink-muted">{passage.note}</p>
      </details>}
    </div>
  );
}
