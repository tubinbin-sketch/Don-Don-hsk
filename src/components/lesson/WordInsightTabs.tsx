import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  Compass,
  CornerDownRight,
  Lightbulb,
  Plus,
  Puzzle,
  Volume2,
  X,
} from 'lucide-react';
import type { StrokeData, VocabSlide } from '../../data/chineseData';
import { COMMON_COLLOCATIONS_MAP } from '../../utils/chineseEngine';
import {
  alignHanVietToChars,
  alignPinyinToChars,
  COLLOCATION_TYPE_LABELS,
  CollocationItem,
  CollocationType,
  getCharacterInsight,
  getWordInsight,
  STRUCTURE_LABELS,
  WordRef,
} from '../../utils/lessonInsights';
import { cancelChineseSpeech, speakChinese, subscribeSpeakingState } from '../../utils/speech';
import { GlassIcon } from '../ui/GlassIcon';
import { MiZiGeBackdrop } from '../ui/MiZiGe';
import { PinyinText } from './LessonWordHero';

export type InsightTabId = 'radical' | 'grammar' | 'collocations';

const TABS: { id: InsightTabId; testId: string; icon: typeof Puzzle; label: string; full: string }[] = [
  { id: 'radical', testId: 'col1-tab-radical', icon: Puzzle, label: 'Chiết tự', full: 'Chiết tự & Mẹo nhớ' },
  { id: 'grammar', testId: 'col1-tab-grammar', icon: Compass, label: 'Ngữ pháp', full: 'Ngữ pháp & Cấu trúc' },
  { id: 'collocations', testId: 'col1-tab-collocations', icon: BookOpen, label: 'Từ đi kèm', full: 'Từ đi kèm & Mở rộng' },
];

/** Highlights every occurrence of `word` inside a Chinese sentence. */
function HighlightWord({ text, word }: { text: string; word: string }) {
  if (!word || !text.includes(word)) return <>{text}</>;
  const parts = text.split(word);
  return (
    <>
      {parts.map((p, i) => (
        <React.Fragment key={i}>
          {p}
          {i < parts.length - 1 && <span className="font-semibold text-primary">{word}</span>}
        </React.Fragment>
      ))}
    </>
  );
}

const ROLE_LABEL: Record<'meaning' | 'sound' | 'shape', { label: string; cls: string }> = {
  meaning: { label: 'Nghĩa', cls: 'text-success bg-success-soft' },
  sound: { label: 'Âm', cls: 'text-gold bg-highlight/15' },
  shape: { label: 'Hình', cls: 'text-ink-muted bg-surface-2' },
};

/* -------------------------------------------------------------------------- */
/* Chiết tự                                                                    */
/* -------------------------------------------------------------------------- */

