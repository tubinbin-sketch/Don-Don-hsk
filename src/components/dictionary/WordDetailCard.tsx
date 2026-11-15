import React, { useEffect, useMemo, useState } from 'react';
import {
  BookmarkPlus,
  BookOpen,
  Check,
  Compass,
  Feather,
  History,
  Layers,
  Lightbulb,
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
import { speakChinese } from '../../utils/speech';
import { PinyinText } from '../lesson/LessonWordHero';
import { MiZiGeBackdrop } from '../ui/MiZiGe';
import { getLexiconEntrySync } from '../../services/lexiconDb';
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
import { getAuthBearerHeaders } from '../../utils/chineseEngine';

import type { VocabSlide } from '../../data/chineseData';

export interface WordExample {
  hanzi: string;
  pinyin: string;
  meaning: string;
  source?: string;
}

export type DictExample = WordExample;

export type WordDetailTabId = 'vocab' | 'hanzi' | 'examples' | 'mnemonics';

interface WordDetailCardProps {
  entry: DictEntry;
  slide?: VocabSlide;
  examples: WordExample[];
  related: DictEntry[];
  alreadyInDeck?: boolean;
  onAddToDeck?: () => void;
  onAddToFlashcards?: () => void;
  onPracticeWriting?: (hanzi: string) => void;
  onPractiseWriting?: () => void;
  onSelectWord: (hanzi: string) => void;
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
  onAddToDeck,
  onAddToFlashcards,
  onSelectWord,
  onPracticeWriting,
  onPractiseWriting,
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

  const lexicon = useMemo(
    () => getLexiconEntrySync(entry.hanzi, entry),
    [entry]
  );

  const polyphonicInfo = useMemo(
    () => analyzePolyphonicWord(entry.hanzi),
    [entry.hanzi]
  );

  useEffect(() => {
    setMnemonics(getMnemonicsForWord(entry.hanzi));
    setSavedToast('');
  }, [entry.hanzi]);

  const pos = posLabels(entry.pos);
  const meanings = entry.meaning
    .split(';')
    .map((m) => m.trim())
    .filter(Boolean);

  const chars = Array.from(entry.hanzi);

  // Merge rich examples from LexiconEntry + Lesson examples
  const mergedExamples: WordExample[] = useMemo(() => {
    const out: WordExample[] = [...examples];
    const seen = new Set(out.map((e) => e.hanzi));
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
  }, [examples, lexicon]);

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
    const fallbackStory = `Mẹo nhớ AI (${entry.hanzi} - ${entry.pinyin}, Hán Việt: ${(entry.hanViet || '').toUpperCase()}): Kết hợp chiết tự ${charHint} để ghi nhớ nghĩa "${meanings[0] || entry.meaning}" ngay trong ngữ cảnh giao tiếp HSK.`;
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
    <article
      className="rounded-3xl bg-surface border border-border p-5 sm:p-6 space-y-5 shadow-(--ds-shadow-card)"
      data-testid="dictionary-word-detail"
    >
      {/* 3. Word Result: Chữ Hán lớn, Pinyin, Hán Việt, nghĩa tiếng Việt, cấp HSK, từ loại */}
      <div className="flex flex-col gap-4 pb-4 border-b border-border">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4 min-w-0">
            <div className="flex items-center gap-2" data-testid="dictionary-word-hanzi">
              {chars.map((ch, idx) => (
                <button
                  key={`${ch}-${idx}`}
                  type="button"
                  onClick={() => speakChinese(entry.hanzi)}
                  title={`Nghe phát âm ${entry.hanzi}`}
                  className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-surface-2 border border-border overflow-hidden grid place-items-center group cursor-pointer"
                >
                  <MiZiGeBackdrop />
                  <span
                    lang="zh-CN"
                    className="relative font-hanzi text-5xl sm:text-6xl font-semibold text-ink group-hover:text-primary transition-colors leading-none"
                  >
                    {ch}
                  </span>
                </button>
              ))}
            </div>

            <div className="space-y-1.5 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-primary-soft text-primary text-xs font-semibold">
                  {levelLabel(entry.level)}
                </span>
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
                  className="text-2xl sm:text-3xl font-bold text-primary"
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

              <p className="text-base sm:text-lg font-bold text-ink leading-snug">
                {meanings[0] || entry.meaning}
              </p>

              {lexicon?.pinyinNormalized && (
                <p className="text-[11px] text-ink-subtle">
                  Mã tra nhanh: <code className="font-mono">{lexicon.pinyinNormalized.noTone}</code> ·{' '}
                  <code className="font-mono">{lexicon.pinyinNormalized.numbered}</code> · viết tắt{' '}
                  <code className="font-mono">{lexicon.pinyinNormalized.initials}</code>
                </p>
              )}
            </div>
          </div>
        </div>

        {/* 5. Quick Actions: Thêm vào bộ từ, Tạo Flashcard, Luyện viết, Luyện phát âm, Thêm vào sổ tay */}
        <div
          data-testid="dictionary-quick-actions"
          className="flex flex-wrap items-center justify-between gap-2.5 pt-2"
        >
          <div className="flex flex-wrap items-center gap-2">
            {onAddToDeck && (
              <button
                type="button"
                data-testid="dictionary-add-deck-btn"
                disabled={alreadyInDeck}
                onClick={onAddToDeck}
                className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-60 text-xs font-semibold transition cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                {alreadyInDeck ? 'Đã có trong danh sách học' : 'Thêm vào bộ từ'}
              </button>
            )}
            {onAddToFlashcards && (
              <button
                type="button"
                data-testid="dictionary-add-flashcard-btn"
                onClick={onAddToFlashcards}
                className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-surface-2 hover:bg-primary-soft text-ink text-xs font-semibold border border-border transition cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                Tạo Flashcard
              </button>
            )}
            {(onPracticeWriting || onPractiseWriting) && (
              <button
                type="button"
                data-testid="dictionary-practice-writing-btn"
                onClick={() => {
                  if (onPractiseWriting) onPractiseWriting();
                  else if (onPracticeWriting) onPracticeWriting(entry.hanzi);
                }}
                className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-surface-2 hover:bg-primary-soft text-ink text-xs font-semibold border border-border transition cursor-pointer"
              >
                <PenTool className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                Luyện viết
              </button>
            )}
            <button
              type="button"
              data-testid="dictionary-speak-btn"
              onClick={() => speakChinese(entry.hanzi, 1.0)}
              className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-surface-2 hover:bg-primary-soft text-ink text-xs font-semibold border border-border active:scale-95 transition cursor-pointer"
            >
              <Volume2 className="w-4 h-4 text-primary" aria-hidden="true" />
              Luyện phát âm (1.0x)
            </button>
            <button
              type="button"
              data-testid="dictionary-speak-slow-btn"
              onClick={() => speakChinese(entry.hanzi, 0.75)}
              className="inline-flex items-center gap-1.5 h-10 px-3 rounded-xl bg-surface-2 hover:bg-primary-soft text-ink text-xs font-semibold border border-border transition cursor-pointer"
              title="Nghe chậm 0.75x rõ từng thanh điệu"
            >
              <Volume2 className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
              0.75x
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="inline-flex items-center gap-1 font-semibold text-ink-muted">
              <BookmarkPlus className="w-4 h-4 text-primary" />
              Thêm vào sổ tay:
            </span>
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
      </div>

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
          { id: 'examples' as const, label: `Tất cả câu ví dụ (${mergedExamples.length})`, icon: Layers },
          { id: 'mnemonics' as const, label: `Ngữ pháp & Mẹo nhớ (${mnemonics.length})`, icon: Lightbulb },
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
          <div className="space-y-2.5" data-testid="dictionary-word-meaning">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-subtle">
              Giải thích nghĩa &amp; Cách dùng
            </h3>
            {meanings.length <= 1 ? (
              <p className="text-lg font-semibold text-ink">{entry.meaning}</p>
            ) : (
              <ol className="space-y-1.5 list-decimal list-inside text-base text-ink">
                {meanings.map((m, i) => (
                  <li key={i} className="leading-snug font-medium">
                    {m}
                  </li>
                ))}
              </ol>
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
          {mergedExamples.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-subtle">
                  Câu ví dụ tiêu biểu ({mergedExamples.length} câu)
                </h3>
                {mergedExamples.length > 2 && (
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
                {mergedExamples.slice(0, 2).map((ex, i) => (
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
                    </div>
                    <button
                      type="button"
                      onClick={() => speakChinese(ex.hanzi, 1.0)}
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
          {lexicon && lexicon.classifiers.length > 0 && (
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
          )}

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
                            reading.contextWords[0]?.replace(/\s*\(.*?\)/g, '') || entry.hanzi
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
                  return {
                    char: ch,
                    traditionalChar: ch,
                    pinyin: [entry.pinyin],
                    sinoVietnamese: entry.hanViet ? [entry.hanViet] : [],
                    radical: {
                      char: sig?.radical || entry.radical || ch,
                      name: sig?.radicalName || 'Bộ thủ',
                      pinyin: '',
                      meaning: sig?.radicalMeaning || '',
                    },
                    decomposition: sig?.structure || `⿰${ch}`,
                    components:
                      sig?.components.map((c) => ({
                        char: c.part,
                        sinoViet: c.name,
                        role: 'semantic' as const,
                        meaning: c.meaning,
                      })) || [],
                    sixWritings: 'hình thanh' as const,
                    strokeCount: sig?.strokeCount || 8,
                    strokeOrderCode: '45251251',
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
                        <span className="px-2 py-0.5 rounded-md bg-primary-soft text-primary text-xs font-semibold">
                          Lục thư: {charItem.sixWritings.toUpperCase()}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-surface text-ink-muted text-xs font-semibold">
                          {charItem.strokeCount} nét
                        </span>
                      </div>
                      <p className="text-xs text-ink-muted mt-1">
                        Bộ thủ:{' '}
                        <strong className="font-hanzi text-ink">{charItem.radical.char}</strong> (Bộ{' '}
                        {charItem.radical.name} — {charItem.radical.meaning}) · Cấu trúc:{' '}
                        <code className="font-mono text-primary">{charItem.decomposition}</code>
                      </p>
                      <p className="text-xs text-ink-subtle mt-0.5">
                        Mã thứ tự nét (<code className="font-mono">{charItem.strokeOrderCode}</code>
                        ):{' '}
                        {Array.from(charItem.strokeOrderCode)
                          .slice(0, 6)
                          .map((d) => STROKE_DIGIT_NAMES[d] || 'Nét')
                          .join(' → ')}
                      </p>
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
                {ex.source && (
                  <span className="inline-block text-[10px] text-ink-subtle">{ex.source}</span>
                )}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => speakChinese(ex.hanzi, 1.0)}
                  aria-label={`Nghe câu ví dụ: ${ex.hanzi}`}
                  className="w-9 h-9 rounded-full bg-primary-soft text-primary hover:bg-primary hover:text-on-primary grid place-items-center transition-colors cursor-pointer"
                >
                  <Volume2 className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => speakChinese(ex.hanzi, 0.75)}
                  className="h-9 px-2 rounded-full bg-surface text-[11px] font-semibold text-ink-muted hover:text-primary border border-border cursor-pointer"
                  title="Nghe chậm 0.75x"
                >
                  0.75x
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 4: NGỮ PHÁP, KẾT HỢP TỪ & MẸO NHỚ CỘNG ĐỒNG + AI */}
      {activeTab === 'mnemonics' && (
        <div className="space-y-4 animate-rise-in" data-testid="dict-tabpanel-mnemonics">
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
                Mẹo nhớ Cộng đồng & Trợ giảng AI
              </h3>
              <button
                type="button"
                data-testid="dict-generate-ai-mnemonic-btn"
                disabled={isGeneratingAiMnemonic}
                onClick={handleGenerateAiMnemonic}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-primary px-3.5 text-xs font-semibold text-on-primary hover:bg-primary-hover cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {isGeneratingAiMnemonic ? 'Đang tạo mẹo nhớ...' : 'Tạo mẹo nhớ bằng AI'}
              </button>
            </div>

            <div className="space-y-2" data-testid="dict-mnemonics-list">
              {mnemonics.length === 0 && (
                <p
                  className="rounded-2xl border border-dashed border-border bg-surface-2/50 p-3.5 text-xs text-ink-muted leading-relaxed"
                  data-testid="dict-mnemonics-empty"
                >
                  Chưa có mẹo nhớ nào cho chữ này. Bạn có thể nhờ <span lang="zh-CN">咚咚</span> gợi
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
                        <span className="px-2 py-0.5 rounded-full bg-primary-soft text-primary text-[10px] font-semibold">
                          AI Chiết tự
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
    </article>
  );
}
