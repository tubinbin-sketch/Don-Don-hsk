import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUpRight, BookOpen, Volume2, X } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { lookupEntry } from '../../utils/dictionaryClient';
import { lookupDestination } from '../../utils/lookupIntent';
import { readingMeaning } from '../../utils/readingWord';
import { cancelChineseSpeech, getSpeechGeneration, speakChinese } from '../../utils/speech';
import { offersSelectionLookup, selectedHanzi } from './selectionText';

const interactive = 'input,textarea,select,[contenteditable],[role="textbox"],dialog,[role="dialog"]';
const skip = interactive + ',button,a,[role="button"],[aria-hidden="true"],[data-no-lookup]';

function studySelection() {
  const selected = document.getSelection();
  if (!selected || selected.isCollapsed || selected.rangeCount !== 1) return null;
  const range = selected.getRangeAt(0);
  for (const node of [range.startContainer, range.endContainer]) {
    const element = node instanceof Element ? node : node.parentElement;
    if (!element?.closest('#studio') || element.closest(skip)) return null;
  }
  if (document.querySelector('dialog[open],[aria-modal="true"]:not([hidden])')) return null;
  const text = selectedHanzi(selected.toString());
  if (!text) return null;
  // Place the prompt away from the selection handles and native Copy menu.
  const rect = range.getBoundingClientRect();
  return { text, above: rect.top + rect.height / 2 > window.innerHeight / 2 };
}

type Gloss = { text: string; pinyin: string; meaning: string };

async function glosses(text: string): Promise<Gloss[]> {
  const entry = await lookupEntry(text);
  if (entry) return [{ text, pinyin: entry.pinyin, meaning: readingMeaning(entry) }];
  if (Array.from(text).length === 1) return [];
  const { segmentChineseParagraph } = await import('../../utils/sentenceSegmenter');
  const { tokens, knownWordCount } = await segmentChineseParagraph(text);
  return knownWordCount ? tokens : [];
}

function Meaning({ text }: { text: string }) {
  const [words, setWords] = useState<Gloss[] | null>(null);
  const [error, setError] = useState(false);
  const voice = useRef<number | null>(null);
  const target = lookupDestination(text);
  useEffect(() => {
    let current = true;
    glosses(text).then(data => { if (current) setWords(data); }, () => { if (current) setError(true); });
    return () => {
      current = false;
      if (getSpeechGeneration() === voice.current) cancelChineseSpeech();
    };
  }, [text]);
  return (
    <div className="px-3 pt-2 text-sm border-t border-border">
      <div className="space-y-2" role="status">
        {error ? 'Chưa tải được từ điển.' : !words ? 'Đang tra nghĩa…' : !words.length ? 'Chưa có nghĩa cho mục này.' :
          words.map(({ text: word, pinyin, meaning }, i) => (
            <p key={i}>
              {words.length > 1 && <strong className="mr-1 text-base font-hanzi" lang="zh-CN">{word} </strong>}
              {pinyin && <span className="mr-1 text-primary-text font-medium" lang="zh-Latn">{pinyin} </span>}
              <span>{meaning || 'Chưa có nghĩa'}</span>
            </p>
          ))}
      </div>
      <div className="flex flex-wrap justify-between gap-x-2 mt-1 text-primary-text font-semibold">
        <button type="button" className="min-h-11 flex items-center gap-1.5 cursor-pointer hover:underline"
          onClick={() => { speakChinese(text); voice.current = getSpeechGeneration(); }}>
          <Volume2 size={17} aria-hidden="true"/>Nghe
        </button>
        <Link className="min-h-11 flex items-center gap-1 hover:underline" to={target.path} state={target.state}>
          {target.state ? 'Dịch cả cụm' : 'Tra chi tiết'}<ArrowUpRight size={16} aria-hidden="true"/>
        </Link>
      </div>
    </div>
  );
}

function SelectionPrompt() {
  const [choice, setChoice] = useState<ReturnType<typeof studySelection>>(null);
  const [expanded, setExpanded] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let inside = false;
    function onSelection() {
      // Tapping our button can collapse a touch selection before click fires.
      if (panel.current && (inside || panel.current.contains(document.activeElement))) return;
      setChoice(studySelection());
      setExpanded(false);
    }
    function onPointer(event: PointerEvent) {
      inside = !!panel.current?.contains(event.target as Node);
      if (!inside) setChoice(null);
    }
    function onKey(event: KeyboardEvent) {
      if (!panel.current || event.isComposing || event.defaultPrevented) return;
      if (event.target instanceof Element && event.target.closest(interactive)) return;
      if (event.key === 'Escape') {
        event.stopPropagation();
        setChoice(null);
      } else if (event.altKey && event.key === 'Enter' && !event.ctrlKey && !event.metaKey) {
        event.preventDefault();
        trigger.current?.focus({ preventScroll: true });
        setExpanded(true);
      }
    }
    document.addEventListener('selectionchange', onSelection);
    document.addEventListener('pointerdown', onPointer, true);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('selectionchange', onSelection);
      document.removeEventListener('pointerdown', onPointer, true);
      document.removeEventListener('keydown', onKey);
    };
  }, []);
  if (!choice) return null;
  return createPortal(
    <aside ref={panel} data-testid="selection-lookup" aria-label="Tra nhanh phần đã chọn"
      onKeyDown={event => { if (event.key !== 'Escape') event.stopPropagation(); }}
      className={`fixed z-(--ds-z-sheet) left-1/2 -translate-x-1/2 max-w-[calc(100vw-1.5rem)] max-h-[55dvh] overflow-auto overscroll-contain rounded-2xl border border-border-strong bg-surface text-ink shadow-(--ds-shadow-overlay) [overflow-wrap:anywhere] ${expanded ? 'w-[23rem]' : 'w-max'} ${choice.above ? 'top-[calc(4.5rem+env(safe-area-inset-top))]' : 'bottom-[calc(5.25rem+env(safe-area-inset-bottom))] lg:bottom-6'}`}>
      <div className="flex items-center justify-between gap-1 p-1">
        <button ref={trigger} type="button" onClick={() => setExpanded(v => !v)} aria-expanded={expanded}
          aria-keyshortcuts="Alt+Enter" title="Tra nhanh (Alt + Enter)"
          className="flex flex-wrap min-w-0 items-center gap-x-2 px-2 min-h-11 rounded-xl hover:bg-primary-soft cursor-pointer font-semibold text-sm text-primary-text">
          <BookOpen size={16} aria-hidden="true"/>Tra nhanh
          <span className="text-lg font-hanzi text-ink" lang="zh-CN">{choice.text}</span>
        </button>
        <button type="button" className="grid size-11 place-items-center shrink-0 cursor-pointer hover:bg-surface-2 rounded-xl" aria-label="Đóng tra nhanh" onClick={() => setChoice(null)}>
          <X size={17} aria-hidden="true"/>
        </button>
      </div>
      {expanded && <Meaning key={choice.text} text={choice.text}/>}
    </aside>,
    document.body,
  );
}

export function SelectionLookup() {
  const { pathname, search, key } = useLocation();
  return offersSelectionLookup(pathname, search) ? <SelectionPrompt key={key}/> : null;
}
