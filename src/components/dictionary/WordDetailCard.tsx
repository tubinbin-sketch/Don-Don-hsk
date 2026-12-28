import { WordModel } from '../toys/WordModel';
import React, { useEffect, useMemo, useState } from 'react';
import { convert } from 'pinyin-pro';
import {
  BookMarked,
  BookmarkPlus,
  BookOpen,
  Check,
  Compass,
  ExternalLink,
  Feather,
  History,
  Layers,
  Lightbulb,
  Link2,
  PenTool,
  Sparkles,
  ThumbsUp,
  Volume2,
} from 'lucide-react';
import {
  levelLabel,
  posLabels,
  type DictEntry,
} from '../../utils/dictionarySearch';
import { decomposeHanzi } from '../../utils/hanziSignals';
import {
  describeIdsStructure,
  getHanziDecompClient,
  type HanziCharInfo,
} from '../../utils/hanziDecompClient';
import { findGrammarForWord } from '../../utils/grammarSearch';
import { getSlowSpeechRate, speakChinese } from '../../utils/speech';
import { getToneReadingHint } from '../../utils/toneSandhi';
import { WordComparison } from './WordComparison';
import { HanziiLookup } from './HanziiLookup';
import { PinyinText } from '../lesson/LessonWordHero';
import { MiZiGeBackdrop } from '../ui/MiZiGe';
import { CURATED_LEXICON_ENTRIES, initLexiconIndexedDb } from '../../services/lexiconDb';
import { analyzePolyphonicWord } from '../../utils/polyphonicTts';
import {
  addMnemonicForWord,
  addWordToPersonalNotebook,
  getMnemonicsForWord,
  loadPersonalNotebooks,
  toggleUpvoteMnemonic,
  type MnemonicEntry,
  type PersonalNotebook,
} from '../../utils/notebooksAndTopics';
import { practicalChinese } from '../../data/practicalChinese';
import { characterOrigins, exchanges } from '../../data/wordUsage';
import { pictureByWord } from '../../data/pictureWords';
import { useWordImage } from '../../hooks/useWordImage';
import { ProgressiveImage } from '../ProgressiveImage';
import { getAuthBearerHeaders } from '../../utils/chineseEngine';
import { WordLearningActionBar } from '../ui/WordLearningActionBar';
import { getCanonicalHanzi, getCanonicalWordId, type UnifiedWordStatus } from '../../utils/unifiedVocab';

import type { VocabSlide } from '../../data/chineseData';

/** Some CVDICT rows include classifiers as a Vietnamese definition, e.g. LT:趟[tang4],次[ci4]. */
function formatDefinition(value: string) {
  if (!/^LT:/i.test(value)) return value.replace(/\[([A-Za-züÜ:]+[1-5])\]/g, (_, syllable: string) => `(${convert(syllable)})`);
  return value.replace(/^LT:\s*/i, 'Lượng từ ')
    .replace(/\[([A-Za-zü:]+[1-5])\]/g, (_, syllable: string) => ` (${convert(syllable)})`)
    .replace(/[,，]\s*/g, ', ');
}

export interface WordExample {
  hanzi: string;
  pinyin: string;
  meaning: string;
  source?: string;
  sourceUrl?: string;
  tatoebaId?: number;
}

export type DictExample = WordExample;

export type WordDetailTabId = 'vocab' | 'hanzi' | 'collocations' | 'examples' | 'mnemonics';

// This module is loaded only when the first word is opened.
if (typeof window !== 'undefined') void initLexiconIndexedDb().catch(() => {});

interface WordDetailCardProps {
  entry: DictEntry;
  slide?: VocabSlide;
  examples: WordExample[];
  related: DictEntry[];
  alreadyInDeck?: boolean;
  wordStatus?: UnifiedWordStatus;
  onQuickAddToFlashcards?: () => void;
  onAddToDeck?: () => void;
  onAddToFlashcards?: () => void;
  onPracticeWriting?: (hanzi: string) => void;
  onPractiseWriting?: () => void;
  onPracticeSpeaking?: () => void;
  onSelectWord: (hanzi: string) => void;
  onAnalyze?: (zh: string) => void;
  onOpenGrammarLibrary?: () => void;
  toneColors?: boolean;
}

const STROKE_DIGIT_NAMES: Record<string, string> = {
  '1': 'Ngang (一)',
  '2': 'Sổ (丨)',
  '3': 'Phẩy (丿)',
  '4': 'Chấm (丶)',
  '5': 'Gập (乙)',
};

