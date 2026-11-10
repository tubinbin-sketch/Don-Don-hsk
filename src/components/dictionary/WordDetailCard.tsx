import React, { useEffect, useMemo, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  ExternalLink,
  ImageOff,
  Layers,
  PenLine,
  Volume2,
} from 'lucide-react';
import type { VocabSlide } from '../../data/chineseData';
import {
  levelLabel,
  posLabels,
  type DictEntry,
} from '../../utils/dictionarySearch';
import { buildSafeContextualSvgDataUrl } from '../../utils/vocabVisualEngine';
import { fetchWordImage, peekWordImage, type WordImage } from '../../utils/wordImages';
import { speakChinese } from '../../utils/speech';
import { GlassIcon } from '../ui/GlassIcon';
import { MiZiGeBackdrop } from '../ui/MiZiGe';
import { PinyinText } from '../lesson/LessonWordHero';
import { WordInsightTabs, type InsightTabId } from '../lesson/WordInsightTabs';

export interface DictExample {
  hanzi: string;
  pinyin: string;
  meaning: string;
  source: string;
}

/**
 * Khu ảnh minh họa: ảnh thật từ Wikipedia khi từ có ảnh sát nghĩa, còn lại dùng
 * hình SVG tự vẽ trong máy (vẫn đẹp và luôn có, kể cả khi offline).
 */
function WordIllustration({ entry }: { entry: DictEntry }) {
  const [image, setImage] = useState<WordImage | null>(() => peekWordImage(entry.hanzi));
  const [checked, setChecked] = useState(() => peekWordImage(entry.hanzi) !== null);
  const [broken, setBroken] = useState(false);

  const fallback = useMemo(
    () => buildSafeContextualSvgDataUrl(entry.hanzi, entry.meaning, '', ''),
    [entry.hanzi, entry.meaning]
  );

  useEffect(() => {
    let active = true;
    setImage(peekWordImage(entry.hanzi));
    setChecked(false);
    setBroken(false);
    fetchWordImage(entry.hanzi).then((found) => {
      if (!active) return;
      setImage(found);
      setChecked(true);
    });
    return () => {
      active = false;
    };
  }, [entry.hanzi]);

  const showPhoto = Boolean(image && !broken);

  return (
    <figure className="space-y-2" data-testid="dictionary-illustration">
      <div className="relative overflow-hidden rounded-2xl border border-border bg-surface-2 aspect-[4/3]">
        <img
          src={showPhoto && image ? image.url : fallback}
          alt={
            showPhoto
              ? `Ảnh minh họa cho từ ${entry.hanzi} (${entry.meaning})`
              : `Hình minh họa chủ đề của từ ${entry.hanzi} (${entry.meaning})`
          }
          loading={showPhoto ? 'lazy' : 'eager'}
          decoding="async"
          onError={() => setBroken(true)}
          className="h-full w-full object-cover"
          data-testid={showPhoto ? 'dictionary-illustration-photo' : 'dictionary-illustration-svg'}
        />
      </div>
      <figcaption className="flex items-start gap-1.5 text-xs text-ink-subtle">
        {showPhoto && image ? (
          <>
            <span className="min-w-0 truncate">
              Ảnh: {image.author} · {image.license}
            </span>
            <a
              href={image.pageUrl}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex shrink-0 items-center gap-1 text-primary hover:underline"
            >
              nguồn
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          </>
        ) : (
          <span className="inline-flex items-center gap-1.5">
            <ImageOff className="h-3.5 w-3.5" aria-hidden="true" />
            {checked ? 'Từ trừu tượng — dùng hình minh họa chủ đề' : 'Đang tìm ảnh minh họa…'}
          </span>
        )}
      </figcaption>
    </figure>
  );
}

