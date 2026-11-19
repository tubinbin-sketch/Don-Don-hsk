import React, { useMemo, useState } from 'react';
import { BookMarked, Search, Volume2, AlertTriangle, CheckCircle2 } from 'lucide-react';
import {
  GRAMMAR_CATEGORIES,
  HSK_GRAMMAR_LIBRARY,
  type GrammarCategory,
} from '../../data/grammarLibrary';
import { searchGrammarLibrary } from '../../utils/grammarSearch';
import { speakChinese } from '../../utils/speech';

export function GrammarLibraryPanel({
  onSelectWord,
}: {
  onSelectWord: (hanzi: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [selectedLevel, setSelectedLevel] = useState<number | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<GrammarCategory | 'all'>('all');

  const points = useMemo(
    () =>
      searchGrammarLibrary({
        query,
        level: selectedLevel,
        category: selectedCategory,
      }),
    [query, selectedLevel, selectedCategory]
  );

  return (
    <section
      data-testid="grammar-library-panel"
      aria-label="Thư viện Ngữ pháp HSK 1–6"
      className="space-y-4"
    >
      {/* Bộ lọc & tìm kiếm */}
      <div className="rounded-3xl bg-surface border border-border p-4 sm:p-5 space-y-3 shadow-(--ds-shadow-card)">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BookMarked className="h-4 w-4 text-primary" aria-hidden="true" />
            <h3 className="text-sm sm:text-base font-bold text-ink">
              Thư viện Ngữ pháp trọng tâm HSK 1–6
            </h3>
            <span className="px-2 py-0.5 rounded-full bg-primary-soft text-primary text-xs font-semibold">
              {points.length}/{HSK_GRAMMAR_LIBRARY.length} cấu trúc
            </span>
          </div>
          <p className="text-xs text-ink-muted">
            Bấm vào từ khóa Hán tự để mở thẳng trong Từ điển 127.000+ từ.
          </p>
        </div>

        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            data-testid="grammar-search-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm cấu trúc ngữ pháp (VD: 把, 被, 虽然, so sánh, bổ ngữ...)"
            aria-label="Tìm kiếm điểm ngữ pháp HSK"
            className="w-full h-11 rounded-2xl bg-surface-2 border border-border pl-10 pr-4 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-focus"
          />
        </div>

        {/* Bộ lọc cấp HSK */}
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Lọc theo cấp HSK">
          <button
            type="button"
            data-testid="grammar-level-all"
            onClick={() => setSelectedLevel(null)}
            className={`h-8 px-3 rounded-xl text-xs font-semibold transition cursor-pointer ${
              selectedLevel === null
                ? 'bg-primary text-on-primary'
                : 'bg-surface-2 text-ink-muted hover:text-ink border border-border'
            }`}
          >
            Tất cả HSK 1–6
          </button>
          {[1, 2, 3, 4, 5, 6].map((lv) => (
            <button
              key={lv}
              type="button"
              data-testid={`grammar-level-${lv}`}
              onClick={() => setSelectedLevel(selectedLevel === lv ? null : lv)}
              className={`h-8 px-3 rounded-xl text-xs font-semibold transition cursor-pointer ${
                selectedLevel === lv
                  ? 'bg-primary text-on-primary'
                  : 'bg-surface-2 text-ink-muted hover:text-ink border border-border'
              }`}
            >
              HSK {lv}
            </button>
          ))}
        </div>

        {/* Bộ lọc nhóm ngữ pháp */}
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Lọc theo nhóm ngữ pháp">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`h-7 px-2.5 rounded-lg text-[11px] font-medium transition cursor-pointer ${
              selectedCategory === 'all'
                ? 'bg-ink text-surface'
                : 'bg-surface-2 text-ink-muted hover:text-ink'
            }`}
          >
            Mọi nhóm
          </button>
          {GRAMMAR_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(selectedCategory === cat ? 'all' : cat)}
              className={`h-7 px-2.5 rounded-lg text-[11px] font-medium transition cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-ink text-surface'
                  : 'bg-surface-2 text-ink-muted hover:text-ink'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Danh sách điểm ngữ pháp */}
      {points.length === 0 ? (
        <p className="rounded-2xl border border-border bg-surface p-5 text-sm text-ink-muted text-center">
          Không tìm thấy điểm ngữ pháp khớp “{query}”. Thử xóa bộ lọc cấp HSK hoặc nhập từ khóa ngắn hơn.
        </p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2" data-testid="grammar-points-list">
          {points.map((point) => (
            <article
              key={point.id}
              data-testid={`grammar-card-${point.id}`}
              className="rounded-3xl bg-surface border border-border p-4 sm:p-5 space-y-3 shadow-(--ds-shadow-card)"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="px-2.5 py-0.5 rounded-full bg-primary-soft text-primary text-xs font-semibold">
                    HSK {point.level}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-surface-2 text-ink-muted text-xs font-medium">
                    {point.category}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {point.keywords.map((kw) => (
                    <button
                      key={kw}
                      type="button"
                      data-testid={`grammar-kw-${point.id}-${kw}`}
                      onClick={() => onSelectWord(kw)}
                      lang="zh-CN"
                      title={`Tra từ “${kw}” trong Từ điển`}
                      className="px-2 py-0.5 rounded-lg bg-surface-2 hover:bg-primary hover:text-on-primary border border-border font-hanzi text-xs font-semibold text-ink transition cursor-pointer"
                    >
                      {kw}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <h4 className="text-base font-bold text-ink">{point.title}</h4>
                <p className="mt-1.5 rounded-xl bg-surface-2/90 border border-border px-3 py-2 font-mono text-xs sm:text-sm font-semibold text-primary">
                  {point.pattern}
                </p>
              </div>

              <p className="text-xs sm:text-sm text-ink-muted leading-relaxed">
                {point.explanationVi}
              </p>

              {/* Câu ví dụ có phát âm */}
              <div className="space-y-2">
                {point.examples.map((ex, idx) => (
                  <div
                    key={idx}
                    className="rounded-2xl bg-surface-2/70 border border-border p-3 flex items-start justify-between gap-2.5"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p lang="zh-CN" className="font-hanzi text-sm sm:text-base font-medium text-ink">
                        {ex.zh}
                      </p>
                      <p className="text-xs text-primary font-medium">{ex.pinyin}</p>
                      <p className="text-xs text-ink-muted">{ex.vi}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => speakChinese(ex.zh)}
                      aria-label={`Nghe ví dụ: ${ex.zh}`}
                      className="w-8 h-8 rounded-full bg-primary-soft text-primary hover:bg-primary hover:text-on-primary grid place-items-center shrink-0 transition cursor-pointer"
                    >
                      <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Lỗi thường gặp */}
              {point.mistake && (
                <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 space-y-1 text-xs">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="inline-flex items-center gap-1 font-semibold text-rose-700 dark:text-rose-300">
                      <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                      Sai: <span lang="zh-CN" className="font-hanzi line-through">{point.mistake.wrong}</span>
                    </span>
                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Đúng: <span lang="zh-CN" className="font-hanzi">{point.mistake.right}</span>
                    </span>
                  </div>
                  <p className="text-ink-muted">{point.mistake.note}</p>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