export function WordDetailCard({
  entry,
  examples,
  related,
  alreadyInDeck,
  wordStatus,
  onQuickAddToFlashcards,
  onAddToDeck,
  onAddToFlashcards,
  onSelectWord,
  onPracticeWriting,
  onPractiseWriting,
  onPracticeSpeaking,
  onAnalyze,
  onOpenGrammarLibrary,
  toneColors = true,
}: WordDetailCardProps) {

  const [activeTab, setActiveTab] = useState<WordDetailTabId>('vocab');
  const [notebooks, setNotebooks] = useState<PersonalNotebook[]>(() => loadPersonalNotebooks());
  const [savedToast, setSavedToast] = useState<string>('');
  const [mnemonics, setMnemonics] = useState<MnemonicEntry[]>(() =>
    getMnemonicsForWord(entry.hanzi)
  );
  const [customMnemonicDraft, setCustomMnemonicDraft] = useState('');
  const [isGeneratingAiMnemonic, setIsGeneratingAiMnemonic] = useState(false);
  const [decompMap, setDecompMap] = useState<Map<string, HanziCharInfo>>(() => new Map());

  const canonicalHanzi = getCanonicalHanzi(entry.hanzi);
  const toneHint = getToneReadingHint(entry.hanzi, entry.pinyin);
  const lexicon = CURATED_LEXICON_ENTRIES[canonicalHanzi];
  const picture = pictureByWord.get(canonicalHanzi);
  const wikiImage = useWordImage(picture ? '' : canonicalHanzi);
  const { near, antonyms, measures } = practicalChinese(canonicalHanzi);
  const extraAntonyms = antonyms.filter(word => !lexicon?.antonyms.some(a => a.word === word));
  const extraMeasures = measures.filter(m => !lexicon?.classifiers.some(c => c.hanzi === m.char));
  const usage = exchanges.filter(item => item.words.includes(canonicalHanzi));

  const collocationPhrases = useMemo(() => {
    const word = entry.hanzi;
    const fromLexicon = lexicon?.collocations ?? [];
    const seen = new Set(fromLexicon.map((c) => c.pattern));
    const fromCompounds = [
      ...(lexicon?.compounds ?? []).map((c) => ({ word: c.word, pinyin: c.pinyin, meaning: c.meaning })),
      ...related.map((r) => ({ word: r.hanzi, pinyin: r.pinyin, meaning: r.meaning.split(';')[0] })),
    ].filter((c) => c.word !== word && c.word.includes(word) && !seen.has(c.word) && (seen.add(c.word), true));
    return { fromLexicon, fromCompounds: fromCompounds.slice(0, 12) };
  }, [entry.hanzi, lexicon, related]);

  const polyphonicInfo = useMemo(
    () => analyzePolyphonicWord(entry.hanzi),
    [entry.hanzi]
  );

  const matchedGrammar = useMemo(
    () => findGrammarForWord(entry.hanzi, 4),
    [entry.hanzi]
  );

  useEffect(() => {
    setMnemonics(getMnemonicsForWord(entry.hanzi));
    setSavedToast('');
    let active = true;
    getHanziDecompClient()
      .getCharsInfo(entry.hanzi)
      .then((map) => {
        if (active) setDecompMap(map);
      })
      .catch(() => {
        if (active) setDecompMap(new Map());
      });
    return () => {
      active = false;
    };
  }, [entry.hanzi]);

  const pos = posLabels(entry.pos);
  const meanings =
    entry.meaningsVi && entry.meaningsVi.length > 0
      ? entry.meaningsVi
      : entry.meaning
          .split(';')
          .map((m) => m.trim())
          .filter(Boolean);
  const englishMeanings = entry.meaningsEn || [];
  const v2Classifiers = entry.classifiers || [];
  const seeAlsoRefs = entry.seeAlso || [];

  const chars = Array.from(entry.hanzi);

  // Merge rich examples from LexiconEntry + Lesson examples
  const mergedExamples: WordExample[] = useMemo(() => {
    const out: WordExample[] = [...examples];
    const seen = new Set(out.map((e) => e.hanzi));
    if (picture && !seen.has(picture.example.hanzi)) {
      out.unshift({ ...picture.example, source: 'Don Don HSK · Học qua tranh' });
      seen.add(picture.example.hanzi);
    }
    if (lexicon) {
      for (const m of lexicon.meanings) {
        for (const ex of m.examples) {
          if (ex.zh && !seen.has(ex.zh)) {
            seen.add(ex.zh);
            out.push({
              hanzi: ex.zh,
              pinyin: ex.pinyin,
              meaning: ex.vi,
              source: 'Kho ngữ liệu HSK 3.0',
            });
          }
        }
      }
    }
    return out;
  }, [examples, lexicon, picture]);

  const otherExamples = picture ? mergedExamples.filter((example) => example.hanzi !== picture.example.hanzi) : mergedExamples;

  const handleSaveToNotebook = (notebookId: string) => {
    const updated = addWordToPersonalNotebook(notebookId, {
      hanzi: entry.hanzi,
      pinyin: entry.pinyin,
      hanViet: entry.hanViet,
      meaning: entry.meaning,
      hskLevel: levelLabel(entry.level),
      partOfSpeech: pos[0] || 'Từ vựng',
      exampleHanzi: mergedExamples[0]?.hanzi,
      examplePinyin: mergedExamples[0]?.pinyin,
      exampleMeaning: mergedExamples[0]?.meaning,
      addedAt: new Date().toISOString().slice(0, 10),
    });
    setNotebooks(updated);
    const targetNb = updated.find((n) => n.id === notebookId);
    setSavedToast(`Đã lưu “${entry.hanzi}” vào sổ tay "${targetNb?.name || 'Sổ tay'}"`);
  };

  const handleGenerateAiMnemonic = async () => {
    setIsGeneratingAiMnemonic(true);
    try {
      const headers = await getAuthBearerHeaders();
      const res = await fetch('/api/ai/mnemonic', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...headers,
        },
        body: JSON.stringify({
          hanzi: entry.hanzi,
          pinyin: entry.pinyin,
          sinoViet: entry.hanViet,
          meaning: entry.meaning,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.mnemonic) {
          setMnemonics(
            addMnemonicForWord({
              hanzi: entry.hanzi,
              content: data.mnemonic,
              isAiGenerated: true,
            })
          );
          setIsGeneratingAiMnemonic(false);
          return;
        }
      }
    } catch {
      // Fallback to local radical + Sino-Vietnamese story synthesizer
    }

    const charHint =
      lexicon?.characters
        .map(
          (c) =>
            `${c.char} (Bộ ${c.radical.name} ${c.radical.char} - ${c.radical.meaning})`
        )
        .join(' + ') || entry.hanzi;
    const fallbackStory = `Mẹo nhớ chiết tự (${entry.hanzi} - ${entry.pinyin}, Hán Việt: ${(entry.hanViet || '').toUpperCase()}): Kết hợp chiết tự ${charHint} để ghi nhớ nghĩa "${formatDefinition(meanings[0] || entry.meaning)}" ngay trong ngữ cảnh giao tiếp HSK.`;
    setMnemonics(
      addMnemonicForWord({
        hanzi: entry.hanzi,
        content: fallbackStory,
        isAiGenerated: true,
      })
    );
    setIsGeneratingAiMnemonic(false);
  };

  const handleAddCustomMnemonic = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customMnemonicDraft.trim()) return;
    setMnemonics(
      addMnemonicForWord({
        hanzi: entry.hanzi,
        content: customMnemonicDraft.trim(),
        isAiGenerated: false,
      })
    );
    setCustomMnemonicDraft('');
  };

  return (
    <article className="space-y-4" data-testid="dictionary-word-detail" data-layout="three-blocks">
      {/* 3. Word Result: Chữ Hán lớn, Pinyin, Hán Việt, nghĩa tiếng Việt, cấp HSK, từ loại */}
      <section
        aria-label="Thông tin từ"
        data-block="identity"
        className="rounded-3xl bg-surface border border-border p-4 sm:p-5 shadow-(--ds-shadow-card) flex flex-col gap-2"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <div className="flex max-w-full flex-wrap items-center gap-2" data-testid="dictionary-word-hanzi">
              {chars.map((ch, idx) => (
                <button
                  key={`${ch}-${idx}`}
                  type="button"
                  onClick={() => speakChinese(entry.hanzi)}
                  title={`Nghe phát âm ${entry.hanzi}`}
                  className="relative size-16 sm:size-20 rounded-2xl bg-surface-2 border border-border overflow-hidden grid place-items-center group cursor-pointer"
                >
                  <MiZiGeBackdrop />
                  <span
                    lang="zh-CN"
                    className="relative font-hanzi text-4xl sm:text-5xl font-semibold text-ink group-hover:text-primary transition-colors leading-none"
                  >
                    {ch}
                  </span>
                </button>
              ))}
            </div>

            <div className="flex min-w-0 flex-1 basis-48 flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-1 order-last">
                {entry.source === 'lesson' && (
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
                    Từ bài học
                  </span>
                )}
                <span className="px-2.5 py-0.5 rounded-full bg-primary-soft text-primary text-xs font-semibold">
                  {entry.hsk3 ? `HSK 3.0 · ${levelLabel(entry.hsk3)}` : levelLabel(entry.level)}
                </span>
                {entry.hsk2 && entry.hsk2 >= 1 && entry.hsk2 <= 6 && (
                  <span
                    data-testid="dict-detail-hsk2-badge"
                    className="px-2.5 py-0.5 rounded-full bg-surface-2 text-ink-muted text-xs font-medium"
                  >
                    HSK 2.0 · Cấp {entry.hsk2}
                  </span>
                )}
                {lexicon?.tocflLevel && (
                  <span className="px-2.5 py-0.5 rounded-full bg-surface-2 text-ink-muted text-xs font-medium">
                    TOCFL {lexicon.tocflLevel}
                  </span>
                )}
                {pos.map((label) => (
                  <span
                    key={label}
                    className="px-2.5 py-0.5 rounded-full bg-surface-2 text-ink-muted text-xs font-medium"
                  >
                    {label}
                  </span>
                ))}
                {(entry.traditional || (lexicon && lexicon.traditional !== lexicon.simplified)) && (
                  <span
                    lang="zh-Hant"
                    data-testid="dict-detail-traditional"
                    className="px-2.5 py-0.5 rounded-full bg-surface-2 text-ink-muted text-xs font-hanzi"
                  >
                    Phồn thể: {entry.traditional || lexicon?.traditional}
                  </span>
                )}
                {(lexicon?.isPolyphonic || polyphonicInfo.isPolyphonic) && (
                  <span
                    data-testid="dict-detail-polyphonic-badge"
                    className="px-2.5 py-0.5 rounded-full bg-gold/15 text-gold text-xs font-semibold"
                  >
                    Đa âm (多音字)
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <PinyinText
                  pinyin={entry.pinyin}
                  toneColors={toneColors}
                  className="text-xl sm:text-2xl font-bold text-primary break-words"
                />
                {entry.hanViet && (
                  <span
                    data-testid="dict-detail-hanviet"
                    className="text-sm font-semibold uppercase tracking-wide text-gold"
                  >
                    【{entry.hanViet}】
                  </span>
                )}
              </div>

              <p data-testid="dictionary-first-meaning" className="text-base sm:text-lg font-bold text-ink leading-snug">
                {canonicalHanzi === '还是' && entry.source !== 'lesson'
                  ? 'hay (hỏi lựa chọn) · vẫn · nên … thì hơn'
                  : formatDefinition(meanings[0] || entry.meaning)}
              </p>
              {lexicon?.pinyinNormalized && (
                <p className="text-[11px] text-ink-subtle max-lg:order-2">
                  Mã tra nhanh: <code className="font-mono">{lexicon.pinyinNormalized.noTone}</code> ·{' '}
                  <code className="font-mono">{lexicon.pinyinNormalized.numbered}</code> · viết tắt{' '}
                  <code className="font-mono">{lexicon.pinyinNormalized.initials}</code>
                </p>
              )}
            </div>
          </div>
        </div>
        {toneHint && (
          <details className="text-sm" data-testid="word-tone-hint">
            <summary className="cursor-pointer text-primary-text font-semibold py-2">
              {toneHint.spokenPinyin !== toneHint.originalPinyin
                ? 'Đọc liền · ' + toneHint.spokenPinyin
                : toneHint.ruleTitle}
            </summary>
            <p className="text-ink-muted pb-2">{toneHint.explanationVi}</p>
          </details>
        )}
        <WordComparison word={canonicalHanzi} onAnalyze={onAnalyze}/>
      </section>

      {/* 5. Word Learning Action System: 1 chạm Nghe, Luyện viết, Luyện nói, Lưu nhanh Flashcard, Kiểm tra SRS */}
      <section
        aria-label="Học từ này"
        data-block="actions"
        className="rounded-3xl bg-surface border border-border p-4 sm:p-5 shadow-(--ds-shadow-card) max-lg:p-3"
      >
        <div data-testid="dictionary-quick-actions" className="space-y-3">
          <WordLearningActionBar
            hanzi={entry.hanzi}
            status={
              wordStatus || {
                wordId: getCanonicalWordId(entry.hanzi),
                canonicalHanzi: getCanonicalHanzi(entry.hanzi),
                inDeck: Boolean(alreadyInDeck),
                deckSlide: null,
                learned: false,
                inFlashcards: false,
                inMistakeBook: false,
                isDueNow: false,
                reviewCount: 0,
                stage: alreadyInDeck ? 'learning' : 'unseen',
                stageLabel: alreadyInDeck ? 'Trong danh sách học' : 'Chưa học',
                srsRecord: null,
              }
            }
            onQuickAddToFlashcards={onQuickAddToFlashcards}
            onAddToDeck={onAddToDeck}
            onOpenFlashcards={onAddToFlashcards}
            onPracticeWriting={
              onPractiseWriting || onPracticeWriting
                ? () => {
                    if (onPractiseWriting) onPractiseWriting();
                    else if (onPracticeWriting) onPracticeWriting(entry.hanzi);
                  }
                : undefined
            }
            onPracticeSpeaking={onPracticeSpeaking}
          />

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <HanziiLookup word={entry.hanzi} />
            {notebooks.length > 0 && <span className="inline-flex items-center gap-1 font-semibold text-ink-muted">
              <BookmarkPlus className="w-4 h-4 text-primary" />
              Thêm vào sổ tay
            </span>}
            {notebooks.map((nb) => (
              <button
                key={nb.id}
                type="button"
                data-testid={`save-to-notebook-${nb.id}`}
                onClick={() => handleSaveToNotebook(nb.id)}
                className="inline-flex h-8 items-center gap-1 rounded-lg bg-surface-2 hover:bg-primary hover:text-on-primary px-2.5 text-xs font-medium text-ink border border-border transition cursor-pointer"
              >
                <span>+ {nb.name}</span>
              </button>
            ))}
            {savedToast && (
              <span
                data-testid="notebook-saved-toast"
                className="inline-flex items-center gap-1 text-xs font-semibold text-success"
              >
                <Check className="w-3.5 h-3.5" />
                {savedToast}
              </span>
            )}
          </div>
        </div>
      </section>

      <section aria-label="Chi tiết từ" data-block="details" className="rounded-3xl bg-surface border border-border p-5 sm:p-6 shadow-(--ds-shadow-card) space-y-5">
      {/* 4. Word Details: Giải thích cách dùng, ví dụ có Pinyin, bản dịch tiếng Việt, phát âm */}
      <div
        role="tablist"
        aria-label="Chi tiết học thuật của từ"
        data-testid="dict-detail-tabs"
        className="flex flex-wrap gap-1.5 border-b border-border pb-2.5"
      >
        {[
          { id: 'vocab' as const, label: 'Giải nghĩa & Ví dụ', icon: BookOpen },
          { id: 'hanzi' as const, label: `Hán tự & Lục thư (${chars.length})`, icon: Compass },
          {
            id: 'collocations' as const,
            label: `Kết hợp từ (${collocationPhrases.fromLexicon.length + collocationPhrases.fromCompounds.length})`,
            icon: Link2,
          },
          { id: 'examples' as const, label: `Tất cả câu ví dụ (${mergedExamples.length})`, icon: Layers },
          { id: 'mnemonics' as const, label: `Ngữ pháp & Mẹo nhớ (${matchedGrammar.length + mnemonics.length})`, icon: Lightbulb },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`dict-tab-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition cursor-pointer ${
                active
                  ? 'bg-primary text-on-primary shadow-sm'
                  : 'bg-surface-2 text-ink-muted hover:text-ink'
              }`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: TỪ VỰNG (NGHĨA VIỆT, TRUNG-TRUNG, VÍ DỤ TIÊU BIỂU, LƯỢNG TỪ, ĐA ÂM, TỪ GHÉP) */}
      {activeTab === 'vocab' && (
        <div className="space-y-4 animate-rise-in" data-testid="dict-tabpanel-vocab">
          {/* Nghĩa tiếng Việt & Giải nghĩa Trung - Trung */}
          {picture && (
            <figure className="dictionary-picture">
              <ProgressiveImage src={picture.image} alt={picture.alt} width={800} height={500}
                fallback={<span className="font-hanzi" lang="zh-Hans">{entry.hanzi}</span>} />
              <figcaption>
                <button type="button" onClick={() => speakChinese(picture.example.hanzi)}
                  aria-label={`Nghe câu minh họa ${picture.example.hanzi}`}>
                  <span className="font-hanzi" lang="zh-Hans">{picture.example.hanzi}</span>
                  <Volume2 size={17} aria-hidden="true" />
                </button>
                <p lang="zh-Latn-pinyin">{picture.example.pinyin}</p>
                <p>{picture.example.meaning}</p>
                <WordModel word={canonicalHanzi}/>
              </figcaption>
            </figure>
          )}
          {!picture && wikiImage && (
            <figure className="dictionary-picture dictionary-picture--wiki">
              <ProgressiveImage
                src={wikiImage.url}
                alt={`Ảnh minh họa cho ${entry.hanzi} — ${entry.meaning}`}
                width={640}
                height={400}
                referrerPolicy="no-referrer"
                fallback={<span className="font-hanzi" lang="zh-Hans">{entry.hanzi}</span>}
              />
              <figcaption>
                <p className="text-sm font-medium text-ink">
                  Ảnh minh họa thực tế cho <span className="font-hanzi" lang="zh-Hans">{entry.hanzi}</span>
                </p>
                <p className="dictionary-picture-credit">
                  Nguồn{' '}
                  <a href={wikiImage.pageUrl} target="_blank" rel="noopener noreferrer">
                    {wikiImage.author} ({wikiImage.license})
                  </a>
                </p>
              </figcaption>
            </figure>
          )}
          <div className="space-y-2.5" data-testid="dictionary-word-meaning">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-subtle">
              Giải thích nghĩa &amp; Cách dùng
            </h3>
            {meanings.length <= 1 ? (
              <p className="text-lg font-semibold text-ink">{formatDefinition(meanings[0] || entry.meaning)}</p>
            ) : (
              <ol className="space-y-1.5 list-decimal list-inside text-base text-ink">
                {meanings.map((m, i) => (
                  <li key={i} className="leading-snug font-medium">
                    {formatDefinition(m)}
                  </li>
                ))}
              </ol>
            )}

            {((near && !['还是','或者'].includes(canonicalHanzi)) || extraAntonyms.length > 0 || extraMeasures.length > 0) && (
              <section className="practical-word" aria-label="Cách dùng thường gặp">
                {extraMeasures.length > 0 && <div><strong>Lượng từ</strong>
                  {extraMeasures.map(m => <button type="button" key={m.char} onClick={() => speakChinese(m.example)}>
                    <span lang="zh-Hans" className="font-hanzi">{m.example}</span> · {m.char} {m.sound} ({m.meaning}) <Volume2 size={16}/>
                  </button>)}
                </div>}
                {near && !['还是','或者'].includes(canonicalHanzi) && <>
                  <div><strong>Dễ nhầm</strong><button type="button" className="font-hanzi" lang="zh-Hans"
                    onClick={() => onSelectWord(near.other)}>{near.other}</button></div>
                  <p>{near.note}</p>
                  <button type="button" onClick={() => speakChinese(near.example)}>
                    <span lang="zh-Hans" className="font-hanzi">{near.example}</span><Volume2 size={16}/>
                  </button> {near.meaning}
                </>}
                {extraAntonyms.length > 0 && <div><strong>Trái nghĩa</strong>
                  {extraAntonyms.map(w => <button type="button" className="font-hanzi" key={w} lang="zh-Hans"
                    onClick={() => onSelectWord(w)}>{w}</button>)}
                </div>}
              </section>)}

            {usage.map(({ scene, lines, words, distinction }) => (
              <section className="pt-3 space-y-3" key={scene} aria-label={scene}>
                {distinction && <div className="border-l-2 border-primary pl-3">
                  <h4 className="font-semibold">Phân biệt {words.slice(0, 2).map((word, index) => (
                    <React.Fragment key={word}>
                      {index > 0 && ' và '}
                      {word === canonicalHanzi ? <span lang="zh-Hans">{word}</span> :
                        <button type="button" lang="zh-Hans" className="py-1 text-primary-text underline underline-offset-4"
                          onClick={() => onSelectWord(word)}>{word}</button>}
                    </React.Fragment>
                  ))}</h4>
                  <p className="mt-1 text-sm leading-relaxed">{distinction}</p>
                </div>}
                <h4 className="font-semibold">{scene}</h4>
                {lines.map((line, index) => (
                  <div key={line.hanzi} className="flex items-start gap-3">
                    <span className="text-xs mt-2.5 text-ink-muted">{index === 0 ? 'A' : 'B'}</span>
                    <div>
                      <button type="button" aria-label={`Nghe ${line.hanzi}`} onClick={() => speakChinese(line.hanzi)}
                        className="flex min-h-10 items-center gap-2 text-left font-hanzi text-lg leading-relaxed">
                        <span lang="zh-Hans">{line.hanzi}</span><Volume2 size={16} className="shrink-0" aria-hidden="true"/>
                      </button>
                      <p className="text-sm text-ink-muted" lang="zh-Latn-pinyin">{line.pinyin}</p>
                      <p className="mt-1 text-sm">{line.meaning}</p>
                    </div>
                  </div>
                ))}
              </section>
            ))}
            {englishMeanings.length > 0 && (
              <div
                data-testid="dict-english-meanings"
                className="rounded-2xl bg-surface-2/60 p-3 border border-border/80 space-y-1"
              >
                <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
                  Nghĩa tiếng Anh (CC-CEDICT)
                </span>
                <p className="text-sm text-ink-muted leading-relaxed">
                  {englishMeanings.slice(0, 6).join(' · ')}
                </p>
              </div>
            )}

            {seeAlsoRefs.length > 0 && (
              <div
                data-testid="dict-seealso-section"
                className="flex flex-wrap items-center gap-1.5 pt-1"
              >
                <span className="text-xs font-semibold text-ink-subtle">
                  Xem thêm / Biến thể:
                </span>
                {seeAlsoRefs.map((refWord) => (
                  <button
                    key={refWord}
                    type="button"
                    onClick={() => onSelectWord(refWord)}
                    lang="zh-CN"
                    className="px-2.5 py-0.5 rounded-lg bg-surface-2 hover:bg-primary-soft hover:text-primary border border-border font-hanzi text-sm font-medium text-ink transition cursor-pointer"
                  >
                    {refWord}
                  </button>
                ))}
              </div>
            )}

            {lexicon?.meanings?.[0]?.chineseDefinition && (
              <div
                data-testid="dict-chinese-definition"
                className="rounded-2xl bg-surface-2/80 p-3.5 border border-border space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-primary">
                    Giải nghĩa Trung – Trung (汉汉释义):
                  </span>
                  <button
                    type="button"
                    onClick={() => speakChinese(lexicon.meanings[0].chineseDefinition)}
                    className="inline-flex items-center gap-1 text-xs text-primary hover:underline cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    Nghe định nghĩa
                  </button>
                </div>
                <p lang="zh-CN" className="font-hanzi text-sm text-ink leading-relaxed">
                  {lexicon.meanings[0].chineseDefinition}
                </p>
              </div>
            )}
          </div>

          {/* Inline Example Sentences Preview (Ví dụ có Pinyin, bản dịch tiếng Việt & phát âm) */}
          {otherExamples.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-subtle">
                  {picture ? 'Ví dụ khác' : 'Câu ví dụ tiêu biểu'}
                </h3>
                {otherExamples.length > 2 && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('examples')}
                    className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                  >
                    Xem tất cả {mergedExamples.length} ví dụ →
                  </button>
                )}
              </div>
              <div className="grid gap-2.5">
                {otherExamples.slice(0, 2).map((ex, i) => (
                  <div
                    key={i}
                    className="rounded-2xl bg-surface-2/70 border border-border p-3.5 flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <p lang="zh-CN" className="font-hanzi text-base sm:text-lg font-medium text-ink leading-relaxed">
                        {ex.hanzi.replace(/\s+/g, '')}
                      </p>
                      {ex.pinyin && <p className="text-xs font-semibold text-primary">{ex.pinyin}</p>}
                      {ex.meaning && <p className="text-xs sm:text-sm text-ink-muted">{ex.meaning}</p>}
                      {ex.sourceUrl ? (
                        <a
                          href={ex.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          data-testid={ex.tatoebaId ? `tatoeba-preview-link-${ex.tatoebaId}` : undefined}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                        >
                          <span>{ex.source || `Tatoeba #${ex.tatoebaId} (CC BY 2.0 FR)`}</span>
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        </a>
                      ) : ex.source ? (
                        <span className="inline-block text-[10px] text-ink-subtle">{ex.source}</span>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      onClick={() => speakChinese(ex.hanzi)}
                      aria-label={`Nghe câu ví dụ: ${ex.hanzi}`}
                      className="w-9 h-9 rounded-full bg-primary-soft text-primary hover:bg-primary hover:text-on-primary grid place-items-center shrink-0 transition-colors cursor-pointer"
                    >
                      <Volume2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Classifiers (Lượng từ đi kèm - 量词) */}
          {lexicon && lexicon.classifiers.length > 0 ? (
            <div
              data-testid="dict-classifiers-section"
              className="rounded-2xl bg-surface-2/70 p-4 border border-border space-y-2.5"
            >
              <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-subtle">
                Lượng từ đi kèm (量词 · Classifiers)
              </h3>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {lexicon.classifiers.map((cl) => (
                  <div
                    key={cl.hanzi}
                    data-testid={`dict-classifier-${cl.hanzi}`}
                    className="rounded-xl bg-surface p-3 border border-border flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-baseline gap-2">
                        <span lang="zh-CN" className="font-hanzi text-xl font-bold text-primary">
                          {cl.hanzi}
                        </span>
                        <span className="text-sm font-semibold text-ink">{cl.pinyin}</span>
                        <span className="text-xs uppercase font-semibold text-gold">
                          【{cl.sinoViet}】
                        </span>
                      </div>
                      <p className="text-xs text-ink-muted">{cl.pattern}</p>
                      <p lang="zh-CN" className="font-hanzi text-sm font-medium text-ink">
                        VD: {cl.example}
                        {cl.exampleVi ? ` — ${cl.exampleVi}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => speakChinese(cl.example)}
                      className="w-8 h-8 rounded-full bg-primary-soft text-primary grid place-items-center shrink-0 cursor-pointer"
                      aria-label={`Nghe ví dụ lượng từ ${cl.example}`}
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : v2Classifiers.length > 0 ? (
            <div
              data-testid="dict-classifiers-section"
              className="rounded-2xl bg-surface-2/70 p-4 border border-border space-y-2.5"
            >
              <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-subtle">
                Lượng từ đi kèm (量词 · CC-CEDICT)
              </h3>
              <div className="flex flex-wrap gap-2">
                {v2Classifiers.map((cl) => (
                  <button
                    key={`${cl.hanzi}-${cl.pinyin}`}
                    type="button"
                    data-testid={`dict-classifier-${cl.hanzi}`}
                    onClick={() => onSelectWord(cl.hanzi)}
                    className="inline-flex items-baseline gap-1.5 rounded-xl bg-surface hover:border-primary px-3 py-1.5 border border-border transition cursor-pointer"
                  >
                    <span lang="zh-CN" className="font-hanzi text-lg font-bold text-primary">
                      {cl.hanzi}
                    </span>
                    {cl.pinyin && (
                      <span className="text-xs font-semibold text-ink-muted">{cl.pinyin}</span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {/* Polyphonic Readings (Đa âm 多音字) */}
          {(lexicon?.polyphonicReadings?.length || polyphonicInfo.matchedChars.length > 0) && (
            <div
              data-testid="dict-polyphonic-section"
              className="rounded-2xl border border-gold/30 bg-gold/10 p-4 space-y-2.5"
            >
              <h3 className="text-xs font-semibold uppercase tracking-wider text-gold">
                Phân biệt Chữ Đa Âm (多音字辨析)
              </h3>
              <div className="grid gap-2 sm:grid-cols-2">
                {(lexicon?.polyphonicReadings?.length
                  ? lexicon.polyphonicReadings
                  : polyphonicInfo.matchedChars[0]?.readings || []
                ).map((reading) => (
                  <div
                    key={reading.pinyin}
                    className="rounded-xl bg-surface p-3 border border-border space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-primary">
                        Âm đọc: {reading.pinyin} ({reading.sinoViet.toUpperCase()})
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          speakChinese(
                            reading.contextWords[0]?.replace(/\s*\(.*?\)/g, '').trim() || entry.hanzi
                          )
                        }
                        className="inline-flex items-center gap-1 text-xs text-primary hover:underline cursor-pointer"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        Nghe mẫu
                      </button>
                    </div>
                    <p className="text-xs text-ink">{reading.meaning}</p>
                    <p className="text-xs text-ink-muted">
                      Từ tiêu biểu: <span className="font-medium text-ink">{reading.contextWords.join(' · ')}</span>
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Synonyms & Antonyms */}
          {lexicon && (lexicon.synonyms.length > 0 || lexicon.antonyms.length > 0) && (
            <div className="grid gap-3 sm:grid-cols-2">
              {lexicon.synonyms.length > 0 && (
                <div className="rounded-2xl bg-surface-2/70 p-3.5 border border-border space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-ink-subtle">
                    Từ đồng nghĩa & Phân biệt sắc thái (近义词)
                  </h4>
                  {lexicon.synonyms.map((syn) => (
                    <div key={syn.word} className="space-y-0.5 text-xs">
                      <button
                        type="button"
                        onClick={() => onSelectWord(syn.word)}
                        className="font-hanzi text-sm font-semibold text-primary hover:underline cursor-pointer"
                      >
                        {syn.word} ({syn.pinyin}) — {syn.meaning}
                      </button>
                      {syn.nuanceNote && <p className="text-ink-muted">{syn.nuanceNote}</p>}
                    </div>
                  ))}
                </div>
              )}
              {lexicon.antonyms.length > 0 && (
                <div className="rounded-2xl bg-surface-2/70 p-3.5 border border-border space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-ink-subtle">
                    Từ trái nghĩa (反义词)
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {lexicon.antonyms.map((ant) => (
                      <button
                        key={ant.word}
                        type="button"
                        onClick={() => onSelectWord(ant.word)}
                        className="rounded-xl bg-surface px-3 py-1.5 border border-border text-xs cursor-pointer hover:border-primary"
                      >
                        <span lang="zh-CN" className="font-hanzi font-semibold text-ink">
                          {ant.word}
                        </span>{' '}
                        <span className="text-primary">({ant.pinyin})</span>: {ant.meaning}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Compounds & Related Words */}
          {(lexicon?.compounds.length || related.length > 0) && (
            <div className="space-y-2 pt-2 border-t border-border">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-subtle">
                Từ ghép mở rộng & Từ cùng chữ Hán
              </h3>
              <div className="grid gap-2 grid-cols-2 sm:grid-cols-3">
                {lexicon?.compounds.map((comp) => (
                  <button
                    key={comp.word}
                    type="button"
                    onClick={() => onSelectWord(comp.word)}
                    className="text-left rounded-xl bg-surface-2 hover:bg-primary-soft/50 border border-border p-2.5 transition cursor-pointer"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span lang="zh-CN" className="font-hanzi text-lg font-semibold text-ink">
                        {comp.word}
                      </span>
                      {comp.hskLevel && (
                        <span className="text-[10px] text-ink-subtle font-medium">
                          HSK {comp.hskLevel}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-primary truncate">{comp.pinyin}</p>
                    <p className="text-xs text-ink-muted line-clamp-1">{comp.meaning}</p>
                  </button>
                ))}
                {related.map((item) => (
                  <button
                    key={item.hanzi}
                    type="button"
                    data-testid={`dictionary-related-${item.hanzi}`}
                    onClick={() => onSelectWord(item.hanzi)}
                    className="text-left rounded-xl bg-surface-2 hover:bg-primary-soft/50 border border-transparent hover:border-border p-2.5 transition cursor-pointer"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span lang="zh-CN" className="font-hanzi text-lg font-semibold text-ink">
                        {item.hanzi}
                      </span>
                      <span className="text-[10px] text-ink-subtle font-medium">
                        {levelLabel(item.level)}
                      </span>
                    </div>
                    <p className="text-xs text-primary truncate">{item.pinyin}</p>
                    <p className="text-xs text-ink-muted line-clamp-1">
                      {item.meaning.split(';')[0]}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: HÁN TỰ, CHIẾT TỰ, LỤC THƯ & HÌNH THÁI CỔ VĂN (KIM VĂN / SỞ GIẢN / TIỂU TRIỆN) */}
      {activeTab === 'hanzi' && (
        <div className="space-y-4 animate-rise-in" data-testid="dict-tabpanel-hanzi">
          <div className="grid gap-4">
            {(lexicon?.characters.length
              ? lexicon.characters
              : chars.map((ch) => {
                  const sig = decomposeHanzi(ch);
                  const mmah = decompMap.get(ch);
                  const mmahComponents: Array<{
                    char: string;
                    sinoViet: string;
                    role: 'semantic' | 'phonetic';
                    meaning: string;
                  }> = [];
                  if (mmah?.semanticPart) {
                    mmahComponents.push({
                      char: mmah.semanticPart,
                      sinoViet: '',
                      role: 'semantic',
                      meaning: mmah.hint || 'Thành phần biểu ý (Make Me a Hanzi)',
                    });
                  }
                  if (mmah?.phoneticPart) {
                    mmahComponents.push({
                      char: mmah.phoneticPart,
                      sinoViet: '',
                      role: 'phonetic',
                      meaning: 'Thành phần gợi âm (Make Me a Hanzi)',
                    });
                  }
                  return {
                    char: ch,
                    traditionalChar: ch,
                    pinyin: mmah?.pinyin?.length ? mmah.pinyin : chars.length === 1 ? [entry.pinyin] : [],
                    sinoVietnamese: chars.length === 1 && entry.hanViet ? [entry.hanViet] : [],
                    radical: {
                      char: mmah?.radical || sig?.radical || (chars.length === 1 && entry.radical) || '—',
                      name: sig?.radicalName || '',
                      pinyin: '',
                      meaning: sig?.radicalMeaning || '',
                    },
                    decomposition: mmah?.decomposition || sig?.structure || '',
                    components:
                      sig?.components.map((c) => ({
                        char: c.part,
                        sinoViet: c.name,
                        role: 'semantic' as const,
                        meaning: c.meaning,
                      })) || mmahComponents,
                    sixWritings: mmah?.etymologyTypeVi,
                    strokeCount: mmah?.strokeCount || sig?.strokeCount || 0,
                    strokeOrderCode: '',
                    classicalCitations: [] as string[],
                    historicalForms: [],
                    defaultMnemonic: sig?.mnemonic,
                  };
                })
            ).map((charItem, idx) => (
              <div
                key={`${charItem.char}-${idx}`}
                data-testid={`dict-char-card-${charItem.char}`}
                className="rounded-2xl bg-surface-2/80 border border-border p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span
                      lang="zh-CN"
                      className="relative w-16 h-16 rounded-2xl bg-surface border border-border grid place-items-center font-hanzi text-4xl font-semibold text-ink"
                    >
                      <MiZiGeBackdrop />
                      <span className="relative">{charItem.char}</span>
                    </span>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-base font-bold text-ink">
                          Hán tự: {charItem.char}
                          {charItem.traditionalChar && charItem.traditionalChar !== charItem.char
                            ? ` (Phồn thể: ${charItem.traditionalChar})`
                            : ''}
                        </span>
                        {charItem.sixWritings && <span className="px-2 py-0.5 rounded-md bg-primary-soft text-primary text-xs font-semibold">
                          Lục thư: {charItem.sixWritings.toUpperCase()}
                        </span>}
                        {charItem.strokeCount > 0 && (
                          <span
                            data-testid={`dict-char-strokes-${charItem.char}`}
                            className="px-2 py-0.5 rounded-md bg-surface text-ink-muted text-xs font-semibold"
                          >
                            {charItem.strokeCount} nét
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-ink-muted mt-1">
                        Bộ thủ <strong className="font-hanzi text-ink">{charItem.radical.char}</strong>
                        {charItem.radical.name && ` (${charItem.radical.name}${charItem.radical.meaning ? ' — ' + charItem.radical.meaning : ''})`}
                        {charItem.decomposition && (
                          <>
                            {' '}· Cấu trúc:{' '}
                            <code className="font-mono text-primary">{charItem.decomposition}</code>{' '}
                            {describeIdsStructure(charItem.decomposition) !== charItem.decomposition &&
                              <span className="text-ink-subtle">({describeIdsStructure(charItem.decomposition)})</span>}
                          </>
                        )}
                      </p>
                      {charItem.strokeOrderCode && (
                        <p className="text-xs text-ink-subtle mt-0.5">
                          Mã thứ tự nét (<code className="font-mono">{charItem.strokeOrderCode}</code>
                          ):{' '}
                          {Array.from(charItem.strokeOrderCode)
                            .slice(0, 6)
                            .map((d) => STROKE_DIGIT_NAMES[d] || 'Nét')
                            .join(' → ')}
                        </p>
                      )}
                    </div>
                  </div>

                  {onPracticeWriting && (
                    <button
                      type="button"
                      onClick={() => onPracticeWriting(charItem.char)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-primary px-3 text-xs font-semibold text-on-primary cursor-pointer"
                    >
                      <PenTool className="w-3.5 h-3.5" />
                      Viết chữ {charItem.char}
                    </button>
                  )}
                </div>

                {characterOrigins[charItem.char] && <div className="text-sm leading-relaxed">
                  <h4 className="font-semibold">Nguồn gốc chữ <span lang="zh-Hans">{charItem.char}</span></h4>
                  <p className="mt-1">{characterOrigins[charItem.char]}</p>
                </div>}
                {/* Component Decomposition (Hình phù / Thanh phù) */}
                {charItem.components.length > 0 && (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {charItem.components.map((comp, cIdx) => (
                      <div
                        key={`${comp.char}-${cIdx}`}
                        className="rounded-xl bg-surface p-2.5 border border-border flex items-center gap-2.5 text-xs"
                      >
                        <span
                          lang="zh-CN"
                          className="w-9 h-9 rounded-lg bg-surface-2 grid place-items-center font-hanzi text-xl font-semibold text-primary shrink-0"
                        >
                          {comp.char}
                        </span>
                        <div>
                          <span className="font-semibold text-ink">
                            Thành phần {comp.char} {comp.sinoViet ? `(${comp.sinoViet.toUpperCase()})` : ''}
                          </span>
                          <span className="ml-1.5 px-1.5 py-0.5 rounded bg-surface-2 text-[10px] font-semibold text-ink-muted">
                            {comp.role === 'semantic'
                              ? 'Biểu ý (Hình phù)'
                              : comp.role === 'phonetic'
                              ? 'Gợi âm (Thanh phù)'
                              : 'Biểu ý & Gợi âm'}
                          </span>
                          <p className="text-ink-muted mt-0.5">{comp.meaning}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Historical Paleography Evolution (Kim Văn · Sở Giản · Tiểu Triện) */}
                {charItem.historicalForms && charItem.historicalForms.length > 0 && (
                  <div
                    data-testid={`dict-paleography-${charItem.char}`}
                    className="space-y-2 pt-2 border-t border-border"
                  >
                    <h4 className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
                      <History className="w-3.5 h-3.5 text-gold" />
                      Lịch sử Tiến hóa Chữ Hán (Cổ văn học · 古文字演变)
                    </h4>
                    <div className="grid gap-2 sm:grid-cols-3">
                      {charItem.historicalForms.map((hf) => (
                        <div
                          key={hf.era}
                          className="rounded-xl bg-surface p-2.5 border border-border space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-gold">{hf.era}</span>
                            <span lang="zh-Hant" className="font-hanzi text-lg font-bold text-ink">
                              {hf.glyphLabel || charItem.traditionalChar}
                            </span>
                          </div>
                          <p className="text-[11px] text-ink-muted leading-snug">{hf.note}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {charItem.classicalCitations && charItem.classicalCitations.length > 0 && (
                  <p className="text-xs italic text-ink-muted">
                    <Feather className="inline w-3.5 h-3.5 mr-1 text-primary" />
                    Trích dẫn cổ tịch: {charItem.classicalCitations[0]}
                  </p>
                )}

                {charItem.defaultMnemonic && (
                  <p className="text-xs text-ink bg-gold/10 border border-gold/25 rounded-xl px-3 py-2">
                    <strong className="text-gold">Gợi nhớ chiết tự: </strong>
                    {charItem.defaultMnemonic}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: VÍ DỤ SONG NGỮ KÈM PINYIN TỪNG CHỮ */}
      {/* TAB: KẾT HỢP TỪ (COLLOCATIONS) */}
      {activeTab === 'collocations' && (
        <div className="space-y-4 animate-rise-in" data-testid="dict-tabpanel-collocations">
          {collocationPhrases.fromLexicon.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-primary">
                Cụm kết hợp thường gặp
              </h3>
              {collocationPhrases.fromLexicon.map((c) => (
                <div
                  key={c.pattern}
                  data-testid={`collocation-${c.pattern}`}
                  className="rounded-2xl bg-surface-2/80 border border-border p-4 flex items-start justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <p lang="zh-CN" className="font-hanzi text-lg font-semibold text-ink">{c.pattern}</p>
                    <p className="text-sm text-ink-muted">{c.meaning}</p>
                    {c.example && (
                      <p lang="zh-CN" className="font-hanzi text-sm text-ink">
                        {c.example}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => speakChinese(c.example || c.pattern)}
                    aria-label={`Nghe cụm ${c.pattern}`}
                    className="w-9 h-9 rounded-full bg-primary-soft text-primary hover:bg-primary hover:text-on-primary grid place-items-center shrink-0 cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}
          {collocationPhrases.fromCompounds.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-subtle">
                Từ, cụm từ chứa “{entry.hanzi}”
              </h3>
              <div className="grid gap-2 grid-cols-2 sm:grid-cols-3">
                {collocationPhrases.fromCompounds.map((c) => (
                  <button
                    key={c.word}
                    type="button"
                    onClick={() => onSelectWord(c.word)}
                    className="text-left rounded-xl bg-surface-2 hover:bg-primary-soft/50 border border-border p-2.5 transition cursor-pointer"
                  >
                    <span lang="zh-CN" className="font-hanzi text-lg font-semibold text-ink">{c.word}</span>
                    <p className="text-xs text-primary truncate">{c.pinyin}</p>
                    <p className="text-xs text-ink-muted line-clamp-1">{c.meaning}</p>
                  </button>
                ))}
              </div>
            </div>
          )}
          {collocationPhrases.fromLexicon.length + collocationPhrases.fromCompounds.length === 0 && (
            <p
              data-testid="dict-collocations-empty"
              className="rounded-2xl border border-dashed border-border bg-surface-2/50 p-3.5 text-xs text-ink-muted leading-relaxed"
            >
              Chưa có dữ liệu kết hợp từ cho “{entry.hanzi}”. Xem tab câu ví dụ để thấy từ này đứng cạnh những từ nào.
            </p>
          )}
        </div>
      )}

      {activeTab === 'examples' && (
        <div className="space-y-3 animate-rise-in" data-testid="dict-tabpanel-examples">
          {mergedExamples.map((ex, i) => (
            <div
              key={i}
              className="rounded-2xl bg-surface-2/80 border border-border p-4 flex items-start justify-between gap-3"
            >
              <div className="space-y-1.5 min-w-0">
                <p lang="zh-CN" className="font-hanzi text-lg text-ink leading-relaxed">
                  {ex.hanzi.replace(/\s+/g, '')}
                </p>
                {ex.pinyin && <p className="text-xs font-medium text-primary">{ex.pinyin}</p>}
                {ex.meaning && <p className="text-sm text-ink-muted">{ex.meaning}</p>}
                {ex.sourceUrl ? (
                  <a
                    href={ex.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid={ex.tatoebaId ? `tatoeba-link-${ex.tatoebaId}` : undefined}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                  >
                    <span>{ex.source || `Tatoeba #${ex.tatoebaId} (CC BY 2.0 FR)`}</span>
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                ) : ex.source ? (
                  <span className="inline-block text-[10px] text-ink-subtle">{ex.source}</span>
                ) : null}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => speakChinese(ex.hanzi)}
                  aria-label={`Nghe câu ví dụ: ${ex.hanzi}`}
                  className="w-9 h-9 rounded-full bg-primary-soft text-primary hover:bg-primary hover:text-on-primary grid place-items-center transition-colors cursor-pointer"
                >
                  <Volume2 className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => speakChinese(ex.hanzi, getSlowSpeechRate())}
                  className="h-9 px-2 rounded-full bg-surface text-[11px] font-semibold text-ink-muted hover:text-primary border border-border cursor-pointer"
                  aria-label={`Nghe chậm câu ví dụ ${ex.hanzi}`}
                >
                  Chậm
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 4: NGỮ PHÁP, KẾT HỢP TỪ & MẸO NHỚ CỘNG ĐỒNG + AI */}
      {activeTab === 'mnemonics' && (
        <div className="space-y-4 animate-rise-in" data-testid="dict-tabpanel-mnemonics">
          {/* Liên kết 2 chiều: Thư viện Ngữ pháp HSK 1–6 */}
          {matchedGrammar.length > 0 && (
            <div
              data-testid="dict-linked-grammar-section"
              className="rounded-2xl bg-surface-2/80 border border-border p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary">
                  <BookMarked className="w-3.5 h-3.5" aria-hidden="true" />
                  Ngữ pháp HSK 1–6 liên quan ({matchedGrammar.length})
                </h3>
                {onOpenGrammarLibrary && (
                  <button
                    type="button"
                    data-testid="dict-open-grammar-library-btn"
                    onClick={onOpenGrammarLibrary}
                    className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                  >
                    Mở Thư viện Ngữ pháp →
                  </button>
                )}
              </div>
              <div className="grid gap-2.5">
                {matchedGrammar.map((gp) => (
                  <div
                    key={gp.id}
                    data-testid={`dict-linked-grammar-${gp.id}`}
                    className="rounded-xl bg-surface border border-border p-3 space-y-1.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-primary-soft text-primary font-semibold">
                        HSK {gp.level}
                      </span>
                      <span className="font-bold text-ink">{gp.title}</span>
                    </div>
                    <p className="font-mono text-xs text-primary bg-surface-2/80 rounded-lg px-2.5 py-1">
                      {gp.pattern}
                    </p>
                    <p className="text-ink-muted leading-relaxed">{gp.explanationVi}</p>
                    {gp.examples[0] && (
                      <div className="flex items-start justify-between gap-2 pt-1 border-t border-border/60">
                        <div className="min-w-0">
                          <p lang="zh-CN" className="font-hanzi text-sm text-ink">
                            {gp.examples[0].zh}
                          </p>
                          <p className="text-[11px] text-primary">{gp.examples[0].pinyin}</p>
                          <p className="text-[11px] text-ink-muted">{gp.examples[0].vi}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => speakChinese(gp.examples[0].zh)}
                          aria-label={`Nghe ví dụ ngữ pháp ${gp.title}`}
                          className="w-8 h-8 rounded-full bg-primary-soft text-primary hover:bg-primary hover:text-on-primary grid place-items-center shrink-0 cursor-pointer"
                        >
                          <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Grammar Notes & Collocations */}
          {lexicon?.grammarNotes && lexicon.grammarNotes.length > 0 && (
            <div className="rounded-2xl bg-surface-2/80 border border-border p-4 space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-primary">
                Cấu trúc Ngữ pháp trọng tâm
              </h3>
              {lexicon.grammarNotes.map((gn, idx) => (
                <div key={idx} className="space-y-1 text-xs">
                  <p className="font-semibold text-ink">Công thức: {gn.structure}</p>
                  <p className="text-ink-muted">{gn.explanation}</p>
                </div>
              ))}
            </div>
          )}

          {/* Community & AI Mnemonics */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-subtle">
                Mẹo nhớ chữ Hán
              </h3>
              <button
                type="button"
                data-testid="dict-generate-ai-mnemonic-btn"
                disabled={isGeneratingAiMnemonic}
                onClick={handleGenerateAiMnemonic}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-primary px-3.5 text-xs font-semibold text-on-primary hover:bg-primary-hover cursor-pointer"
              >
                {isGeneratingAiMnemonic ? 'Đang tạo mẹo nhớ...' : 'Gợi ý mẹo nhớ'}
              </button>
            </div>

            <div className="space-y-2" data-testid="dict-mnemonics-list">
              {mnemonics.length === 0 && (
                <p
                  className="rounded-2xl border border-dashed border-border bg-surface-2/50 p-3.5 text-xs text-ink-muted leading-relaxed"
                  data-testid="dict-mnemonics-empty"
                >
                  Chưa có mẹo nhớ nào cho chữ này. Bạn có thể nhờ <span lang="zh-CN">墩墩</span> gợi
                  ý một mẹo, hoặc tự viết mẹo của mình để nhớ lâu hơn.
                </p>
              )}
              {mnemonics.map((mn) => (
                <div
                  key={mn.id}
                  data-testid={`mnemonic-card-${mn.id}`}
                  className="rounded-2xl bg-surface-2/80 border border-border p-3.5 flex items-start justify-between gap-3"
                >
                  <div className="space-y-1 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-ink">{mn.authorName}</span>
                      {mn.isAiGenerated && (
                        <span className="text-[11px] font-medium text-primary-text">
                          · Chiết tự
                        </span>
                      )}
                    </div>
                    <p className="text-ink leading-relaxed">{mn.content}</p>
                  </div>
                  <button
                    type="button"
                    data-testid={`mnemonic-upvote-${mn.id}`}
                    onClick={() => setMnemonics(toggleUpvoteMnemonic(entry.hanzi, mn.id))}
                    className={`inline-flex h-8 items-center gap-1 rounded-xl px-2.5 text-xs font-semibold shrink-0 border transition cursor-pointer ${
                      mn.upvotedByMe
                        ? 'bg-primary text-on-primary border-transparent'
                        : 'bg-surface text-ink-muted border-border hover:text-ink'
                    }`}
                  >
                    <ThumbsUp className="w-3.5 h-3.5" />
                    <span className="tabular-nums">{mn.upvotes}</span>
                  </button>
                </div>
              ))}
            </div>

            <form onSubmit={handleAddCustomMnemonic} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                data-testid="dict-custom-mnemonic-input"
                value={customMnemonicDraft}
                onChange={(e) => setCustomMnemonicDraft(e.target.value)}
                placeholder={`Chia sẻ mẹo nhớ của bạn cho từ "${entry.hanzi}"...`}
                className="flex-1 h-10 px-3.5 rounded-xl bg-surface-2 border border-border text-xs text-ink"
              />
              <button
                type="submit"
                data-testid="dict-custom-mnemonic-submit"
                className="h-10 px-4 rounded-xl bg-surface-2 hover:bg-primary hover:text-on-primary text-xs font-semibold text-ink border border-border transition cursor-pointer"
              >
                Đóng góp mẹo nhớ
              </button>
            </form>
          </div>
        </div>
      )}
      </section>
    </article>
  );
}