function RadicalPanel({
  slide,
  characters,
  mnemonic,
}: {
  slide: VocabSlide;
  characters: StrokeData[];
  mnemonic: string;
}) {
  const pinyins = alignPinyinToChars(slide.pinyin, characters.length);
  const hanViets = alignHanVietToChars(slide.hanViet, characters.length);
  return (
    <div className="space-y-3 pt-3" data-testid="col1-radical-panel">
      {characters.map((ch, idx) => {
        const info = getCharacterInsight(ch, { pinyin: pinyins?.[idx], hanViet: hanViets?.[idx] });
        const parts =
          info.components.length > 0
            ? info.components
            : info.radicalGlyph && info.radicalGlyph !== ch.char
            ? [{ glyph: info.radicalGlyph, name: `Bộ ${info.radicalName}`, role: 'meaning' as const, note: '' }]
            : [];
        return (
          <div key={`${ch.char}-${idx}`} className="rounded-2xl liquid-glass-bar p-3" data-testid={`radical-breakdown-${ch.char}`}>
            <div
              className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2"
              role="img"
              aria-label={
                parts.length > 1
                  ? `${parts.map((p) => `${p.glyph} ${p.name}`).join(' cộng ')} thành chữ ${ch.char}`
                  : `Chữ ${ch.char}`
              }
            >
              {parts.length > 1 &&
                parts.map((p, i) => (
                  <React.Fragment key={p.glyph + i}>
                    {i > 0 && <Plus className="h-4 w-4 text-ink-subtle" aria-hidden="true" />}
                    <span className="flex flex-col items-center gap-1">
                      <span className="mizige-tile h-12 w-12 sm:h-14 sm:w-14">
                        <span lang="zh-CN" className="font-hanzi text-[30px] sm:text-[34px] leading-none text-ink">
                          {p.glyph}
                        </span>
                      </span>
                      <span className="max-w-[86px] text-center text-[11px] leading-tight text-ink-muted">{p.name}</span>
                      <span className={`rounded-full px-1.5 py-px text-[10px] font-semibold ${ROLE_LABEL[p.role].cls}`}>
                        {ROLE_LABEL[p.role].label}
                      </span>
                    </span>
                  </React.Fragment>
                ))}
              {parts.length > 1 && <ArrowRight className="h-4 w-4 text-primary" aria-hidden="true" />}
              <span className="flex flex-col items-center gap-1">
                <span className="mizige-tile h-14 w-14 sm:h-16 sm:w-16" aria-pressed="true">
                  <MiZiGeBackdrop className="text-primary/45" frame={false} lineWidth={0.9} />
                  <span lang="zh-CN" className="relative font-hanzi text-[38px] sm:text-[44px] leading-none text-ink">
                    {ch.char}
                  </span>
                </span>
                <PinyinText pinyin={info.pinyin} toneColors={false} className="text-xs font-semibold" />
              </span>
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-ink-muted">
              {info.meaning && <span className="text-ink font-medium">{info.meaning}</span>}
              <span>
                Bộ <span lang="zh-CN" className="font-hanzi text-ink">{info.radicalGlyph}</span> {info.radicalName}
              </span>
              <span className="tabular-nums">{info.strokeCount} nét</span>
              {info.structure && (
                <span>
                  {STRUCTURE_LABELS[info.structure].label}{' '}
                  <span lang="zh-CN" className="font-hanzi text-ink-subtle">{STRUCTURE_LABELS[info.structure].zh}</span>
                </span>
              )}
            </div>
            {info.tip && <p className="mt-1.5 text-center text-sm text-ink-muted leading-relaxed">{info.tip}</p>}
          </div>
        );
      })}

      {mnemonic && (
        <div className="flex items-start gap-3 rounded-2xl bg-highlight/10 p-3" data-testid="word-mnemonic">
          <GlassIcon icon={Lightbulb} tone="gold" size="sm" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-gold">Mẹo nhớ nhanh</div>
            <p className="text-sm text-ink leading-relaxed">{mnemonic}</p>
          </div>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Ngữ pháp                                                                    */
/* -------------------------------------------------------------------------- */

function FormulaPills({ parts, word }: { parts: string[]; word: string }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" data-testid="grammar-formula-row">
      {parts.map((p, i) => {
        const isChinese = /[一-鿿]/.test(p) && !/[a-zA-ZÀ-ỹ]{2,}/.test(p);
        const isWord = p.includes(word);
        return (
          <React.Fragment key={i}>
            {i > 0 && (
              <span className="text-ink-subtle text-sm" aria-hidden="true">
                +
              </span>
            )}
            <span
              className={`glass-pill px-3 py-1 text-sm ${isWord ? 'font-semibold text-primary' : isChinese ? 'text-ink' : 'text-ink-muted'}`}
              data-tone={isWord ? 'primary' : undefined}
            >
              <span lang={isChinese ? 'zh-CN' : undefined} className={isChinese ? 'font-hanzi' : ''}>
                {p}
              </span>
            </span>
          </React.Fragment>
        );
      })}
    </div>
  );
}

function GrammarPanel({
  slide,
  insight,
  speechRate,
  toneColors,
}: {
  slide: VocabSlide;
  insight: ReturnType<typeof getWordInsight>;
  speechRate: number;
  toneColors: boolean;
}) {
  const [playingIdx, setPlayingIdx] = useState<number | null>(null);
  useEffect(() => subscribeSpeakingState((on) => !on && setPlayingIdx(null)), []);
  useEffect(() => setPlayingIdx(null), [slide.id]);

  return (
    <div className="space-y-3 pt-3" data-testid="hsk3-grammar-point-box">
      {insight.formulas.length > 0 && (
        <div className="space-y-2 rounded-2xl liquid-glass-bar p-3" data-testid="hsk3-grammar-formula">
          {insight.formulaTitle && <div className="text-xs font-semibold text-ink-muted">{insight.formulaTitle}</div>}
          {insight.formulas.map((parts, i) => (
            <React.Fragment key={i}>
              {i > 0 && <div className="text-[11px] font-medium uppercase tracking-wide text-ink-subtle">hoặc</div>}
              <FormulaPills parts={parts} word={slide.hanzi} />
            </React.Fragment>
          ))}
        </div>
      )}

      {insight.mistakes.map((mk, i) => (
        <div key={i} className="rounded-2xl border border-accent/25 bg-accent-soft/40 p-3" data-testid="grammar-common-mistake">
          <div className="mb-2 text-xs font-semibold text-accent">Lỗi người Việt hay mắc</div>
          <div className="space-y-1.5">
            <div className="flex items-start gap-2">
              <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-accent/15 text-accent" aria-label="Sai">
                <X className="h-3 w-3" strokeWidth={3} />
              </span>
              <span lang="zh-CN" className="font-hanzi text-base text-ink-muted line-through decoration-accent/70">
                {mk.wrong}
              </span>
            </div>
            <div className="flex items-start gap-2">
              <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-success-soft text-success" aria-label="Đúng">
                <Check className="h-3 w-3" strokeWidth={3} />
              </span>
              <span lang="zh-CN" className="font-hanzi text-base text-ink">
                {mk.right}
              </span>
            </div>
          </div>
          <p className="mt-2 flex gap-1.5 text-sm text-ink-muted leading-relaxed">
            <CornerDownRight className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{mk.note}</span>
          </p>
        </div>
      ))}

      <div className="space-y-2" data-testid="grammar-examples">
        {insight.examples.map((ex, i) => (
          <div key={i} className="flex items-start gap-3 rounded-2xl liquid-glass-bar p-3">
            <button
              type="button"
              data-testid={`grammar-example-play-${i}`}
              aria-label={`Nghe câu ví dụ ${i + 1}`}
              aria-pressed={playingIdx === i}
              onClick={() => {
                if (playingIdx === i) {
                  cancelChineseSpeech();
                  setPlayingIdx(null);
                  return;
                }
                speakChinese(ex.hanzi, speechRate);
                setPlayingIdx(i);
              }}
              className={`relative grid h-11 w-11 shrink-0 place-items-center rounded-full cursor-pointer ${playingIdx === i ? 'audio-wave' : ''}`}
            >
              <GlassIcon icon={Volume2} size="md" tone={playingIdx === i ? 'solid' : 'primary'} className="!rounded-full" />
            </button>
            <div className="min-w-0 flex-1 space-y-0.5 text-left">
              <p lang="zh-CN" className="font-hanzi text-lg text-ink leading-snug">
                <HighlightWord text={ex.hanzi} word={slide.hanzi} />
              </p>
              <PinyinText pinyin={ex.pinyin} toneColors={toneColors} className="block text-sm" />
              <p className="text-sm text-ink-muted">{ex.meaning}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Từ đi kèm                                                                   */
/* -------------------------------------------------------------------------- */

function WordChip({
  item,
  word,
  onClick,
  testId,
  tone = 'default',
}: {
  item: WordRef;
  word?: string;
  onClick: () => void;
  testId?: string;
  tone?: 'default' | 'syn' | 'ant';
}) {
  const toneCls = tone === 'syn' ? 'hover:ring-success/40' : tone === 'ant' ? 'hover:ring-accent/40' : 'hover:ring-primary/40';
  return (
    <button
      type="button"
      data-testid={testId}
      onClick={onClick}
      className={`group flex w-full min-h-11 items-center justify-between gap-2 rounded-2xl liquid-glass-bar px-3 py-2 text-left ring-1 ring-transparent transition-[box-shadow,transform] active:scale-[0.98] cursor-pointer ${toneCls}`}
    >
      <span className="min-w-0">
        <span lang="zh-CN" className="font-hanzi text-base text-ink">
          {word ? <HighlightWord text={item.hanzi} word={word} /> : item.hanzi}
        </span>
        <span className="ml-1.5 text-xs text-primary">{item.pinyin}</span>
        <span className="block text-xs text-ink-muted leading-snug">{item.meaning}</span>
      </span>
      <Volume2 className="h-4 w-4 shrink-0 text-ink-subtle group-hover:text-primary" aria-hidden="true" />
    </button>
  );
}

function CollocationsPanel({
  slide,
  insight,
  speechRate,
  findSlideIndex,
  onJumpToSlide,
  onAddWord,
}: {
  slide: VocabSlide;
  insight: ReturnType<typeof getWordInsight>;
  speechRate: number;
  findSlideIndex: (hanzi: string) => number;
  onJumpToSlide: (index: number) => void;
  onAddWord?: (hanzi: string) => void;
}) {
  const [lookup, setLookup] = useState<WordRef | null>(null);
  const lookupRef = useRef<HTMLDivElement>(null);
  useEffect(() => setLookup(null), [slide.id]);
  useEffect(() => {
    if (lookup) lookupRef.current?.focus();
  }, [lookup]);

  const collocations: CollocationItem[] = useMemo(() => {
    if (insight.collocations.length > 0) return insight.collocations;
    const known = COMMON_COLLOCATIONS_MAP[slide.hanzi] || [];
    return known.map((c) => ({ ...c, type: null }));
  }, [insight.collocations, slide.hanzi]);

  const groups = useMemo(() => {
    const map = new Map<CollocationType | 'other', CollocationItem[]>();
    for (const c of collocations) {
      const key = c.type || 'other';
      map.set(key, [...(map.get(key) || []), c]);
    }
    return Array.from(map.entries());
  }, [collocations]);

  const crossLookup = (ref: WordRef) => {
    speakChinese(ref.hanzi, speechRate);
    const idx = findSlideIndex(ref.hanzi);
    if (idx >= 0) {
      onJumpToSlide(idx);
      return;
    }
    setLookup(ref);
  };

  const relationGroups: { key: string; label: string; items: WordRef[]; tone: 'syn' | 'ant' | 'default' }[] = [
    { key: 'syn', label: 'Đồng nghĩa', items: insight.synonyms, tone: 'syn' },
    { key: 'ant', label: 'Trái nghĩa', items: insight.antonyms, tone: 'ant' },
    { key: 'rel', label: 'Liên quan', items: insight.related, tone: 'default' },
  ].filter((g) => g.items.length > 0) as { key: string; label: string; items: WordRef[]; tone: 'syn' | 'ant' | 'default' }[];

  return (
    <div className="space-y-3 pt-3 text-left" data-testid="col1-collocations-panel">
      {groups.length === 0 ? (
        <p className="rounded-2xl bg-surface-2/70 px-3 py-3 text-sm text-ink-muted">
          Chưa có cụm từ đi kèm cho “{slide.hanzi}”. Hỏi 咚咚 ở góc trên để được gợi ý thêm.
        </p>
      ) : (
        groups.map(([type, items]) => (
          <div key={type}>
            <div className="mb-1.5 flex items-center gap-2 text-xs font-semibold text-ink-muted">
              {type === 'other' ? (
                <span>
                  Cụm từ hay dùng <span lang="zh-CN" className="font-hanzi">常用搭配</span>
                </span>
              ) : (
                <>
                  <span className="glass-pill px-2 py-0.5 text-ink">{COLLOCATION_TYPE_LABELS[type].label}</span>
                  <span lang="zh-CN" className="font-hanzi text-ink-subtle">{COLLOCATION_TYPE_LABELS[type].zh}</span>
                </>
              )}
            </div>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {items.map((c, i) => (
                <WordChip
                  key={c.hanzi + i}
                  item={c}
                  word={slide.hanzi}
                  testId={`collocation-chip-${c.hanzi}`}
                  onClick={() => speakChinese(c.hanzi, speechRate)}
                />
              ))}
            </div>
          </div>
        ))
      )}

      {relationGroups.length > 0 && (
        <div className="space-y-2 border-t border-border pt-3" data-testid="word-relations">
          {relationGroups.map((g) => (
            <div key={g.key}>
              <div className={`mb-1.5 text-xs font-semibold ${g.tone === 'syn' ? 'text-success' : g.tone === 'ant' ? 'text-accent' : 'text-ink-muted'}`}>
                {g.label}
              </div>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {g.items.map((r) => {
                  const inDeck = findSlideIndex(r.hanzi) >= 0;
                  return (
                    <div key={r.hanzi} className="relative">
                      <WordChip item={r} tone={g.tone} testId={`relation-chip-${r.hanzi}`} onClick={() => crossLookup(r)} />
                      {inDeck && (
                        <span className="pointer-events-none absolute right-9 top-2 rounded-full bg-success-soft px-1.5 py-px text-[10px] font-semibold text-success">
                          Trong bài
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {lookup && (
        <div
          ref={lookupRef}
          tabIndex={-1}
          role="region"
          aria-label={`Tra cứu ${lookup.hanzi}`}
          data-testid="cross-lookup-card"
          className="flex items-center gap-3 rounded-2xl liquid-glass-card p-3 outline-none animate-pop-in"
        >
          <span className="mizige-tile h-14 min-w-14 px-2">
            <span lang="zh-CN" className="font-hanzi text-2xl leading-none text-ink">{lookup.hanzi}</span>
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-primary">{lookup.pinyin}</div>
            <div className="text-sm text-ink">{lookup.meaning}</div>
            <div className="text-xs text-ink-subtle">Chưa có trong bài học này</div>
          </div>
          <div className="flex shrink-0 flex-col gap-1.5">
            {onAddWord && (
              <button
                type="button"
                data-testid="cross-lookup-add-btn"
                onClick={() => {
                  onAddWord(lookup.hanzi);
                  setLookup(null);
                }}
                className="inline-flex h-9 items-center gap-1 rounded-xl bg-primary px-3 text-xs font-semibold text-on-primary hover:bg-primary-hover cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Thêm vào bài
              </button>
            )}
            <button
              type="button"
              onClick={() => setLookup(null)}
              className="inline-flex h-9 items-center justify-center rounded-xl border border-border px-3 text-xs font-medium text-ink-muted hover:text-ink cursor-pointer"
            >
              Đóng
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Tabs                                                                        */
/* -------------------------------------------------------------------------- */

export function WordInsightTabs({
  slide,
  characters,
  activeTab,
  onTabChange,
  speechRate,
  toneColors,
  findSlideIndex,
  onJumpToSlide,
  onAddWord,
}: {
  slide: VocabSlide;
  characters: StrokeData[];
  activeTab: InsightTabId;
  onTabChange: (tab: InsightTabId) => void;
  speechRate: number;
  toneColors: boolean;
  findSlideIndex: (hanzi: string) => number;
  onJumpToSlide: (index: number) => void;
  onAddWord?: (hanzi: string) => void;
}) {
  const insight = useMemo(() => getWordInsight(slide), [slide]);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const panelContentRef = useRef<HTMLDivElement | null>(null);
  // Giữ chiều cao khung bằng panel cao nhất đã xem của từ này, để đổi tab
  // Chiết tự · Ngữ pháp · Từ đi kèm không làm nhảy chiều cao trang.
  const [reservedPanelHeight, setReservedPanelHeight] = useState(0);
  const activeIndex = TABS.findIndex((t) => t.id === activeTab);
  const panelId = `word-insight-panel-${activeTab}`;
  const chars = characters.length > 0 ? characters : slide.characters;

  // Từ mới thì đo lại từ đầu: nội dung mỗi từ dài ngắn khác nhau.
  useEffect(() => {
    setReservedPanelHeight(0);
  }, [slide.id]);

  useEffect(() => {
    const node = panelContentRef.current;
    if (!node || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      const height = entries[0]?.contentRect.height ?? 0;
      if (height > 0) setReservedPanelHeight((prev) => (height > prev ? height : prev));
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [activeTab, slide.id]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    let next = activeIndex;
    if (e.key === 'ArrowRight') next = (activeIndex + 1) % TABS.length;
    else if (e.key === 'ArrowLeft') next = (activeIndex - 1 + TABS.length) % TABS.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = TABS.length - 1;
    else return;
    e.preventDefault();
    e.stopPropagation();
    onTabChange(TABS[next].id);
    tabRefs.current[next]?.focus();
  };

  return (
    <div className="pt-1">
      <div
        role="tablist"
        aria-label="Chiết tự · Ngữ pháp · Từ đi kèm"
        onKeyDown={onKeyDown}
        className="relative grid grid-cols-3 gap-1 rounded-2xl liquid-glass-bar p-1"
      >
        <span
          aria-hidden="true"
          data-testid="word-insight-sliding-pill"
          className="pointer-events-none absolute bottom-1 top-1 left-1 rounded-xl bg-surface shadow-[inset_0_0_0_1px_rgb(255_255_255/0.18),0_6px_16px_-10px_rgb(0_0_0/0.6)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
          style={{ width: 'calc((100% - 16px) / 3)', transform: `translateX(calc(${activeIndex} * (100% + 4px)))` }}
        />
        {TABS.map((tab, i) => {
          const Icon = tab.icon;
          const isActive = tab.id === activeTab;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`word-insight-tab-${tab.id}`}
              aria-selected={isActive}
              aria-controls={`word-insight-panel-${tab.id}`}
              tabIndex={isActive ? 0 : -1}
              data-testid={tab.testId}
              title={tab.full}
              onClick={() => onTabChange(tab.id)}
              className={`relative z-10 inline-flex h-10 items-center justify-center gap-1.5 rounded-xl px-2 text-sm whitespace-nowrap transition-all active:scale-[0.96] cursor-pointer ${
                isActive ? 'font-semibold text-primary' : 'font-medium text-ink-muted hover:text-ink'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <div
        role="tabpanel"
        id={panelId}
        aria-labelledby={`word-insight-tab-${activeTab}`}
        data-testid="word-insight-panel-frame"
        className="max-h-[250px] overflow-y-auto pr-1 transition-[min-height] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
        style={
          reservedPanelHeight
            ? { minHeight: `${Math.min(240, Math.ceil(reservedPanelHeight))}px` }
            : undefined
        }
      >
        <div ref={panelContentRef} key={`${slide.id}-${activeTab}`} className="stagger-spring-item">
          {activeTab === 'radical' ? (
            <RadicalPanel slide={slide} characters={chars} mnemonic={insight.mnemonic} />
          ) : activeTab === 'grammar' ? (
            <GrammarPanel slide={slide} insight={insight} speechRate={speechRate} toneColors={toneColors} />
          ) : (
            <CollocationsPanel
              slide={slide}
              insight={insight}
              speechRate={speechRate}
              findSlideIndex={findSlideIndex}
              onJumpToSlide={onJumpToSlide}
              onAddWord={onAddWord}
            />
          )}
        </div>
      </div>
    </div>
  );
}
