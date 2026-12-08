import React from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  ChevronDown,
  Loader2,
  Send,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import type { VocabSlide } from '../../data/chineseData';
import { UploadedAssignmentPackage } from '../../utils/assignmentParser';
import type { AiGradedQuestionResult } from '../../utils/assignmentGrading';
import { speakChinese } from '../../utils/speech';
import { EssayInputHelper } from './EssayInputHelper';
import { ProgressiveImage } from '../ProgressiveImage';

interface ArenaHomeworkPartCProps {
  assignmentPackage: UploadedAssignmentPackage;
  essayAnswers: Record<string, string>;
  onChangeEssayAnswer: (qId: string, val: string) => void;
  uploadedHomeworkFile: File | null;
  homeworkImagePreview: string | null;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onPhotoUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  answeredCount: number;
  totalCount: number;
  isSubmitted: boolean;
  isGrading: boolean;
  aiGradingStatus?: 'idle' | 'grading' | 'done' | 'failed';
  aiResultsById?: Record<string, AiGradedQuestionResult>;
  onSubmitAssignment: () => void;
  /** Words for the pinyin keyboard. */
  vocabSlides?: VocabSlide[];
}

/** Part C (essay / sentence writing / translation) of an assigned homework, plus the submit bar. */
export const ArenaHomeworkPartC: React.FC<ArenaHomeworkPartCProps> = ({
  assignmentPackage,
  essayAnswers,
  onChangeEssayAnswer,
  uploadedHomeworkFile,
  homeworkImagePreview,
  fileInputRef,
  onPhotoUpload,
  answeredCount,
  totalCount,
  isSubmitted,
  isGrading,
  aiGradingStatus = 'idle',
  aiResultsById = {},
  onSubmitAssignment,
  vocabSlides = [],
}) => {
  const isTranslate = (prompt: string) => /^Dịch/i.test(prompt || '');
  const essays = assignmentPackage.essayList;
  const sectionLetter = String.fromCharCode(
    65 +
      (assignmentPackage.multipleChoiceList.length > 0 ? 1 : 0) +
      (assignmentPackage.sentenceOrderingList.length > 0 ? 1 : 0)
  );

  return (
    <div className="space-y-6">
      {essays.length > 0 && (
        <section
          aria-labelledby="part-c-heading"
          className="rounded-2xl bg-surface border border-border p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
            <div className="flex items-center gap-2.5">
              <span className="w-7 h-7 rounded-lg bg-primary-soft text-primary text-xs font-bold flex items-center justify-center">
                {sectionLetter}
              </span>
              <h2 id="part-c-heading" className="text-base font-semibold text-ink">
                Tự luận &amp; Đặt câu{' '}
                <span className="text-sm font-normal text-ink-muted">({essays.length} câu)</span>
              </h2>
            </div>
            <span className="inline-flex items-center gap-1 text-xs text-ink-muted">
              <Sparkles className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
              AI hỗ trợ chấm câu sau khi nộp
            </span>
          </div>

          <div className="divide-y divide-border">
            {essays.map((q, idx) => {
              const userText = essayAnswers[q.id] || '';
              const hasTarget = Boolean(q.targetWord) && userText.includes(q.targetWord);
              const aiResult = aiResultsById[q.id];
              const localFallbackCorrect =
                userText.trim().length >= 2 && (!q.targetWord || hasTarget);
              const isPassed = aiResult ? aiResult.isCorrect : localFallbackCorrect;

              return (
                <div key={q.id} className="space-y-2.5 py-5 first:pt-0">
                  <div>
                    <div className="text-xs font-medium text-ink-subtle">Câu {idx + 1}</div>
                    {isTranslate(q.suggestedPrompt) ? (
                      <h3 className="text-sm font-semibold text-ink mt-0.5">
                        {q.suggestedPrompt}
                      </h3>
                    ) : (
                      <h3 className="text-sm font-semibold text-ink mt-0.5">
                        Đặt câu với{' '}
                        <span lang="zh-CN" className="font-['Noto_Sans_SC'] text-base text-primary">
                          {q.targetWord}
                        </span>
                        {(q.pinyin || q.meaning) && (
                          <span className="font-normal text-ink-muted">
                            {' '}
                            ({[q.pinyin, q.meaning].filter(Boolean).join(' · ')})
                          </span>
                        )}
                      </h3>
                    )}
                  </div>
                  <textarea
                    rows={2}
                    disabled={isSubmitted}
                    aria-label={`Câu tiếng Trung của bạn${q.targetWord ? ` có dùng từ ${q.targetWord}` : ''}`}
                    value={userText}
                    onChange={(e) => onChangeEssayAnswer(q.id, e.target.value)}
                    placeholder={
                      q.targetWord
                        ? `Viết một câu có “${q.targetWord}”…`
                        : 'Nhập câu trả lời tiếng Trung của bạn…'
                    }
                    className="w-full p-3 rounded-xl bg-surface-2 border border-border text-base font-['Noto_Sans_SC',_inherit] text-ink placeholder:text-ink-subtle disabled:opacity-80"
                  />
                  {!isSubmitted && (
                    <EssayInputHelper
                      targetWord={q.targetWord}
                      slides={vocabSlides}
                      testIdPrefix={`essay-${idx}`}
                      onInsert={(text) =>
                        onChangeEssayAnswer(q.id, `${essayAnswers[q.id] || ''}${text}`)
                      }
                    />
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    {userText.trim() ? (
                      q.targetWord ? (
                        hasTarget ? (
                          <span className="inline-flex items-center gap-1 text-success font-medium">
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            Đã dùng “{q.targetWord}”
                          </span>
                        ) : (
                          <span className="text-warning">Câu chưa có “{q.targetWord}”</span>
                        )
                      ) : (
                        <span className="text-ink-muted">Đã nhập câu trả lời</span>
                      )
                    ) : (
                      <span className="text-ink-subtle">Chưa trả lời</span>
                    )}
                    {userText.trim() && (
                      <button
                        type="button"
                        onClick={() => speakChinese(userText.trim())}
                        className="inline-flex items-center gap-1.5 min-h-9 px-2.5 rounded-lg hover:bg-surface-2 text-ink-muted hover:text-ink font-medium cursor-pointer"
                      >
                        <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Nghe lại câu của bạn
                      </button>
                    )}
                  </div>

                  {isSubmitted && (
                    <div className="space-y-2">
                      {aiResult ? (
                        <div
                          data-testid={`essay-verdict-${idx}`}
                          data-correct={aiResult.isCorrect ? 'true' : 'false'}
                          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl p-3 text-sm ${
                            aiResult.isCorrect
                              ? 'bg-success-soft text-success'
                              : 'bg-accent-soft text-accent'
                          }`}
                        >
                          <div className="flex items-center gap-2 font-semibold">
                            {aiResult.isCorrect ? (
                              <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                            ) : (
                              <X className="h-4 w-4 shrink-0" aria-hidden="true" />
                            )}
                            <span>{aiResult.isCorrect ? 'Đúng (AI chấm)' : 'Chưa đúng (AI chấm)'}</span>
                          </div>
                          <span className="rounded-lg bg-surface/80 px-2.5 py-0.5 text-xs font-bold text-ink tabular-nums">
                            {aiResult.score}/100 điểm
                          </span>
                        </div>
                      ) : aiGradingStatus === 'grading' ? (
                        <div
                          data-testid={`essay-verdict-${idx}`}
                          className="flex items-center gap-2 rounded-xl bg-primary-soft p-3 text-sm text-primary"
                        >
                          <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
                          <span>AI đang chấm câu này…</span>
                        </div>
                      ) : aiGradingStatus === 'failed' ? (
                        <div
                          data-testid={`essay-verdict-${idx}`}
                          data-correct={isPassed ? 'true' : 'false'}
                          className="flex items-start gap-2 rounded-xl bg-accent-soft p-3 text-sm text-accent"
                        >
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>
                            <strong>AI chưa chấm được.</strong>{' '}
                            {userText.trim()
                              ? 'Bài làm của bạn vẫn đã được lưu để giáo viên xem.'
                              : 'Bạn chưa trả lời câu này.'}
                          </span>
                        </div>
                      ) : (
                        <div
                          data-testid={`essay-verdict-${idx}`}
                          data-correct={isPassed ? 'true' : 'false'}
                          className={`flex items-start gap-2 rounded-xl p-3 text-sm ${
                            isPassed ? 'bg-success-soft text-success' : 'bg-accent-soft text-accent'
                          }`}
                        >
                          {isPassed ? (
                            <Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                          ) : (
                            <X className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                          )}
                          <span>
                            {isPassed
                              ? `Đã ghi nhận câu trả lời${q.targetWord ? ` có từ “${q.targetWord}”` : ''}.`
                              : userText.trim()
                              ? `Câu chưa có từ “${q.targetWord}”.`
                              : 'Chưa trả lời câu này.'}
                          </span>
                        </div>
                      )}

                      <details
                        data-testid={`essay-explanation-${q.id}`}
                        className="group rounded-lg bg-surface-2 lg-solid"
                      >
                        <summary className="flex min-h-9 cursor-pointer list-none items-center justify-between gap-2 px-3 text-sm font-medium text-ink">
                          Xem giải thích
                          <ChevronDown
                            className="h-4 w-4 text-ink-muted transition-transform group-open:rotate-180"
                            aria-hidden="true"
                          />
                        </summary>
                        <div className="space-y-2.5 px-3 pb-3 text-sm text-ink">
                          {aiResult && (
                            <>
                              {aiResult.correctedSentence && (
                                <div className="space-y-1">
                                  <div className="text-xs font-medium text-ink-muted">
                                    Câu sửa đúng
                                  </div>
                                  <div className="flex flex-wrap items-center gap-2">
                                    <p
                                      lang="zh-CN"
                                      className="font-['Noto_Sans_SC'] font-semibold text-ink"
                                    >
                                      {aiResult.correctedSentence}
                                    </p>
                                    <button
                                      type="button"
                                      aria-label="Nghe câu sửa đúng"
                                      onClick={() => speakChinese(aiResult.correctedSentence)}
                                      className="p-1 rounded-md bg-surface text-ink hover:bg-primary-soft cursor-pointer"
                                    >
                                      <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                                    </button>
                                  </div>
                                </div>
                              )}
                              {aiResult.explanationVi && (
                                <div className="space-y-0.5">
                                  <div className="text-xs font-medium text-ink-muted">
                                    Nhận xét
                                  </div>
                                  <p className="leading-relaxed">{aiResult.explanationVi}</p>
                                </div>
                              )}
                            </>
                          )}

                          {!aiResult && aiGradingStatus === 'failed' && (
                            <p className="text-ink-muted">
                              AI chưa chấm được câu này. Câu trả lời của bạn vẫn được lưu lại cho
                              giáo viên xem trực tiếp.
                            </p>
                          )}

                          {q.sampleSentence && (
                            <div className="rounded-lg bg-surface p-2.5 space-y-0.5 border border-border/70">
                              <div className="text-xs font-medium text-ink-muted">Câu mẫu</div>
                              <p lang="zh-CN" className="font-['Noto_Sans_SC'] font-semibold text-ink">
                                {q.sampleSentence}
                              </p>
                              {q.sampleTranslation && (
                                <p className="text-xs text-ink-muted">{q.sampleTranslation}</p>
                              )}
                            </div>
                          )}

                          {!aiResult && !q.sampleSentence && aiGradingStatus !== 'failed' && (
                            <p className="text-ink-muted">
                              {userText.trim()
                                ? 'Đang chờ nhận xét chi tiết cho câu này.'
                                : 'Bạn chưa nhập câu trả lời cho câu này.'}
                            </p>
                          )}
                        </div>
                      </details>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-surface-2">
            <div className="flex items-center gap-3 min-w-0">
              <Camera className="w-5 h-5 text-primary shrink-0" aria-hidden="true" />
              <div className="min-w-0 text-sm">
                <div className="font-medium text-ink">Ảnh bài viết tay (không bắt buộc)</div>
                <div className="text-xs text-ink-muted truncate">
                  {uploadedHomeworkFile
                    ? `${uploadedHomeworkFile.name} · ${(uploadedHomeworkFile.size / 1024).toFixed(0)} KB`
                    : 'Chụp vở viết để giáo viên xem.'}
                </div>
              </div>
              {homeworkImagePreview && (
                <ProgressiveImage
                  src={homeworkImagePreview}
                  alt="Ảnh bài viết tay đã đính kèm"
                  loading="lazy"
                  className="w-10 h-10 object-cover rounded-lg border border-border shrink-0"
                  fallback={<span className="uploaded-image-fallback">Ảnh</span>}
                />
              )}
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={onPhotoUpload}
              className="hidden"
            />
            <button
              type="button"
              disabled={isSubmitted}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-1.5 min-h-10 px-3.5 rounded-xl bg-surface border border-border hover:bg-surface-2 text-sm font-medium text-ink transition-colors cursor-pointer disabled:opacity-60"
            >
              {uploadedHomeworkFile ? (
                <Check className="w-4 h-4 text-success" aria-hidden="true" />
              ) : null}
              {uploadedHomeworkFile ? 'Đổi ảnh' : 'Chọn ảnh'}
            </button>
          </div>
        </section>
      )}

      {!isSubmitted && (
        <div
          data-testid="sticky-submit-assignment-bar"
          className="sticky bottom-24 lg:bottom-4 z-20 px-4 py-3 rounded-2xl bg-surface border border-border-strong shadow-lg flex items-center justify-between gap-3"
        >
          <div className="text-sm text-ink-muted tabular-nums">
            Đã làm <strong className="text-ink">{answeredCount}</strong>/{totalCount} câu
          </div>
          <button
            type="button"
            data-testid="submit-student-assignment-btn"
            disabled={isGrading || answeredCount === 0}
            onClick={onSubmitAssignment}
            className="inline-flex items-center justify-center gap-2 min-h-11 px-5 rounded-xl bg-primary hover:bg-primary-hover text-on-primary font-semibold text-sm transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
            {isGrading ? 'Đang chấm…' : 'Nộp bài'}
          </button>
        </div>
      )}
    </div>
  );
};
