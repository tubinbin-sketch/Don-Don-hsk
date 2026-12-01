import React, { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Drum,
  Volume2,
} from 'lucide-react';
import {
  evaluateSentenceBuilderOrder,
  HSK3_SENTENCE_BUILDER_CHALLENGES,
  SentenceBuilderEvaluation,
} from '../../utils/hskStudyHelpers';
import { playGentleChime, speakChinese } from '../../utils/speech';

interface ArenaSentenceBuilderSectionProps {
  sentenceBuilderSelectedIds: Record<string, string[]>;
  onChangeSentenceBuilderSelectedIds: React.Dispatch<React.SetStateAction<Record<string, string[]>>>;
  sentenceBuilderEvals: Record<string, SentenceBuilderEvaluation>;
  onChangeSentenceBuilderEvals: React.Dispatch<
    React.SetStateAction<Record<string, SentenceBuilderEvaluation>>
  >;
  showTilePinyin: boolean;
  onToggleShowTilePinyin: () => void;
  sentenceBuilderSyncBanner: string | null;
  onCheckAllSentenceBuilder: () => void;
  onAskBinBinAboutQuestion: (targetWord: string, questionText: string, explanationText?: string) => void;
}

export const ArenaSentenceBuilderSection: React.FC<ArenaSentenceBuilderSectionProps> = ({
  sentenceBuilderSelectedIds,
  onChangeSentenceBuilderSelectedIds,
  sentenceBuilderEvals,
  onChangeSentenceBuilderEvals,
  showTilePinyin,
  onToggleShowTilePinyin,
  sentenceBuilderSyncBanner,
  onCheckAllSentenceBuilder,
  onAskBinBinAboutQuestion,
}) => {
  const [current, setCurrent] = useState(0);

  return (
    <div
      data-testid="sentence-builder-arena"
      className="rounded-3xl bg-surface/90 border-2 border-border-strong p-5 sm:p-6 shadow-2xs space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-border">
        <div>
          <div className="text-xs font-semibold text-primary">
            Ghép câu · <span lang="zh-CN">连词成句</span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-ink mt-0.5">
            Sắp thẻ từ thành câu đúng ngữ pháp
          </h2>
          <p className="text-xs text-ink-muted mt-0.5">
            {HSK3_SENTENCE_BUILDER_CHALLENGES.length} cấu trúc trọng tâm · làm từng câu một
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="sentence-builder-toggle-pinyin-btn"
            onClick={onToggleShowTilePinyin}
            className="px-3 py-1.5 rounded-xl bg-canvas hover:bg-primary/10 border border-border text-xs font-bold text-ink cursor-pointer"
          >
            {showTilePinyin ? 'Ẩn pinyin & từ loại' : 'Hiện pinyin & từ loại'}
          </button>

          <button
            type="button"
            data-testid="sentence-builder-quick-solve-btn"
            onClick={() => {
              const nextSel: Record<string, string[]> = {};
              const nextEval: Record<string, SentenceBuilderEvaluation> = {};
              HSK3_SENTENCE_BUILDER_CHALLENGES.forEach((ch) => {
                const ids = ch.tilesInCorrectOrder.map((t) => t.id);
                nextSel[ch.id] = ids;
                nextEval[ch.id] = evaluateSentenceBuilderOrder(ids, ch);
              });
              onChangeSentenceBuilderSelectedIds(nextSel);
              onChangeSentenceBuilderEvals(nextEval);
              playGentleChime(783.99, 0.22);
            }}
            className="px-3 py-1.5 rounded-xl bg-primary/10 hover:bg-primary/20 text-ink border border-border-strong text-xs font-bold cursor-pointer"
          >
            Điền mẫu cả {HSK3_SENTENCE_BUILDER_CHALLENGES.length} câu
          </button>

          <button
            type="button"
            data-testid="sentence-builder-check-btn"
            onClick={onCheckAllSentenceBuilder}
            className="px-4 py-1.5 rounded-xl bg-primary text-on-primary text-xs font-bold cursor-pointer"
          >
            Chấm tất cả
          </button>
        </div>
      </div>

      {sentenceBuilderSyncBanner && (
        <div
          data-testid="sentence-builder-sync-banner"
          className="p-3.5 rounded-2xl bg-success/10 border border-success/30 text-xs font-bold text-ink flex flex-wrap items-center justify-between gap-2"
        >
          <span>{sentenceBuilderSyncBanner}</span>
        </div>
      )}

      {/* Mỗi lần một câu: trước đây cả 5 câu đổ ra cùng lúc, trang dài hơn 4000px
          trên điện thoại nên người học phải cuộn qua các câu chưa làm tới. */}
      <nav className="flex items-center justify-between gap-2" aria-label="Chọn câu">
        <button
          type="button"
          data-testid="sentence-builder-prev-btn"
          disabled={current === 0}
          onClick={() => setCurrent((i) => Math.max(0, i - 1))}
          className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-border bg-surface px-3 text-sm font-medium text-ink hover:bg-surface-2 disabled:opacity-40 disabled:cursor-default cursor-pointer"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          Câu trước
        </button>
        <ol className="flex flex-wrap items-center justify-center gap-1.5" aria-label="Các câu">
          {HSK3_SENTENCE_BUILDER_CHALLENGES.map((challenge, i) => {
            const evaluation = sentenceBuilderEvals[challenge.id];
            const done = Boolean(evaluation);
            return (
              <li key={challenge.id}>
                <button
                  type="button"
                  data-testid={`sentence-builder-step-${i}`}
                  aria-current={i === current ? 'step' : undefined}
                  aria-label={`Câu ${i + 1}${done ? (evaluation?.isCorrect ? ' — đã đúng' : ' — cần sửa') : ''}`}
                  onClick={() => setCurrent(i)}
                  className={`grid h-9 w-9 place-items-center rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                    i === current
                      ? 'bg-primary text-on-primary'
                      : done
                      ? evaluation?.isCorrect
                        ? 'bg-success-soft text-success'
                        : 'bg-accent-soft text-accent'
                      : 'bg-surface-2 text-ink-muted hover:text-ink'
                  }`}
                >
                  {i + 1}
                </button>
              </li>
            );
          })}
        </ol>
        <button
          type="button"
          data-testid="sentence-builder-next-btn"
          disabled={current >= HSK3_SENTENCE_BUILDER_CHALLENGES.length - 1}
          onClick={() => setCurrent((i) => Math.min(HSK3_SENTENCE_BUILDER_CHALLENGES.length - 1, i + 1))}
          className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-border bg-surface px-3 text-sm font-medium text-ink hover:bg-surface-2 disabled:opacity-40 disabled:cursor-default cursor-pointer"
        >
          Câu sau
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </nav>

      <div className="space-y-4">
        {HSK3_SENTENCE_BUILDER_CHALLENGES.filter((_, i) => i === current).map((challenge) => {
          const idx = current;
          const selectedIds = sentenceBuilderSelectedIds[challenge.id] || [];
          const tileLookup = new Map(challenge.tilesInCorrectOrder.map((t) => [t.id, t]));
          const selectedTiles = selectedIds.map((id) => tileLookup.get(id)).filter(Boolean);
          const availableTiles = challenge.shuffledTiles.filter(
            (t) => !selectedIds.includes(t.id)
          );
          const evalItem = sentenceBuilderEvals[challenge.id];

          return (
            <div
              key={challenge.id}
              data-testid={`sentence-builder-card-${challenge.id}`}
              className="py-5 border-t border-border first:border-t-0 first:pt-0 space-y-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-lg bg-primary text-on-primary text-xs font-bold">
                    Câu {idx + 1} · {challenge.hskLevel}
                  </span>
                  <span className="text-xs sm:text-sm font-bold text-ink">
                    {challenge.grammarPointTitle}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => speakChinese(challenge.targetSentence, 0.88)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-surface border border-border-strong text-xs font-bold text-ink hover:bg-primary/10 cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-gold" />
                    <span>Nghe câu chuẩn</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onChangeSentenceBuilderSelectedIds((prev) => ({
                        ...prev,
                        [challenge.id]: [],
                      }));
                      onChangeSentenceBuilderEvals((prev) => {
                        const next = { ...prev };
                        delete next[challenge.id];
                        return next;
                      });
                    }}
                    className="px-2.5 py-1 rounded-xl bg-surface border border-border text-xs font-semibold text-ink-muted hover:text-ink cursor-pointer"
                  >
                    Xóa chọn
                  </button>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-surface border border-border-strong flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-bold text-gold mr-1.5">Nghĩa tiếng Việt:</span>
                  <strong className="text-ink">&ldquo;{challenge.vietnamesePrompt}&rdquo;</strong>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-canvas text-primary font-mono text-xs font-bold">
                  {challenge.grammarFormula}
                </span>
              </div>

              <div
                data-testid={`sentence-builder-dropzone-${challenge.id}`}
                className="min-h-[56px] p-3 rounded-2xl bg-surface border-2 border-dashed border-primary/30 flex flex-wrap items-center gap-2"
              >
                {selectedTiles.length === 0 ? (
                  <span className="text-xs text-ink-muted italic">
                    Bấm vào các thẻ từ bên dưới theo đúng trật tự ngữ pháp tiếng Trung...
                  </span>
                ) : (
                  selectedTiles.map((tile) =>
                    tile ? (
                      <button
                        key={`sel-${tile.id}`}
                        type="button"
                        onClick={() => {
                          onChangeSentenceBuilderSelectedIds((prev) => ({
                            ...prev,
                            [challenge.id]: (prev[challenge.id] || []).filter(
                              (id) => id !== tile.id
                            ),
                          }));
                        }}
                        className="px-3 py-1.5 rounded-xl bg-primary text-on-primary text-left cursor-pointer hover:opacity-90 transition-all"
                      >
                        <div lang="zh-CN" className="font-['Noto_Sans_SC'] text-base font-bold leading-tight">
                          {tile.hanzi}
                        </div>
                        {showTilePinyin && (
                          <div className="text-xs text-gold font-semibold">
                            {tile.pinyin} · {tile.posTag}
                          </div>
                        )}
                      </button>
                    ) : null
                  )
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {availableTiles.map((tile) => (
                  <button
                    key={`avail-${tile.id}`}
                    type="button"
                    data-testid={`sentence-tile-${tile.id}`}
                    onClick={() => {
                      speakChinese(tile.hanzi, 0.95);
                      const nextIds = [...selectedIds, tile.id];
                      onChangeSentenceBuilderSelectedIds((prev) => ({
                        ...prev,
                        [challenge.id]: nextIds,
                      }));
                      if (nextIds.length === challenge.tilesInCorrectOrder.length) {
                        const autoEval = evaluateSentenceBuilderOrder(nextIds, challenge);
                        onChangeSentenceBuilderEvals((prev) => ({
                          ...prev,
                          [challenge.id]: autoEval,
                        }));
                        playGentleChime(autoEval.isCorrect ? 880 : 440, 0.2);
                      }
                    }}
                    className="px-3.5 py-2 rounded-xl bg-surface hover:bg-primary/10 border border-border hover:border-primary text-left transition-all cursor-pointer"
                  >
                    <div lang="zh-CN" className="font-['Noto_Sans_SC'] text-base font-bold text-ink leading-tight">
                      {tile.hanzi}
                    </div>
                    {showTilePinyin && (
                      <div className="text-xs font-semibold text-gold mt-0.5">
                        {tile.pinyin} · <span className="text-primary">{tile.posTag}</span> ({tile.meaningHint})
                      </div>
                    )}
                  </button>
                ))}
              </div>

              {evalItem && (
                <div
                  data-testid={`sentence-builder-feedback-${challenge.id}`}
                  className={`p-3.5 rounded-xl border text-xs space-y-1.5 ${
                    evalItem.isCorrect
                      ? 'bg-success/10 border-success/40 text-ink'
                      : 'bg-warning/15 border-warning/40 text-ink'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
                    <span>
                      {evalItem.isCorrect ? 'Trật tự chuẩn HSK 3.0:' : 'Chẩn đoán trật tự câu:'}{' '}
                      <span lang="zh-CN" className="font-['Noto_Sans_SC'] text-sm">
                        {evalItem.assembledHanzi}
                      </span>
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-surface text-ink tabular-nums">
                        Điểm: {evalItem.score}/100đ
                      </span>
                      <button
                        type="button"
                        data-testid={`ask-binbin-sb-${challenge.id}`}
                        onClick={() =>
                          onAskBinBinAboutQuestion(
                            challenge.tilesInCorrectOrder[0]?.hanzi || '温暖',
                            challenge.targetSentence,
                            evalItem.grammarDiagnostic
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-primary text-on-primary text-xs font-bold cursor-pointer"
                      >
                        <Drum className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Hỏi 墩墩 câu này</span>
                      </button>
                    </div>
                  </div>
                  <p className="font-semibold text-sm">{evalItem.feedbackVi}</p>
                  <p className="text-xs text-ink-muted">{evalItem.grammarDiagnostic}</p>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
