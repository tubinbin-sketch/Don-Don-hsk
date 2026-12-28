import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLibraryParams } from '../../hooks/useLibraryParams';
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Library,
  PenLine,
  RotateCcw,
  SlidersHorizontal,
  Volume2,
} from 'lucide-react';
import { PUBLIC_DOMAIN_LITERATURE, type LiteratureWorkEntry } from '../../utils/hskContentEngine';
import { buildGrammarLessons, type GrammarExercise, type GrammarLesson } from '../../data/grammarPractice';
import { normalizeSearchText } from '../../utils/chineseEngine';
import { speakChinese } from '../../utils/speech';
import { RoomHeader } from '../ui/RoomHeader';
import { useReveal } from '../../hooks/useReveal';
import { Badge, Button, Card, IconButton, ProgressBar, SearchBar, Tabs } from '../ui';
import { StudentLayout } from '../layout/Layouts';

export interface LiteratureAndGrammarBrowserProps {
  onLookupWord?: (hanzi: string) => void;
}

type LibraryTab = 'grammar' | 'literature';
type LiteratureKind = LiteratureWorkEntry['kind'];

const GRAMMAR_LESSONS: GrammarLesson[] = buildGrammarLessons();
const LITERATURE_WORKS: LiteratureWorkEntry[] = [...PUBLIC_DOMAIN_LITERATURE].sort(
  (a, b) => a.hskLevel - b.hskLevel
);
const LEVELS = [1, 2, 3, 4, 5, 6] as const;
const KIND_LABEL: Record<LiteratureKind, string> = {
  poem: 'Thơ',
  idiom: 'Thành ngữ',
  essay: 'Văn cổ',
};
const HAS_HANZI = /[\u4e00-\u9fff]/;
const PROGRESS_KEY = 'hanmeng-library-progress-v1';

interface LibraryProgress {
  grammar: string[];
  literature: string[];
}

function readProgress(): LibraryProgress {
  try {
    const raw = window.localStorage.getItem(PROGRESS_KEY);
    if (!raw) return { grammar: [], literature: [] };
    const parsed = JSON.parse(raw) as Partial<LibraryProgress>;
    return {
      grammar: Array.isArray(parsed.grammar) ? parsed.grammar : [],
      literature: Array.isArray(parsed.literature) ? parsed.literature : [],
    };
  } catch {
    return { grammar: [], literature: [] };
  }
}

function writeProgress(progress: LibraryProgress) {
  try {
    window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // Storage can be full or blocked. Progress then lasts only for this visit.
  }
}

function matchesQuery(fields: string[], query: string) {
  const q = normalizeSearchText(query);
  if (!q) return true;
  return fields.some((field) => normalizeSearchText(field).includes(q));
}

