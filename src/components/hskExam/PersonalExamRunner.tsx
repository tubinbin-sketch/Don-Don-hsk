import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Check, ExternalLink, RotateCcw, X } from 'lucide-react';
import {
  expandRows,
  gradeSheet,
  normalizeSheetAnswer,
  parseAnswerKeyText,
  personalBookKey,
  type PersonalExam,
  type SheetQuestion,
  type SheetResult,
} from '../../utils/personalExam';
import { getPersonalExam, getStoredFile, updatePersonalExam, type StoredFile } from '../../services/personalExamStore';
import { ProgressiveImage } from '../ProgressiveImage';

const INSTANT_KEY = 'hanmengyang_hsk_instant_answer_v1';

function useBlobUrl(file: StoredFile | undefined) {
  const url = useMemo(() => (file ? URL.createObjectURL(file.blob) : ''), [file]);
  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
  }, [url]);
  return url;
}

function displayAnswer(q: SheetQuestion, value: string | null | undefined) {
  if (!value) return '—';
  if (q.type === 'judge') return value === 'T' ? 'Đúng (√)' : 'Sai (×)';
  return value;
}

/** /luyen-tap/de-ca-nhan/:id: xem file đề, nghe MP3 và làm phiếu trả lời. */
export function PersonalExamRunner({
  examId,
  onBack,
  load,
  readOnlyKey = false,
}: {
  examId: string;
  /** Về cuốn sách chứa đề (khóa sách), hoặc về kệ khi không có. */
  onBack: (bookKey?: string) => void;
  /** Nguồn đề khác máy này (vd đề của lớp). Mặc định đọc đề cá nhân đã lưu trên máy. */
  load?: () => Promise<{ exam: PersonalExam | null; file?: StoredFile; audio?: StoredFile }>;
  /** Ẩn phần sửa đáp án (đề của lớp do giáo viên quản lý). */
  readOnlyKey?: boolean;
}) {
  const [loadError, setLoadError] = useState('');
  const [exam, setExam] = useState<PersonalExam | null | undefined>(undefined);
  const [file, setFile] = useState<StoredFile | undefined>();
  const [audio, setAudio] = useState<StoredFile | undefined>();
  const [responses, setResponses] = useState<Record<number, string>>({});
  const [locked, setLocked] = useState<Record<number, boolean>>({});
  const [result, setResult] = useState<SheetResult | null>(null);
  const [instant, setInstant] = useState(() => {
    try {
      return localStorage.getItem(INSTANT_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [keyText, setKeyText] = useState('');
  const [keyNotice, setKeyNotice] = useState('');

  useEffect(() => {
    let alive = true;
    (async () => {
      if (load) {
        try {
          const loaded = await load();
          if (!alive) return;
          setExam(loaded.exam);
          setFile(loaded.file);
          setAudio(loaded.audio);
        } catch (err) {
          if (!alive) return;
          setLoadError(err instanceof Error ? err.message : 'Không mở được đề.');
          setExam(null);
        }
        return;
      }
      const e = await getPersonalExam(examId).catch(() => undefined);
      if (!alive) return;
      setExam(e ?? null);
      if (!e) return;
      const [f, a] = await Promise.all([
        getStoredFile(e.fileId).catch(() => undefined),
        e.audioFileId ? getStoredFile(e.audioFileId).catch(() => undefined) : Promise.resolve(undefined),
      ]);
      if (!alive) return;
      setFile(f);
      setAudio(a);
    })();
    return () => {
      alive = false;
    };
  }, [examId, load]);

  const fileUrl = useBlobUrl(file);
  const audioUrl = useBlobUrl(audio);
  const questions = useMemo(() => (exam ? expandRows(exam.rows, exam) : []), [exam]);
  const hasKey = !!exam?.answers.some(Boolean);
  const hasScoredKey = questions.some((q) => !q.reviewOnly && exam?.answers[q.n - 1]);
  const showInstant = instant && hasScoredKey && !result;

  if (exam === undefined) return <p className="p-6 text-sm text-ink-muted">{load ? "Đang tải đề và file nghe…" : "Đang mở đề…"}</p>;
  if (exam === null) {
    return (
      <div className="space-y-3 p-6">
        <p className="text-sm text-ink">
          {loadError || (load ? 'Không tìm thấy đề này.' : 'Không tìm thấy đề này trên máy. Đề cá nhân chỉ lưu trên máy đã tải lên.')}
        </p>
        <button type="button" onClick={() => onBack()} className="h-10 rounded-xl border border-border-strong px-4 text-sm font-semibold text-ink cursor-pointer">
          Về kệ sách
        </button>
      </div>
    );
  }

  const keyOf = (n: number) => exam.answers[n - 1] ?? null;

  const answer = (q: SheetQuestion, value: string, lockNow: boolean) => {
    if (result || locked[q.n]) return;
    setResponses((r) => ({ ...r, [q.n]: value }));
    if (showInstant && lockNow && !q.reviewOnly && keyOf(q.n)) setLocked((l) => ({ ...l, [q.n]: true }));
  };

  const submit = () => setResult(gradeSheet(questions, exam.answers, responses));
  const restart = () => {
    setResponses({});
    setLocked({});
    setResult(null);
  };

  const saveKey = async () => {
    const parsed = parseAnswerKeyText(keyText, questions);
    const count = parsed.filter(Boolean).length;
    if (count === 0) {
      setKeyNotice('Không đọc được đáp án. Ví dụ cách nhập: "1.A 2.B 3.√" hoặc "ABC√×".');
      return;
    }
    const merged = parsed.map((v, i) => v ?? exam.answers[i] ?? null);
    const next = { ...exam, answers: merged };
    if (!load) await updatePersonalExam(next);
    setExam(next);
    setKeyText('');
    setKeyNotice(`Đã lưu đáp án ${count} câu.`);
    if (result) setResult(gradeSheet(questions, merged, responses));
  };

  const pdfSrc = fileUrl && exam.fileType === 'application/pdf' ? `${fileUrl}#page=${exam.startPage}` : fileUrl;
  const answeredCount = questions.filter((q) => responses[q.n]).length;
  const reviewOnlyCount = questions.filter((q) => q.reviewOnly).length;

  return (
    <div className="space-y-4 pb-16" data-testid="personal-runner">
      <div className="lg-solid sticky top-[72px] lg:top-[88px] z-10 rounded-2xl border border-border bg-surface px-4 py-3 shadow-(--ds-shadow-card)">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onBack(personalBookKey(exam))}
            aria-label="Về bộ đề"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-ink-muted hover:bg-surface-2 hover:text-ink cursor-pointer"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-base font-bold text-ink">
              {exam.version ? `HSK ${exam.version} · ` : ''}
              {exam.level ? `Cấp ${exam.level} · ` : ''}
              {exam.name}
            </h2>
            <p className="text-xs text-ink-muted">
              {exam.collectionName} · {result ? 'Đã chấm' : `Đã làm ${answeredCount}/${questions.length} câu`}
            </p>
          </div>
          {hasScoredKey && !result && (
            <label className="inline-flex items-center gap-2 text-sm text-ink cursor-pointer select-none">
              <input
                type="checkbox"
                role="switch"
                checked={instant}
                onChange={(e) => {
                  setInstant(e.target.checked);
                  try {
                    localStorage.setItem(INSTANT_KEY, e.target.checked ? '1' : '0');
                  } catch {
                    // chỉ áp dụng lần này
                  }
                }}
                className="peer sr-only"
              />
              <span
                aria-hidden="true"
                className="relative h-6 w-11 rounded-full bg-border-strong transition-colors peer-checked:bg-primary peer-focus-visible:ring-2 peer-focus-visible:ring-focus after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-5"
              />
              Hiện đáp án ngay
            </label>
          )}
          {!result ? (
            <button
              type="button"
              data-testid="personal-submit-btn"
              onClick={submit}
              className="h-10 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover cursor-pointer"
            >
              Nộp bài
            </button>
          ) : (
            <button
              type="button"
              onClick={restart}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-border-strong px-4 text-sm font-semibold text-ink hover:bg-surface-2 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" /> Làm lại
            </button>
          )}
        </div>
        {audioUrl && (
          <audio controls preload="metadata" src={audioUrl} className="mt-3 w-full" aria-label={`File nghe ${audio?.name || ''}`}>
            Trình duyệt không phát được file nghe.
          </audio>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(320px,1fr)]">
        {/* File đề */}
        <div className="lg-solid overflow-hidden rounded-2xl border border-border bg-surface">
          <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-2 text-sm">
            <span className="truncate text-ink-muted">
              {exam.fileName}
              {exam.fileType === 'application/pdf' && !load && ` · trang ${exam.startPage}–${exam.endPage}`}
            </span>
            {fileUrl && (
              <a
                href={pdfSrc}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex shrink-0 items-center gap-1 font-medium text-primary-text hover:underline"
              >
                Mở tab mới <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            )}
          </div>
          {!file ? (
            <p className="p-6 text-sm text-ink-muted">Không tìm thấy file đề trên máy này.</p>
          ) : file.type.startsWith('image/') ? (
            <ProgressiveImage src={fileUrl} alt={`Trang đề ${exam.name}`} loading="lazy" className="w-full h-auto" fallback={<span className="document-image-fallback">Không thể tải trang đề.</span>} />
          ) : (
            <iframe title={`File đề ${exam.name}`} src={pdfSrc} className="h-[75vh] w-full bg-white" />
          )}
        </div>

        {/* Phiếu trả lời */}
        <div className="space-y-3">
          {result && (
            <div role="status" data-testid="personal-result" className="lg-solid rounded-2xl border border-border bg-surface p-4">
              {result.gradable > 0 ? (
                <>
                  <p className="text-sm text-ink-muted">Số câu đúng</p>
                  <p className="text-3xl font-extrabold tabular-nums text-ink">
                    {result.correct}
                    <span className="text-base font-semibold text-ink-muted">/{result.gradable}</span>
                    <span className="ml-3 text-base font-semibold text-ink-muted">{result.percent}%</span>
                  </p>
                  {result.gradable < result.total - reviewOnlyCount && (
                    <p className="mt-1 text-xs text-ink-muted">
                      {result.total - result.gradable - reviewOnlyCount} câu chưa có đáp án nên không chấm.
                    </p>
                  )}
                </>
              ) : (
                <p className="text-sm text-ink">Đề này chưa có đáp án để chấm tự động.</p>
              )}
              {reviewOnlyCount > 0 && (
                <p className="mt-1 text-xs text-ink-muted">{reviewOnlyCount} câu viết để tự đối chiếu, không tính điểm tự động.</p>
              )}
            </div>
          )}

          <div className="lg-solid rounded-2xl border border-border bg-surface p-4">
            <h3 className="text-sm font-bold text-ink">Phiếu trả lời</h3>
            <ol className="mt-3 space-y-2">
              {questions.map((q) => {
                const key = keyOf(q.n);
                const reveal = (!!result || (showInstant && locked[q.n])) && key !== null;
                const given = normalizeSheetAnswer(q.type, responses[q.n]);
                const ok = reveal && !q.reviewOnly ? given === key : null;
                const disabled = !!result || !!locked[q.n];
                const btn = (value: string, label: React.ReactNode, aria: string) => {
                  const selected = given === value;
                  const tone =
                    reveal && value === key
                      ? 'border-success bg-success/15'
                      : reveal && selected
                        ? 'border-danger bg-danger/10'
                        : selected
                          ? 'border-primary bg-primary-soft'
                          : 'border-border-strong hover:bg-surface-2';
                  return (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      aria-label={aria}
                      disabled={disabled}
                      onClick={() => answer(q, value, true)}
                      className={`grid h-9 min-w-9 place-items-center rounded-lg border px-2 text-sm font-semibold text-ink cursor-pointer disabled:cursor-default ${tone}`}
                    >
                      {label}
                    </button>
                  );
                };
                return (
                  <li key={q.n} data-testid={`sheet-q-${q.n}`} className="flex flex-wrap items-center gap-2">
                    <span className="w-8 text-right text-sm font-bold tabular-nums text-ink-muted">{q.n}</span>
                    {q.type === 'judge' && (
                      <div role="radiogroup" aria-label={`Câu ${q.n}`} className="flex gap-1.5">
                        {btn('T', <Check className="h-4 w-4" aria-hidden="true" />, 'Đúng')}
                        {btn('F', <X className="h-4 w-4" aria-hidden="true" />, 'Sai')}
                      </div>
                    )}
                    {q.type === 'choice' && (
                      <div role="radiogroup" aria-label={`Câu ${q.n}`} className="flex flex-wrap gap-1.5">
                        {q.letters.map((l) => btn(l, l, l))}
                      </div>
                    )}
                    {q.type === 'text' && (
                      <input
                        lang="zh-CN"
                        aria-label={`Câu ${q.n}`}
                        disabled={disabled}
                        value={responses[q.n] || ''}
                        onChange={(e) => answer(q, e.target.value, false)}
                        onBlur={(e) => e.target.value.trim() && answer(q, e.target.value, true)}
                        className="lg-solid h-9 min-w-0 flex-1 rounded-lg border border-border-strong bg-surface px-2 font-hanzi text-base text-ink"
                      />
                    )}
                    {q.reviewOnly && (
                      <span className="text-xs text-ink-muted">
                        {reveal ? `Tham khảo: ${displayAnswer(q, key)}` : 'Tự đối chiếu'}
                      </span>
                    )}
                    {ok !== null && (
                      <span className={`text-xs font-semibold ${ok ? 'text-success' : 'text-danger'}`}>
                        {ok ? 'Đúng' : `Đáp án: ${displayAnswer(q, key)}`}
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
          </div>

          {!readOnlyKey && (
          <details className="lg-solid rounded-2xl border border-border bg-surface p-4">
            <summary className="cursor-pointer text-sm font-semibold text-ink">
              {hasKey ? 'Sửa đáp án' : 'Thêm đáp án để chấm điểm'}
            </summary>
            <div className="mt-3 space-y-2">
              <label htmlFor="answer-key-input" className="block text-xs text-ink-muted">
                Dán đáp án, ví dụ "1.A 2.B 3.√ 4.×" hoặc chuỗi liền "AB√×".
              </label>
              <textarea
                id="answer-key-input"
                value={keyText}
                onChange={(e) => setKeyText(e.target.value)}
                rows={3}
                className="lg-solid w-full rounded-xl border border-border-strong bg-surface p-2 text-sm text-ink"
              />
              <button
                type="button"
                onClick={saveKey}
                disabled={!keyText.trim()}
                className="h-9 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary disabled:opacity-50 cursor-pointer"
              >
                Lưu đáp án
              </button>
              {keyNotice && <p role="status" className="text-xs text-ink">{keyNotice}</p>}
            </div>
          </details>
          )}
        </div>
      </div>
    </div>
  );
}