export function WordDetailCard({
  entry,
  slide,
  examples,
  related,
  alreadyInDeck,
  onAddToDeck,
  onAddToFlashcards,
  onPractiseWriting,
  onSelectWord,
  toneColors,
}: {
  entry: DictEntry;
  /** Từ đã chuyển sang dạng slide để dùng lại phần Chiết tự · Ngữ pháp · Từ đi kèm. */
  slide: VocabSlide;
  examples: DictExample[];
  related: DictEntry[];
  alreadyInDeck: boolean;
  onAddToDeck: () => void;
  onAddToFlashcards: () => void;
  onPractiseWriting: () => void;
  onSelectWord: (hanzi: string) => void;
  toneColors: boolean;
}) {
  const [insightTab, setInsightTab] = useState<InsightTabId>('radical');
  const pos = posLabels(entry.pos);

  return (
    <article className="space-y-5" data-testid="dictionary-word-detail" aria-live="polite">
      <header className="liquid-glass-card rounded-3xl p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-medium">
              <span className="rounded-full bg-primary-soft px-2.5 py-1 text-primary">
                {levelLabel(entry.level)}
              </span>
              {pos.slice(0, 3).map((label) => (
                <span key={label} className="rounded-full bg-surface-2 px-2.5 py-1 text-ink-muted">
                  {label}
                </span>
              ))}
            </div>
            <div className="mt-3 flex items-end gap-3">
              <span className="relative inline-grid place-items-center">
                <MiZiGeBackdrop className="absolute inset-0" />
                <span
                  lang="zh-CN"
                  data-testid="dictionary-word-hanzi"
                  className="relative px-2 font-hanzi text-5xl sm:text-6xl font-semibold text-ink"
                >
                  {entry.hanzi}
                </span>
              </span>
              <button
                type="button"
                data-testid="dictionary-speak-btn"
                onClick={() => speakChinese(entry.hanzi)}
                aria-label={`Nghe phát âm từ ${entry.hanzi}`}
                className="mb-1 inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-border bg-surface px-3 text-sm font-medium text-ink hover:bg-surface-2 cursor-pointer"
              >
                <Volume2 className="h-4 w-4" aria-hidden="true" />
                Nghe
              </button>
            </div>
            <p className="mt-2 text-lg">
              <PinyinText pinyin={entry.pinyin} toneColors={toneColors} className="font-semibold" />
              {entry.hanViet && (
                <span className="ml-2 text-ink-muted">· Hán Việt: {entry.hanViet}</span>
              )}
            </p>
            {entry.traditional && (
              <p className="mt-1 text-sm text-ink-subtle">
                Phồn thể: <span lang="zh-TW" className="font-hanzi">{entry.traditional}</span>
                {entry.radical && <> · Bộ thủ: <span className="font-hanzi">{entry.radical}</span></>}
              </p>
            )}
            {!entry.traditional && entry.radical && (
              <p className="mt-1 text-sm text-ink-subtle">
                Bộ thủ: <span className="font-hanzi">{entry.radical}</span>
              </p>
            )}
          </div>
        </div>

        <p className="mt-4 text-base text-ink" data-testid="dictionary-word-meaning">
          {entry.meaning || 'Chưa có nghĩa tiếng Việt cho từ này.'}
        </p>

        {/* Tra xong là học được ngay */}
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            data-testid="dictionary-add-deck-btn"
            onClick={onAddToDeck}
            disabled={alreadyInDeck}
            className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors cursor-pointer disabled:cursor-default ${
              alreadyInDeck
                ? 'bg-success-soft text-success'
                : 'bg-primary text-on-primary hover:bg-primary-hover'
            }`}
          >
            {alreadyInDeck ? (
              <Check className="h-4 w-4" aria-hidden="true" />
            ) : (
              <BookmarkPlus className="h-4 w-4" aria-hidden="true" />
            )}
            {alreadyInDeck ? 'Đã có trong danh sách học' : 'Thêm vào danh sách học'}
          </button>
          <button
            type="button"
            data-testid="dictionary-add-srs-btn"
            onClick={onAddToFlashcards}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-2 cursor-pointer"
          >
            <Layers className="h-4 w-4" aria-hidden="true" />
            Đưa vào Flashcard SRS
          </button>
          <button
            type="button"
            data-testid="dictionary-practise-writing-btn"
            onClick={onPractiseWriting}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-2 cursor-pointer"
          >
            <PenLine className="h-4 w-4" aria-hidden="true" />
            Luyện viết chữ này
          </button>
        </div>
      </header>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-w-0 space-y-5">
          <WordInsightTabs
            slide={slide}
            characters={slide.characters}
            activeTab={insightTab}
            onTabChange={setInsightTab}
            speechRate={0.9}
            toneColors={toneColors}
            findSlideIndex={() => -1}
            onJumpToSlide={() => undefined}
          />

          {examples.length > 0 && (
            <section
              className="rounded-2xl border border-border bg-surface p-4 sm:p-5"
              data-testid="dictionary-examples"
            >
              <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
                <GlassIcon icon={Volume2} size="sm" tone="gold" />
                Câu ví dụ có phát âm
              </h3>
              <ul className="mt-3 space-y-3">
                {examples.map((example, i) => (
                  <li key={`${example.hanzi}-${i}`} className="rounded-xl bg-surface-2 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <p lang="zh-CN" className="font-hanzi text-lg leading-relaxed text-ink">
                        {example.hanzi}
                      </p>
                      <button
                        type="button"
                        data-testid={`dictionary-example-speak-${i}`}
                        onClick={() => speakChinese(example.hanzi)}
                        aria-label={`Nghe câu ví dụ ${i + 1}`}
                        className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-primary hover:bg-primary-soft cursor-pointer"
                      >
                        <Volume2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                    {example.pinyin && (
                      <p className="mt-0.5 text-sm">
                        <PinyinText pinyin={example.pinyin} toneColors={toneColors} />
                      </p>
                    )}
                    {example.meaning && (
                      <p className="mt-0.5 text-sm text-ink-muted">{example.meaning}</p>
                    )}
                    <p className="mt-1 text-xs text-ink-subtle">Nguồn: {example.source}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside className="space-y-5">
          <WordIllustration entry={entry} />

          {related.length > 0 && (
            <section
              className="rounded-2xl border border-border bg-surface p-4"
              data-testid="dictionary-related"
            >
              <h3 className="text-sm font-semibold text-ink">Từ ghép liên quan</h3>
              <ul className="mt-2.5 flex flex-wrap gap-1.5">
                {related.map((item) => (
                  <li key={item.hanzi}>
                    <button
                      type="button"
                      onClick={() => onSelectWord(item.hanzi)}
                      lang="zh-CN"
                      title={`${item.pinyin} — ${item.meaning}`}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-surface-2 px-2.5 font-hanzi text-base text-ink hover:bg-primary-soft hover:text-primary cursor-pointer"
                    >
                      {item.hanzi}
                      <span className="font-sans text-xs text-ink-subtle">{item.pinyin}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
    </article>
  );
}