/** Thư viện Ngữ pháp HSK và Văn học Trung Hoa (tác phẩm thuộc phạm vi công cộng). */
export function LiteratureAndGrammarBrowser({ onLookupWord }: LiteratureAndGrammarBrowserProps) {
  useReveal();
  const [params, updateParams] = useLibraryParams();
  const tab: LibraryTab = params.get('muc') === 'van-hoc' ? 'literature' : 'grammar';
  const query = params.get('tim') ?? '';
  const level = LEVELS.find((lv) => String(lv) === params.get('hsk')) ?? null;
  const kind = tab === 'literature'
    ? (Object.keys(KIND_LABEL) as LiteratureKind[]).find(k => k === params.get('loai'))
    : undefined;
  const [showFilters, setShowFilters] = useState(false);
  const activeFilters = [level && 'HSK ' + level, kind && KIND_LABEL[kind]].filter(Boolean).join(' · ');
  const selectedId = params.get('bai');

  const search = useRef<HTMLInputElement>(null);
  const detail = useRef<HTMLDivElement>(null);
  const backButton = useRef<HTMLButtonElement>(null);
  const itemsNav = useRef<HTMLElement>(null);
  const previousLesson = useRef<string | null>(null);
  const [progress, setProgress] = useState<LibraryProgress>(readProgress);

  const grammarList = useMemo(
    () =>
      GRAMMAR_LESSONS.filter(
        (g) =>
          (level === null || g.level === level) &&
          matchesQuery([g.title, g.pattern, g.explanationVi, ...g.keywords], query)
      ),
    [level, query]
  );
  const literatureList = useMemo(
    () =>
      LITERATURE_WORKS.filter(
        (w) =>
          (level === null || w.hskLevel === level) &&
          (!kind || w.kind === kind) &&
          matchesQuery([
            w.titleHanzi, w.titlePinyin, w.titleVi, w.author, KIND_LABEL[w.kind],
            ...w.lines.flatMap((line) => [line.hanzi, line.pinyin, line.vi]),
          ], query)
      ),
    [level, kind, query]
  );

  const visibleIds = tab === 'grammar' ? grammarList.map((g) => g.id) : literatureList.map((w) => w.id);
  const currentId = selectedId && visibleIds.includes(selectedId) ? selectedId : visibleIds[0];
  const hasSelection = Boolean(selectedId && currentId === selectedId);
  const currentIndex = currentId ? visibleIds.indexOf(currentId) : -1;
  const learned = new Set(progress[tab]);
  const total = tab === 'grammar' ? GRAMMAR_LESSONS.length : LITERATURE_WORKS.length;
  const learnedCount = progress[tab].length;

  useEffect(() => {
    writeProgress(progress);
  }, [progress]);

  // On a narrow screen the list and lesson share the same space. Return to the
  // selected row even after stepping through several lessons or using Back.
  useEffect(() => {
    const last = previousLesson.current;
    previousLesson.current = hasSelection ? selectedId : null;
    if (!window.matchMedia('(width < 64rem)').matches) {
      if (!hasSelection || !detail.current) return;
      // Reading to the end of a long lesson must not leave the next one
      // scrolled to its exercises. Keep keyboard focus in the list if used.
      const title = detail.current.querySelector('h2');
      if (!itemsNav.current?.contains(document.activeElement)) {
        title?.focus({ preventScroll: true });
        itemsNav.current?.querySelector('[aria-current="true"]')
          ?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      }
      const inset = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
      if (detail.current.getBoundingClientRect().top < inset ||
          (title && title.getBoundingClientRect().bottom > window.innerHeight)) {
        detail.current.scrollIntoView({ block: 'start', behavior: 'instant' });
      }
      return;
    }
    const target = hasSelection ? backButton.current : last && Array.from(
      itemsNav.current?.querySelectorAll<HTMLButtonElement>('button[data-lesson]') ?? []
    ).find(button => button.dataset.lesson === last);
    if (!target) return;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: hasSelection ? 'start' : 'nearest', behavior: 'instant' });
  }, [hasSelection, selectedId]);

  const select = (id: string) => updateParams({ bai: id }, hasSelection);

  const setLearned = (section: LibraryTab, id: string, value: boolean) => {
    setProgress((prev) => {
      const has = prev[section].includes(id);
      if (has === value) return prev;
      return {
        ...prev,
        [section]: value ? [...prev[section], id] : prev[section].filter((x) => x !== id),
      };
    });
  };

  const goRelative = (delta: number) => {
    const next = visibleIds[currentIndex + delta];
    if (next) select(next);
  };

  const groups = LEVELS.map((lv) => ({
    level: lv,
    items:
      tab === 'grammar'
        ? grammarList.filter((g) => g.level === lv).map((g) => ({ id: g.id, primary: g.title, secondary: g.category }))
        : literatureList
            .filter((w) => w.hskLevel === lv)
            .map((w) => ({ id: w.id, primary: `${w.titleHanzi}`, secondary: `${w.titleVi} · ${KIND_LABEL[w.kind]}` })),
  })).filter((g) => g.items.length > 0);

  const activeGrammar = tab === 'grammar' ? GRAMMAR_LESSONS.find((g) => g.id === currentId) : undefined;
  const activeWork = tab === 'literature' ? LITERATURE_WORKS.find((w) => w.id === currentId) : undefined;

  return (
    <StudentLayout
      breadcrumbs={[
        { label: 'Tổng quan', to: '/' },
        { label: 'Ngữ pháp & Văn học' },
      ]}
    >
      <RoomHeader
        skill="grammar"
        icon={Library}
        title="Ngữ pháp & Văn học"
        hanzi="语法 · 文学"
        description="Chọn cấp HSK để luyện mẫu câu, đọc thơ và học thành ngữ."
        className="max-sm:[&_p]:sr-only"
        testId="literature-room-header"
      />

      <Tabs
        label="Chọn thư viện"
        idPrefix="library"
        className="max-sm:*:flex-1 max-sm:*:justify-center max-sm:*:px-1 max-[25rem]:[&_svg]:hidden max-[22rem]:[&_span]:hidden"
        activeId={tab}
        onChange={(id) => {
          setShowFilters(false);
          updateParams({ muc: id === 'literature' ? 'van-hoc' : null, bai: null, tim: null, hsk: null, loai: null }, false);
        }}
        items={[
          { id: 'grammar', label: 'Ngữ pháp', icon: PenLine, count: GRAMMAR_LESSONS.length },
          { id: 'literature', label: 'Văn học', icon: BookOpen, count: LITERATURE_WORKS.length },
        ]}
      />

      <div
        role="tabpanel"
        id={`library-panel-${tab}`}
        aria-labelledby={`library-tab-${tab}`}
        className="mt-4 space-y-4"
      >
        {/* Bộ lọc */}
        <div className={'flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-surface p-3 sm:gap-x-4 sm:gap-y-3 sm:p-4' +
          (hasSelection ? ' max-lg:hidden' : '')}>
          <div className="min-w-0 flex-1 sm:w-64 sm:flex-none">
            <SearchBar
              ref={search}
              maxLength={100}
              size="sm"
              label={tab === 'grammar' ? 'Tìm điểm ngữ pháp' : 'Tìm tác phẩm'}
              hideLabel
              placeholder={tab === 'grammar' ? '把, so sánh…' : '李白, 春晓…'}
              value={query}
              onChange={(e) => updateParams({ tim: e.target.value, bai: null })}
              onClear={() => {
                updateParams({ tim: null, bai: null });
                search.current?.focus();
              }}
            />
          </div>
          <Button
            size="sm"
            variant={activeFilters || showFilters ? 'primary' : 'secondary'}
            icon={SlidersHorizontal}
            aria-controls="library-filters"
            aria-expanded={showFilters}
            className="sm:hidden"
            onClick={() => setShowFilters(open => !open)}
          >
            <span className="max-[22rem]:sr-only">Lọc</span>
          </Button>
          <div id="library-filters" className={showFilters ? 'grid w-full gap-2 sm:contents' : 'hidden sm:contents'}>
            <div role="group" aria-label="Lọc theo cấp HSK" className="grid w-full grid-cols-4 gap-1.5 max-sm:[&>button:first-child]:col-span-2 sm:flex sm:w-auto sm:flex-wrap">
              <FilterChip active={level === null} onClick={() => updateParams({ hsk: null, bai: null })}>
                Tất cả
              </FilterChip>
              {LEVELS.map((lv) => (
                <FilterChip key={lv} active={level === lv} onClick={() => updateParams({ hsk: String(lv), bai: null })}>
                  HSK {lv}
                </FilterChip>
              ))}
            </div>
            {tab === 'literature' && (
              <div role="group" aria-label="Lọc theo thể loại" className="grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:flex-wrap">
                <FilterChip active={!kind} onClick={() => updateParams({ loai: null, bai: null })}>
                  Mọi thể loại
                </FilterChip>
                {(Object.keys(KIND_LABEL) as LiteratureKind[]).map((k) => (
                  <FilterChip key={k} active={kind === k} onClick={() => updateParams({ loai: k, bai: null })}>
                    {KIND_LABEL[k]}
                  </FilterChip>
                ))}
              </div>
            )}
          </div>
          {activeFilters && !showFilters && (
            <div className="flex w-full flex-wrap items-center justify-between gap-1 text-xs sm:hidden">
              <span>{activeFilters}</span>
              <button type="button" className="min-h-8 cursor-pointer font-semibold text-primary-text hover:underline"
                onClick={() => { updateParams({ hsk: null, loai: null, bai: null }); search.current?.focus(); }}>
                Bỏ lọc
              </button>
            </div>
          )}
          {visibleIds.length > 0 && (query || activeFilters) && (
            <span role="status" className="sr-only">{visibleIds.length} bài phù hợp</span>
          )}
          <ProgressBar
            value={learnedCount}
            max={total}
            tone="success"
            className="w-full max-sm:flex max-sm:items-center max-sm:gap-3 max-sm:[&>div:first-child]:mb-0 max-sm:[&>div:first-child]:shrink-0 sm:ml-auto sm:w-44"
            label={`Đã học ${learnedCount}/${total}`}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(14rem,28%)_minmax(0,1fr)]">
          {/* Danh sách */}
          <nav ref={itemsNav}
            aria-label={tab === 'grammar' ? 'Danh sách điểm ngữ pháp' : 'Danh sách tác phẩm'}
            className={`${hasSelection ? 'hidden lg:block' : ''} min-w-0 lg:sticky lg:top-24 lg:max-h-[calc(100vh-8rem)] lg:overflow-y-auto rounded-2xl border border-border bg-surface p-2`}
          >
            {groups.length === 0 ? (
              <div className="space-y-2 p-4">
                <p role="status" className="text-sm text-ink-muted">Không có bài phù hợp với bộ lọc hiện tại.</p>
                <Button size="sm" variant="outline" onClick={() => {
                  updateParams({ tim: null, loai: null, hsk: null, bai: null });
                  search.current?.focus();
                }}>
                  Xóa bộ lọc
                </Button>
              </div>
            ) : (
              groups.map((group) => {
                const done = group.items.filter((it) => learned.has(it.id)).length;
                return (
                  <section key={group.level} className="mb-2 last:mb-0">
                    <h3 className="flex items-center justify-between px-3 pb-1 pt-2 text-xs font-bold text-ink-muted">
                      <span>HSK {group.level}</span>
                      <span className="font-medium tabular-nums">
                        {done}/{group.items.length}
                      </span>
                    </h3>
                    <ul className="space-y-0.5">
                      {group.items.map((item) => {
                        const isActive = item.id === currentId;
                        const isDone = learned.has(item.id);
                        return (
                          <li key={item.id}>
                            <button
                              type="button"
                              data-lesson={item.id}
                              onClick={() => select(item.id)}
                              aria-current={isActive ? 'true' : undefined}
                              className={`flex w-full items-start gap-2.5 rounded-xl px-3 py-2 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                                isActive ? 'bg-primary-soft text-primary-text' : 'hover:bg-surface-2 text-ink'
                              }`}
                            >
                              <span
                                aria-hidden="true"
                                className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                                  isDone ? 'border-success bg-success text-on-primary' : 'border-border'
                                }`}
                              >
                                {isDone && <Check className="h-3 w-3" />}
                              </span>
                              <span className="min-w-0">
                                <span
                                  className={`block text-sm font-semibold leading-snug [overflow-wrap:anywhere] ${tab === 'literature' ? 'font-hanzi' : ''}`}
                                >
                                  {item.primary}
                                </span>
                                <span className="block text-xs leading-relaxed text-ink-muted">{item.secondary}</span>
                              </span>
                              {isDone && <span className="sr-only">(đã học)</span>}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                );
              })
            )}
          </nav>

          {/* Nội dung */}
          <div ref={detail} className={`${hasSelection ? '' : 'hidden lg:block'} min-w-0`}>
            <Button
              variant="ghost"
              size="sm"
              icon={ArrowLeft}
              ref={backButton}
              className="mb-2 min-h-11 scroll-mt-[max(.75rem,env(safe-area-inset-top))] lg:hidden"
              onClick={() => updateParams({ bai: null })}
            >
              Danh sách
            </Button>

            {activeGrammar && (
              <GrammarLessonView
                key={activeGrammar.id}
                lesson={activeGrammar}
                learned={learned.has(activeGrammar.id)}
                onLearnedChange={(v) => setLearned('grammar', activeGrammar.id, v)}
                onLookupWord={onLookupWord}
              />
            )}
            {activeWork && (
              <LiteratureWorkView
                key={activeWork.id}
                work={activeWork}
                learned={learned.has(activeWork.id)}
                onLearnedChange={(v) => setLearned('literature', activeWork.id, v)}
                onLookupWord={onLookupWord}
              />
            )}
            {currentIndex >= 0 && (
              <div className="mt-3 flex items-center justify-between gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  icon={ChevronLeft}
                  disabled={currentIndex <= 0}
                  onClick={() => goRelative(-1)}
                >
                  Bài trước
                </Button>
                <span className="text-xs text-ink-muted tabular-nums">
                  {currentIndex + 1}/{visibleIds.length}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={currentIndex >= visibleIds.length - 1}
                  onClick={() => goRelative(1)}
                >
                  Bài sau
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>
    </StudentLayout>
  );
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`min-h-9 rounded-full px-1 sm:px-3 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
        active ? 'bg-primary text-on-primary' : 'bg-surface-2 text-ink-muted hover:text-ink'
      }`}
    >
      {children}
    </button>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h3 className="mb-2 text-sm font-bold text-ink">{children}</h3>;
}

function ListenButton({ text, label }: { text: string; label: string }) {
  return <IconButton size="sm" variant="ghost" icon={Volume2} label={label} onClick={() => speakChinese(text)} />;
}

function LearnedToggle({ learned, onChange }: { learned: boolean; onChange: (v: boolean) => void }) {
  return (
    <Button
      variant={learned ? 'secondary' : 'outline'}
      size="sm"
      icon={learned ? Check : undefined}
      aria-pressed={learned}
      onClick={() => onChange(!learned)}
    >
      {learned ? 'Đã học' : 'Đánh dấu đã học'}
    </Button>
  );
}

/* -------------------------------------------------------------- Grammar */

function GrammarLessonView({
  lesson,
  learned,
  onLearnedChange,
  onLookupWord,
}: {
  lesson: GrammarLesson;
  learned: boolean;
  onLearnedChange: (v: boolean) => void;
  onLookupWord?: (hanzi: string) => void;
}) {
  const [answers, setAnswers] = useState<(number | null)[]>(() => lesson.exercises.map(() => null));
  const correctCount = answers.filter((a, i) => a === lesson.exercises[i]?.correctIndex).length;
  const allAnswered = answers.every((a) => a !== null);

  useEffect(() => {
    if (lesson.exercises.length > 0 && correctCount === lesson.exercises.length) onLearnedChange(true);
    // onLearnedChange is a new function on each render of the parent.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [correctCount, lesson.exercises.length]);

  return (
    <Card className="animate-fade-in space-y-6">
      <header className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="primary">HSK {lesson.level}</Badge>
          <Badge>{lesson.category}</Badge>
          <div className="ml-auto">
            <LearnedToggle learned={learned} onChange={onLearnedChange} />
          </div>
        </div>
        <h2 tabIndex={-1} className="text-xl font-bold text-ink sm:text-2xl">{lesson.title}</h2>
        <p className="rounded-xl bg-primary-soft px-4 py-3 text-base font-semibold text-primary">
          {lesson.pattern}
        </p>
        <p className="text-sm leading-relaxed text-ink">{lesson.explanationVi}</p>
        {onLookupWord && lesson.keywords.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-ink-muted">Tra từ:</span>
            {lesson.keywords.map((kw) => (
              <button
                key={kw}
                type="button"
                onClick={() => onLookupWord(kw)}
                className="rounded-lg border border-border bg-surface-2 px-2 py-0.5 font-hanzi text-sm text-ink hover:border-primary cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                {kw}
              </button>
            ))}
          </div>
        )}
      </header>

      <section>
        <SectionTitle>Ví dụ</SectionTitle>
        <ul className="divide-y divide-border rounded-xl border border-border">
          {lesson.examples.map((ex) => (
            <li key={ex.zh} className="flex items-start gap-2 px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="font-hanzi text-base text-ink">{ex.zh}</p>
                <p className="text-xs text-ink-muted">{ex.pinyin}</p>
                <p className="text-sm text-ink">{ex.vi}</p>
              </div>
              <ListenButton text={ex.zh} label={`Nghe câu ${ex.zh}`} />
            </li>
          ))}
        </ul>
      </section>

      {(lesson.comparison || lesson.mistakes.length > 0) && (
        <section className="grid gap-3 md:grid-cols-2">
          {lesson.comparison && (
            <div className="rounded-xl border border-border bg-surface-2 p-3">
              <SectionTitle>Phân biệt với {lesson.comparison.with}</SectionTitle>
              <p className="text-sm leading-relaxed text-ink">{lesson.comparison.noteVi}</p>
            </div>
          )}
          {lesson.mistakes.length > 0 && (
            <div className="rounded-xl border border-border bg-surface-2 p-3">
              <SectionTitle>Lỗi hay gặp</SectionTitle>
              <ul className="space-y-3">
                {lesson.mistakes.map((m) => (
                  <li key={m.wrong} className="space-y-0.5 text-sm">
                    <p className="font-hanzi text-danger">
                      <span className="sr-only">Sai: </span>
                      <span aria-hidden="true">✗ </span>
                      <s>{m.wrong}</s>
                    </p>
                    <p className="font-hanzi text-success">
                      <span className="sr-only">Đúng: </span>
                      <span aria-hidden="true">✓ </span>
                      {m.right}
                    </p>
                    <p className="text-xs text-ink-muted">{m.note}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {lesson.exercises.length > 0 && (
        <section>
          <div className="mb-2 flex items-center justify-between gap-2">
            <SectionTitle>
              Luyện tập ({correctCount}/{lesson.exercises.length} đúng)
            </SectionTitle>
            {allAnswered && correctCount < lesson.exercises.length && (
              <Button
                variant="ghost"
                size="sm"
                icon={RotateCcw}
                onClick={() => setAnswers(lesson.exercises.map(() => null))}
              >
                Làm lại
              </Button>
            )}
          </div>
          <ol className="space-y-3">
            {lesson.exercises.map((ex, i) => (
              <ExerciseBlock
                key={`${lesson.id}-${i}`}
                index={i}
                exercise={ex}
                answer={answers[i]}
                onAnswer={(idx) => setAnswers((prev) => prev.map((a, j) => (j === i ? idx : a)))}
              />
            ))}
          </ol>
        </section>
      )}
    </Card>
  );
}

function ExerciseBlock({
  index,
  exercise,
  answer,
  onAnswer,
}: {
  index: number;
  exercise: GrammarExercise;
  answer: number | null;
  onAnswer: (idx: number) => void;
}) {
  const answered = answer !== null;
  const correct = answer === exercise.correctIndex;
  return (
    <li className="rounded-xl border border-border p-3">
      <p className="mb-2 text-sm font-semibold text-ink">
        {index + 1}. {exercise.prompt}
      </p>
      <div className="grid gap-1.5 sm:grid-cols-1">
        {exercise.options.map((opt, idx) => {
          const isRight = answered && idx === exercise.correctIndex;
          const isWrongPick = answered && idx === answer && !correct;
          return (
            <button
              key={opt}
              type="button"
              disabled={answered}
              onClick={() => onAnswer(idx)}
              className={`rounded-lg border px-3 py-2 text-left text-sm transition-colors ${HAS_HANZI.test(opt) ? 'font-hanzi' : ''} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                isRight
                  ? 'border-success bg-success-soft text-ink'
                  : isWrongPick
                    ? 'border-danger bg-tint-rose text-ink'
                    : 'border-border text-ink enabled:hover:border-primary enabled:cursor-pointer disabled:opacity-60'
              }`}
            >
              {opt}
            </button>
          );
        })}
      </div>
      {answered && (
        <p role="status" className={`mt-2 text-sm ${correct ? 'text-success' : 'text-danger'}`}>
          <strong>{correct ? 'Đúng. ' : 'Chưa đúng. '}</strong>
          <span className="text-ink">{exercise.explanationVi}</span>
        </p>
      )}
    </li>
  );
}

/* ----------------------------------------------------------- Literature */

function LiteratureWorkView({
  work,
  learned,
  onLearnedChange,
  onLookupWord,
}: {
  work: LiteratureWorkEntry;
  learned: boolean;
  onLearnedChange: (v: boolean) => void;
  onLookupWord?: (hanzi: string) => void;
}) {
  const [showPinyin, setShowPinyin] = useState(true);
  const [showTranslation, setShowTranslation] = useState(true);
  const [answer, setAnswer] = useState<number | null>(null);
  const q = work.comprehensionQuestion;
  const isPoem = work.kind === 'poem';

  const choose = (idx: number) => {
    setAnswer(idx);
    if (idx === q.correctIndex) onLearnedChange(true);
  };

  return (
    <Card className="animate-fade-in space-y-6">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="primary">HSK {work.hskLevel}</Badge>
          <Badge>{KIND_LABEL[work.kind]}</Badge>
          <div className="ml-auto">
            <LearnedToggle learned={learned} onChange={onLearnedChange} />
          </div>
        </div>
        <h2 tabIndex={-1} lang="zh-Hans" className="font-hanzi text-2xl font-bold text-ink sm:text-3xl">{work.titleHanzi}</h2>
        <p className="text-sm text-ink-muted">
          {work.titlePinyin} · {work.titleVi}
        </p>
        <p className="text-sm text-ink">
          {work.author} · {work.era}
        </p>
      </header>

      <div className="flex flex-wrap gap-2">
        <Button
          variant="primary"
          size="sm"
          icon={Volume2}
          onClick={() => speakChinese(work.lines.map((l) => l.hanzi).join(''))}
        >
          Nghe cả bài
        </Button>
        <Button
          variant="outline"
          size="sm"
          icon={showPinyin ? EyeOff : Eye}
          aria-pressed={showPinyin}
          onClick={() => setShowPinyin((v) => !v)}
        >
          Pinyin
        </Button>
        <Button
          variant="outline"
          size="sm"
          icon={showTranslation ? EyeOff : Eye}
          aria-pressed={showTranslation}
          onClick={() => setShowTranslation((v) => !v)}
        >
          Bản dịch
        </Button>
      </div>

      <ol
        aria-label="Nguyên tác và chú giải"
        className={`mx-auto border-y border-border py-2 ${isPoem ? 'max-w-lg' : 'max-w-2xl'}`}
      >
        {work.lines.map((line, index) => (
          <li key={index} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 py-4">
            <div className="space-y-1">
              <p lang="zh-Hans" className="font-hanzi text-xl leading-relaxed text-ink [line-break:strict] sm:text-2xl">
                {line.hanzi}
              </p>
              {showPinyin && <p lang="zh-Latn-pinyin" className="text-sm leading-relaxed text-ink-muted">{line.pinyin}</p>}
              {showTranslation && <p className="text-base leading-relaxed text-ink">{line.vi}</p>}
            </div>
            <ListenButton text={line.hanzi} label={`Nghe: ${line.hanzi}`} />
          </li>
        ))}
      </ol>

      <section>
        <SectionTitle>Từ vựng trong bài</SectionTitle>
        <ul className="flex flex-wrap gap-2">
          {work.keyVocabulary.map((v) => (
            <li key={v.hanzi}>
              <button
                type="button"
                disabled={!onLookupWord}
                onClick={() => onLookupWord?.(v.hanzi)}
                className="rounded-xl border border-border bg-surface px-3 py-1.5 text-left enabled:hover:border-primary enabled:cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <span className="font-hanzi text-base text-ink">{v.hanzi}</span>
                <span className="ml-1.5 text-xs text-ink-muted">{v.pinyin}</span>
                <span className="block text-xs text-ink">{v.meaningVi}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="border-l-2 border-border pl-4">
        <SectionTitle>Bối cảnh</SectionTitle>
        <p className="text-sm leading-relaxed text-ink">{work.culturalNoteVi}</p>
      </section>

      <section>
        <SectionTitle>Câu hỏi đọc hiểu</SectionTitle>
        <p className="mb-2 text-sm text-ink">{q.questionVi}</p>
        <div className="grid gap-1.5">
          {q.options.map((opt, idx) => {
            const answered = answer !== null;
            const isRight = answered && idx === q.correctIndex;
            const isWrongPick = answered && idx === answer && answer !== q.correctIndex;
            return (
              <button
                key={opt}
                type="button"
                disabled={answered}
                onClick={() => choose(idx)}
                className={`rounded-lg border px-3 py-2 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                  isRight
                    ? 'border-success bg-success-soft text-ink'
                    : isWrongPick
                      ? 'border-danger bg-tint-rose text-ink'
                      : 'border-border text-ink enabled:hover:border-primary enabled:cursor-pointer disabled:opacity-60'
                }`}
              >
                {opt}
              </button>
            );
          })}
        </div>
        {answer !== null && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <p role="status" className={`text-sm ${answer === q.correctIndex ? 'text-success' : 'text-danger'}`}>
              <strong>{answer === q.correctIndex ? 'Đúng. ' : 'Chưa đúng. '}</strong>
              <span className="text-ink">{q.explanationVi}</span>
            </p>
            {answer !== q.correctIndex && (
              <Button variant="ghost" size="sm" icon={RotateCcw} onClick={() => setAnswer(null)}>
                Thử lại
              </Button>
            )}
          </div>
        )}
      </section>
    </Card>
  );
}
